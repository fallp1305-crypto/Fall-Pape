import React, { useEffect, useState } from 'react';
import { Award, FileText, Printer, RotateCcw, User, X } from 'lucide-react';
import type { Currency, Order, ReturnRequest, UserProfile } from '../types';
import { formatMoney } from '../i18n';
import { apiFetch, safeJson } from '../utils/api';

interface OrdersAndProfileViewProps {
  currentUser: UserProfile | null;
  authToken: string;
  currency: Currency;
  orders: Order[];
  returns: ReturnRequest[];
  onRequireAuth: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onRefreshMarketplace: () => void;
}

export const OrdersAndProfileView: React.FC<OrdersAndProfileViewProps> = ({
  currentUser,
  authToken,
  currency,
  orders,
  returns,
  onRequireAuth,
  onUserUpdated,
  onRefreshMarketplace,
}) => {
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [returnOrder, setReturnOrder] = useState<Order | null>(null);
  const [returnReason, setReturnReason] = useState('');

  // Profile editor state
  const [firstName, setFirstName] = useState(currentUser?.firstName || '');
  const [lastName, setLastName] = useState(currentUser?.lastName || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [address, setAddress] = useState(currentUser?.address || '');
  const [city, setCity] = useState(currentUser?.city || '');
  const [photoUrl, setPhotoUrl] = useState(currentUser?.photoUrl || '');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (currentUser) {
      setFirstName(currentUser.firstName);
      setLastName(currentUser.lastName);
      setPhone(currentUser.phone);
      setAddress(currentUser.address);
      setCity(currentUser.city);
      setPhotoUrl(currentUser.photoUrl);
    }
  }, [currentUser?.uid]);

  if (!currentUser || !authToken) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center space-y-4">
        <FileText className="w-10 h-10 mx-auto text-[#0F766E]" />
        <h2 className="text-2xl font-bold">Commandes, Factures & Profil</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Connectez-vous pour suivre vos livraisons, télécharger vos factures et gérer votre compte fidélité.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-6 py-2.5 rounded-lg bg-[#0F766E] text-white text-sm font-semibold"
        >
          Se connecter / S’inscrire
        </button>
      </div>
    );
  }

  const myOrders = orders.filter((o) => o.clientId === currentUser.uid);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg('');
    try {
      const resp = await apiFetch('/api/users/me', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ firstName, lastName, phone, address, city, photoUrl }),
      });
      const data = await safeJson<{ user: UserProfile }>(resp);
      if (resp.ok) {
        onUserUpdated(data.user);
        setSavedMsg('Profil mis à jour.');
      }
    } catch (err) {
      setSavedMsg(err instanceof Error ? err.message : 'Erreur de mise à jour.');
    }
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnOrder) return;
    try {
      const resp = await apiFetch('/api/returns', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ orderId: returnOrder.id, reason: returnReason }),
      });
      if (resp.ok) {
        setReturnOrder(null);
        setReturnReason('');
        onRefreshMarketplace();
      }
    } catch {
      setSavedMsg('Impossible d’envoyer la demande.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: Profile & Loyalty */}
      <div className="lg:col-span-4 space-y-5">
        <div className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            {currentUser.photoUrl ? (
              <img
                src={currentUser.photoUrl}
                alt={currentUser.firstName}
                className="w-12 h-12 rounded-full object-cover"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-stone-100 dark:bg-stone-800 flex items-center justify-center">
                <User className="w-5 h-5 text-stone-500" />
              </div>
            )}
            <div>
              <h2 className="text-base font-bold">
                {currentUser.firstName} {currentUser.lastName}
              </h2>
              <p className="text-xs text-stone-500">
                {currentUser.role} · {currentUser.city}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0F766E] dark:text-teal-400">
              <Award className="w-4 h-4" />
              <span>Programme fidélité</span>
            </div>
            <span className="font-mono font-bold tabular-nums text-sm">{currentUser.loyaltyPoints} pts</span>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-3 pt-2 border-t border-stone-200 dark:border-stone-800">
            <h3 className="text-xs font-bold text-stone-700 dark:text-stone-300">Informations personnelles</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Prénom"
                className="min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs"
              />
              <input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Nom"
                className="min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs"
              />
            </div>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Téléphone"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs"
            />
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Adresse"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs"
            />
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Ville"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs"
            />
            <input
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              placeholder="URL Photo de profil"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs"
            />
            <button type="submit" className="w-full min-h-[44px] py-2 rounded-lg bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold">
              Mettre à jour le profil
            </button>
            {savedMsg && <p className="text-xs text-[#0F766E]">{savedMsg}</p>}
          </form>
        </div>
      </div>

      {/* Right: Orders, Tracking, Invoices, Returns */}
      <div className="lg:col-span-8 space-y-5">
        <h2 className="text-xl font-bold">Mes Commandes & Suivi ({myOrders.length})</h2>
        {myOrders.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 text-center text-sm text-stone-500">
            Vous n’avez pas encore passé de commande.
          </div>
        ) : (
          <div className="space-y-4">
            {myOrders.map((ord) => {
              const existingReturn = returns.find((r) => r.orderId === ord.id);
              return (
                <div
                  key={ord.id}
                  className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-sm">{ord.invoiceNumber}</span>
                      <span className="text-xs text-stone-500 ml-2">· {ord.shopName}</span>
                    </div>
                    <span className="text-xs font-semibold text-[#0F766E] dark:text-teal-400">
                      Statut : {ord.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <p className="text-xs text-stone-600 dark:text-stone-400">
                    {ord.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100 dark:border-stone-800 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-mono font-bold tabular-nums">
                        Total : {formatMoney(ord.totalAmount, currency)} ({ord.paymentMethod})
                      </p>
                      <p className="text-stone-500 font-mono">
                        Code confirmation livraison : {ord.deliveryCode}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => setInvoiceOrder(ord)}
                        className="min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 font-medium inline-flex items-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Facture</span>
                      </button>
                      {ord.status === 'delivered' && !existingReturn && (
                        <button
                          type="button"
                          onClick={() => setReturnOrder(ord)}
                          className="min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg border border-amber-300 text-amber-700 dark:text-amber-400 font-medium inline-flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Retour / Remboursement</span>
                        </button>
                      )}
                      {existingReturn && (
                        <span className="text-xs font-medium text-amber-600">
                          Retour : {existingReturn.status}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Invoice Modal */}
      {invoiceOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-t-3xl sm:rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <h3 className="text-base font-bold">COM.COMMERCE — Facture officielle</h3>
                <p className="text-xs font-mono text-stone-500">{invoiceOrder.invoiceNumber}</p>
              </div>
              <button type="button" onClick={() => setInvoiceOrder(null)} aria-label="Fermer la facture" className="no-print min-w-[44px] min-h-[44px] flex items-center justify-center">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs space-y-1 text-stone-600 dark:text-stone-300">
              <p><strong>Client :</strong> {invoiceOrder.clientName} ({invoiceOrder.clientPhone})</p>
              <p><strong>Boutique :</strong> {invoiceOrder.shopName}</p>
              <p><strong>Adresse :</strong> {invoiceOrder.deliveryAddress}, {invoiceOrder.deliveryCity}</p>
              <p><strong>Paiement :</strong> {invoiceOrder.paymentMethod} ({invoiceOrder.paymentStatus})</p>
            </div>
            <div className="border-t border-b border-stone-200 dark:border-stone-800 py-3 space-y-2 text-xs">
              {invoiceOrder.items.map((i, idx) => (
                <div key={idx} className="flex justify-between">
                  <span>{i.qty}× {i.name}</span>
                  <span className="font-mono tabular-nums">{formatMoney(i.unitPrice * i.qty, currency)}</span>
                </div>
              ))}
              <div className="flex justify-between text-stone-500">
                <span>Frais de livraison</span>
                <span className="font-mono tabular-nums">{formatMoney(invoiceOrder.deliveryFee, currency)}</span>
              </div>
            </div>
            <div className="flex justify-between font-bold text-sm">
              <span>Total TTC</span>
              <span className="font-mono tabular-nums">{formatMoney(invoiceOrder.totalAmount, currency)}</span>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print w-full min-h-[44px] py-2.5 rounded-lg bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold"
            >
              Imprimer / Enregistrer en PDF
            </button>
          </div>
        </div>
      )}

      {/* Return Modal */}
      {returnOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSubmitReturn}
            className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-t-3xl sm:rounded-xl max-w-md w-full p-5 space-y-4"
          >
            <h4 className="text-base font-bold">Demande de retour · {returnOrder.invoiceNumber}</h4>
            <textarea
              required
              rows={3}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Indiquez la raison du retour ou de la demande de remboursement..."
              className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturnOrder(null)}
                className="min-h-[44px] px-4 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs"
              >
                Annuler
              </button>
              <button type="submit" className="min-h-[44px] px-4 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold">
                Soumettre la demande
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
