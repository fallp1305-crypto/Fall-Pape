import React, { useState } from 'react';
import { CheckCircle2, MapPin, Navigation, PackageCheck, Phone, Store, Truck } from 'lucide-react';
import type { Currency, Order, UserProfile } from '../types';
import { formatMoney } from '../i18n';
import { apiFetch, safeJson } from '../utils/api';
import { syncOrderStatusInFirestore } from '../firebase';

interface DriverWorkspaceProps {
  currentUser: UserProfile | null;
  authToken: string;
  currency: Currency;
  orders: Order[];
  onRequireAuth: () => void;
  onRefreshMarketplace: () => void;
}

export const DriverWorkspace: React.FC<DriverWorkspaceProps> = ({
  currentUser,
  authToken,
  currency,
  orders,
  onRequireAuth,
  onRefreshMarketplace,
}) => {
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState('');

  if (!currentUser || !authToken) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center space-y-4">
        <Truck className="w-10 h-10 mx-auto text-[#0F766E]" />
        <h2 className="text-2xl font-bold">Espace Livreur COM.COMMERCE</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Connectez-vous avec un profil Livreur pour consulter les courses disponibles et confirmer vos livraisons.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold"
        >
          Accéder à l’inscription / connexion
        </button>
      </div>
    );
  }

  const availableMissions = orders.filter(
    (o) => o.deliveryMode === 'home' && o.status === 'ready_for_delivery'
  );
  const myActiveDeliveries = orders.filter(
    (o) => o.driverId === currentUser.uid && o.status === 'in_transit'
  );
  const myCompleted = orders.filter(
    (o) => o.driverId === currentUser.uid && o.status === 'delivered'
  );
  const totalEarnings = myCompleted.reduce((s, o) => s + o.deliveryFee, 0);

  const handleSwitchToDriver = async () => {
    try {
      await apiFetch('/api/users/me', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ role: 'driver' }),
      });
      onRefreshMarketplace();
    } catch {
      setFeedback('Impossible de changer de profil.');
    }
  };

  const handleClaimDelivery = async (orderId: string) => {
    setFeedback('');
    try {
      const resp = await apiFetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status: 'in_transit' }),
      });
      const data = await safeJson<{ error?: string; order?: Order }>(resp);
      if (!resp.ok) {
        setFeedback(data.error || 'Action refusée.');
        return;
      }
      await syncOrderStatusInFirestore(orderId, {
        status: 'in_transit',
        driverId: currentUser.uid,
      });
      setFeedback('Course acceptée. Récupérez le colis en boutique.');
      onRefreshMarketplace();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Action refusée.');
    }
  };

  const handleConfirmDelivery = async (order: Order) => {
    setFeedback('');
    const enteredPin = pinInputs[order.id] || '';
    try {
      const resp = await apiFetch(`/api/orders/${order.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          status: 'delivered',
          deliveryCode: enteredPin || order.deliveryCode,
        }),
      });
      const data = await safeJson<{ error?: string; order?: Order }>(resp);
      if (!resp.ok) {
        setFeedback(data.error || 'Code de confirmation invalide.');
        return;
      }
      await syncOrderStatusInFirestore(order.id, {
        status: 'delivered',
        paymentStatus: 'paid',
        driverId: currentUser.uid,
      });
      setFeedback(`Livraison ${order.invoiceNumber} confirmée !`);
      onRefreshMarketplace();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erreur de confirmation.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
            Espace Livreur · {currentUser.firstName} {currentUser.lastName}
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {currentUser.driverVehicle || 'Moto Express'} · {currentUser.driverZone || currentUser.city}
          </p>
        </div>

        {currentUser.role !== 'driver' && currentUser.role !== 'admin' && (
          <button
            type="button"
            onClick={handleSwitchToDriver}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold"
          >
            Activer mon profil Livreur
          </button>
        )}
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-xs text-[#0F766E] dark:text-teal-300">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800">
          <p className="text-xs text-stone-500">Courses disponibles</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">{availableMissions.length}</p>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800">
          <p className="text-xs text-stone-500">En cours de livraison</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">{myActiveDeliveries.length}</p>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800">
          <p className="text-xs text-stone-500">Gains livraisons ({myCompleted.length})</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">{formatMoney(totalEarnings, currency)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Available Missions */}
        <section className="space-y-3">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Navigation className="w-4 h-4 text-[#0F766E]" />
            <span>Missions prêtes à enlever</span>
          </h2>
          {availableMissions.length === 0 ? (
            <div className="p-6 rounded-2xl bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 text-xs text-stone-500 leading-relaxed">
              Aucune nouvelle course prête pour le moment. Les commerçants envoient leurs colis ici dès qu’ils sont emballés.
            </div>
          ) : (
            availableMissions.map((ord) => (
              <div
                key={ord.id}
                className="p-5 rounded-2xl bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-sm">{ord.invoiceNumber}</span>
                  <span className="font-mono font-bold text-[#0F766E] dark:text-teal-400 tabular-nums text-sm">
                    +{formatMoney(ord.deliveryFee, currency)}
                  </span>
                </div>
                <div className="text-xs text-stone-600 dark:text-stone-400 space-y-1.5">
                  <p className="flex items-center gap-1.5">
                    <Store className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                    <span>Enlèvement : <strong>{ord.shopName}</strong></span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                    <span>Livraison : {ord.deliveryAddress}, {ord.deliveryCity}</span>
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <span>Client : {ord.clientName}</span>
                    {ord.clientPhone && (
                      <a
                        href={`tel:${ord.clientPhone}`}
                        className="inline-flex items-center gap-1 text-[#0F766E] dark:text-teal-400 font-medium hover:underline"
                      >
                        <Phone className="w-3 h-3" />
                        <span className="font-mono">{ord.clientPhone}</span>
                      </a>
                    )}
                  </div>
                  {ord.paymentMethod === 'cash_on_delivery' && (
                    <p className="text-[#C2410C] dark:text-amber-400 font-semibold">
                      À encaisser à la livraison : {formatMoney(ord.totalAmount, currency)}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleClaimDelivery(ord.id)}
                  className="w-full min-h-[44px] py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D655E]"
                >
                  Accepter la livraison
                </button>
              </div>
            ))
          )}
        </section>

        {/* Active Deliveries */}
        <section className="space-y-3">
          <h2 className="text-base font-bold flex items-center gap-2">
            <PackageCheck className="w-4 h-4 text-[#0F766E]" />
            <span>Livraisons en cours & Confirmation</span>
          </h2>
          {myActiveDeliveries.length === 0 ? (
            <div className="p-6 rounded-2xl bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 text-xs text-stone-500 leading-relaxed">
              Acceptez une mission disponible pour démarrer le suivi et la confirmation client.
            </div>
          ) : (
            myActiveDeliveries.map((ord) => (
              <div
                key={ord.id}
                className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-sm">{ord.invoiceNumber}</span>
                  <span className="text-xs text-[#0F766E] dark:text-teal-400 font-semibold">En transit</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-400">
                  <span>{ord.clientName} · {ord.deliveryAddress}</span>
                  {ord.clientPhone && (
                    <a href={`tel:${ord.clientPhone}`} className="inline-flex items-center gap-1 text-[#0F766E] font-mono hover:underline">
                      <Phone className="w-3 h-3" /> {ord.clientPhone}
                    </a>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={pinInputs[ord.id] || ''}
                    onChange={(e) => setPinInputs((prev) => ({ ...prev, [ord.id]: e.target.value }))}
                    placeholder={`Code PIN client (ex: ${ord.deliveryCode})`}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs font-mono text-stone-900 dark:text-stone-100"
                  />
                  <button
                    type="button"
                    onClick={() => handleConfirmDelivery(ord)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Confirmer livraison</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
};
