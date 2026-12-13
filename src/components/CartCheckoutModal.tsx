import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CreditCard, MapPin, Minus, Plus, Smartphone, Store, Trash2, Truck, X } from 'lucide-react';
import type {
  Currency,
  DeliveryMode,
  Order,
  PaymentMethod,
  Product,
  PromoCode,
  Shop,
  UserProfile,
} from '../types';
import { computeDistanceKm, formatMoney } from '../i18n';
import { apiFetch, safeJson } from '../utils/api';
import { syncOrderToFirestore } from '../firebase';

export interface CartEntry {
  product: Product;
  qty: number;
  isWholesale: boolean;
  negotiatedPrice?: number;
}

interface CartCheckoutModalProps {
  open: boolean;
  onClose: () => void;
  cart: CartEntry[];
  shops: Shop[];
  promos: PromoCode[];
  currency: Currency;
  currentUser: UserProfile | null;
  authToken: string;
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onOrdersCreated: (orders: Order[], newLoyaltyPoints: number) => void;
  onRequireAuth: () => void;
}

export const CartCheckoutModal: React.FC<CartCheckoutModalProps> = ({
  open,
  onClose,
  cart,
  shops,
  promos,
  currency,
  currentUser,
  authToken,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOrdersCreated,
  onRequireAuth,
}) => {
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('home');
  const [deliveryAddress, setDeliveryAddress] = useState(currentUser?.address || 'Plateau, Avenue Roume');
  const [deliveryCity, setDeliveryCity] = useState(currentUser?.city || 'Dakar');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('wave');
  const [paymentPhone, setPaymentPhone] = useState(currentUser?.phone || '+221770000000');
  const [promoInput, setPromoInput] = useState('');
  const [usePoints, setUsePoints] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrders, setConfirmedOrders] = useState<Order[]>([]);

  useEffect(() => {
    if (currentUser) {
      if (currentUser.address) setDeliveryAddress(currentUser.address);
      if (currentUser.city) setDeliveryCity(currentUser.city);
      if (currentUser.phone) setPaymentPhone(currentUser.phone);
    }
  }, [currentUser?.uid]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmedOrders([]);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const shopMap = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);

  const subtotal = useMemo(() => {
    return cart.reduce((sum, entry) => {
      const p = entry.product;
      const isWhole = Boolean(p.wholesalePrice && p.wholesaleMinQty && entry.qty >= p.wholesaleMinQty);
      let unit = p.promoPrice && p.promoPrice < p.price ? p.promoPrice : p.price;
      if (isWhole && p.wholesalePrice) unit = p.wholesalePrice;
      if (entry.negotiatedPrice) unit = entry.negotiatedPrice;
      return sum + unit * entry.qty;
    }, 0);
  }, [cart]);

  const matchedPromo = useMemo(() => {
    const clean = promoInput.trim().toUpperCase();
    if (!clean) return undefined;
    return promos.find((pr) => pr.active && pr.code.toUpperCase() === clean);
  }, [promoInput, promos]);

  const promoDiscount = matchedPromo ? Math.round((subtotal * matchedPromo.discountPercent) / 100) : 0;
  const pointsDiscount =
    usePoints && currentUser && currentUser.loyaltyPoints >= 100 ? Math.min(2500, subtotal - promoDiscount) : 0;

  const estimatedDeliveryFee = useMemo(() => {
    if (deliveryMode === 'pickup' || cart.length === 0) return 0;
    const uniqueShops = new Set(cart.map((c) => c.product.shopId));
    let totalFee = 0;
    uniqueShops.forEach((shopId) => {
      const shop = shopMap.get(shopId);
      const dist = shop
        ? computeDistanceKm(shop.lat, shop.lng, currentUser?.lat || 14.69, currentUser?.lng || -17.44)
        : 3;
      totalFee += Math.min(5000, Math.max(1000, Math.round(1000 + dist * 180)));
    });
    return totalFee;
  }, [deliveryMode, cart, shopMap, currentUser]);

  const grandTotal = Math.max(0, subtotal - promoDiscount - pointsDiscount + estimatedDeliveryFee);

  if (!open) return null;

  const handleCloseDrawer = () => {
    setConfirmedOrders([]);
    onClose();
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !currentUser) {
      onClose();
      onRequireAuth();
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const resp = await apiFetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          items: cart.map((c) => ({
            productId: c.product.id,
            qty: c.qty,
            negotiatedPrice: c.negotiatedPrice,
          })),
          deliveryMode,
          deliveryAddress,
          deliveryCity,
          deliveryLat: currentUser.lat,
          deliveryLng: currentUser.lng,
          paymentMethod,
          promoCode: matchedPromo?.code || '',
          useLoyaltyPoints: usePoints,
        }),
      });
      const data = await safeJson<{ error?: string; orders: Order[]; loyaltyPoints: number }>(resp);
      if (!resp.ok) throw new Error(data.error || 'Commande refusée.');
      await Promise.allSettled(data.orders.map((ord) => syncOrderToFirestore(ord)));
      setConfirmedOrders(data.orders);
      onOrdersCreated(data.orders, data.loyaltyPoints);
      onClearCart();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du paiement.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={handleCloseDrawer}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-drawer-in bg-white dark:bg-[#141921] w-full max-w-xl h-full overflow-y-auto border-l border-stone-200 dark:border-stone-800 p-4 sm:p-6 flex flex-col justify-between"
      >
        <div className="space-y-5 sm:space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-stone-200 dark:border-stone-800">
            <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
              {confirmedOrders.length > 0 ? 'Commande confirmée' : `Panier & Paiement (${cart.length})`}
            </h2>
            <button
              type="button"
              onClick={handleCloseDrawer}
              aria-label="Fermer le panier"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {confirmedOrders.length > 0 ? (
            <div className="space-y-5">
              <div className="p-5 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 space-y-2">
                <div className="flex items-center gap-2 text-[#0F766E] dark:text-teal-400 font-bold">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Paiement & Facturation enregistrés</span>
                </div>
                <p className="text-xs text-stone-600 dark:text-stone-300">
                  Vos commandes ont été transmises aux commerçants. Vous pouvez suivre la livraison et imprimer votre facture depuis l’onglet Commandes.
                </p>
              </div>
              {confirmedOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between font-bold text-stone-900 dark:text-stone-100">
                    <span className="font-mono">{ord.invoiceNumber}</span>
                    <span className="font-mono tabular-nums">{formatMoney(ord.totalAmount, currency)}</span>
                  </div>
                  <p className="text-stone-500">
                    Boutique : {ord.shopName} · Mode : {ord.deliveryMode === 'home' ? 'Livraison domicile' : 'Retrait boutique'}
                  </p>
                  <p className="font-mono text-[#0F766E] dark:text-teal-400 font-semibold">
                    Code de confirmation livraison : {ord.deliveryCode}
                  </p>
                </div>
              ))}
              <button
                type="button"
                onClick={handleCloseDrawer}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-sm font-semibold"
              >
                Fermer
              </button>
            </div>
          ) : cart.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm font-medium text-stone-600 dark:text-stone-400">Votre panier est vide.</p>
              <button
                type="button"
                onClick={handleCloseDrawer}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-semibold"
              >
                Continuer vos achats
              </button>
            </div>
          ) : (
            <form onSubmit={handlePlaceOrder} className="space-y-6">
              {error && (
                <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              {/* Items List */}
              <div className="space-y-3">
                {cart.map((entry) => {
                  const p = entry.product;
                  const isWhole = Boolean(p.wholesalePrice && p.wholesaleMinQty && entry.qty >= p.wholesaleMinQty);
                  const unit =
                    entry.negotiatedPrice ||
                    (isWhole && p.wholesalePrice ? p.wholesalePrice : p.promoPrice || p.price);
                  return (
                    <div
                      key={p.id}
                      className="p-3 rounded-xl border border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">{p.name}</p>
                        <p className="text-xs font-mono tabular-nums text-stone-500">
                          {formatMoney(unit, currency)} × {entry.qty}{' '}
                          {entry.negotiatedPrice ? '· Prix négocié' : isWhole ? '· Tarif gros' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(p.id, -1)}
                          aria-label="Diminuer la quantité"
                          className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-7 text-center text-xs font-mono tabular-nums">{entry.qty}</span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(p.id, 1)}
                          aria-label="Augmenter la quantité"
                          className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(p.id)}
                          aria-label="Supprimer l'article"
                          className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Delivery Mode */}
              <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-stone-800">
                <h3 className="text-xs font-bold text-stone-700 dark:text-stone-300">Mode de livraison</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('home')}
                    className={`min-h-[44px] p-3 rounded-xl border text-left flex items-center gap-2.5 text-xs font-semibold transition-colors ${
                      deliveryMode === 'home'
                        ? 'border-[#0F766E] bg-teal-50/60 dark:bg-teal-950/30 text-[#0F766E] dark:text-teal-300'
                        : 'border-stone-200 dark:border-stone-800'
                    }`}
                  >
                    <Truck className="w-4 h-4 shrink-0" />
                    <span>Livraison à domicile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('pickup')}
                    className={`min-h-[44px] p-3 rounded-xl border text-left flex items-center gap-2.5 text-xs font-semibold transition-colors ${
                      deliveryMode === 'pickup'
                        ? 'border-[#0F766E] bg-teal-50/60 dark:bg-teal-950/30 text-[#0F766E] dark:text-teal-300'
                        : 'border-stone-200 dark:border-stone-800'
                    }`}
                  >
                    <Store className="w-4 h-4 shrink-0" />
                    <span>Retrait en boutique (0 F)</span>
                  </button>
                </div>

                {deliveryMode === 'home' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2 relative">
                      <MapPin className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        required
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="Lieu exact de livraison"
                        className="w-full min-h-[44px] pl-8 pr-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs text-stone-900 dark:text-stone-100"
                      />
                    </div>
                    <input
                      required
                      value={deliveryCity}
                      onChange={(e) => setDeliveryCity(e.target.value)}
                      placeholder="Ville"
                      className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs text-stone-900 dark:text-stone-100"
                    />
                  </div>
                )}
              </div>

              {/* Promo Code & Loyalty */}
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Code promo (ex: TERANGA15)"
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs text-stone-900 dark:text-stone-100 uppercase font-mono"
                  />
                  {matchedPromo ? (
                    <span className="px-3 py-2 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-300 text-xs font-mono font-semibold flex items-center">
                      -{matchedPromo.discountPercent}%
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPromoInput('TERANGA15')}
                      className="min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800 whitespace-nowrap"
                    >
                      Essayer TERANGA15
                    </button>
                  )}
                </div>
                {currentUser && currentUser.loyaltyPoints >= 100 && (
                  <label className="flex items-center gap-2 min-h-[44px] text-xs text-stone-600 dark:text-stone-400">
                    <input
                      type="checkbox"
                      checked={usePoints}
                      onChange={(e) => setUsePoints(e.target.checked)}
                      className="w-4 h-4"
                    />
                    <span>Utiliser 100 points fidélité (-2 500 FCFA) · Solde : {currentUser.loyaltyPoints} pts</span>
                  </label>
                )}
              </div>

              {/* Payment Methods */}
              <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-stone-800">
                <h3 className="text-xs font-bold text-stone-700 dark:text-stone-300">Moyen de paiement</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'wave', label: 'Wave', icon: Smartphone },
                    { id: 'orange_money', label: 'Orange Money', icon: Smartphone },
                    { id: 'free_money', label: 'Free Money', icon: Smartphone },
                    { id: 'card', label: 'Carte Bancaire', icon: CreditCard },
                    { id: 'cash_on_delivery', label: 'À la livraison', icon: Truck },
                  ].map((pm) => {
                    const Icon = pm.icon;
                    const active = paymentMethod === pm.id;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id as PaymentMethod)}
                        className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#0F766E] bg-teal-50/60 dark:bg-teal-950/30 text-[#0F766E] dark:text-teal-300'
                            : 'border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{pm.label}</span>
                      </button>
                    );
                  })}
                </div>
                {paymentMethod !== 'cash_on_delivery' && (
                  <input
                    required
                    value={paymentPhone}
                    onChange={(e) => setPaymentPhone(e.target.value)}
                    placeholder={
                      paymentMethod === 'card' ? '4532 •••• •••• 8891' : 'Numéro Mobile Money (+221 77...)'
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs font-mono text-stone-900 dark:text-stone-100"
                  />
                )}
              </div>

              {/* Totals Summary */}
              <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-900/70 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-stone-500">Sous-total articles</span>
                  <span className="font-mono tabular-nums">{formatMoney(subtotal, currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Frais de livraison calculés</span>
                  <span className="font-mono tabular-nums">{formatMoney(estimatedDeliveryFee, currency)}</span>
                </div>
                {(promoDiscount > 0 || pointsDiscount > 0) && (
                  <div className="flex justify-between text-[#0F766E] dark:text-teal-400">
                    <span>Réductions appliquées</span>
                    <span className="font-mono tabular-nums">-{formatMoney(promoDiscount + pointsDiscount, currency)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-stone-200 dark:border-stone-800 text-sm font-bold">
                  <span>Total à payer</span>
                  <span className="font-mono tabular-nums">{formatMoney(grandTotal, currency)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] py-3 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D655E] active:scale-[0.99] transition-all disabled:opacity-50"
              >
                {submitting ? 'Traitement en cours…' : `Confirmer & Payer (${formatMoney(grandTotal, currency)})`}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
