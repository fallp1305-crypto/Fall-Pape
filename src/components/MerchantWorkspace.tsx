import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Check, Edit3, Megaphone, Package, Plus, Store, Trash2, X } from 'lucide-react';
import {
  type BusinessCategory,
  type Currency,
  type Order,
  type OrderStatus,
  type Product,
  type PromoCode,
  type ReturnRequest,
  type Shop,
  type UserProfile,
} from '../types';
import { formatMoney } from '../i18n';
import { apiFetch, safeJson } from '../utils/api';
import { MediaFallback } from './MediaFallback';

interface MerchantWorkspaceProps {
  currentUser: UserProfile | null;
  authToken: string;
  categories: BusinessCategory[];
  currency: Currency;
  shops: Shop[];
  products: Product[];
  orders: Order[];
  promos: PromoCode[];
  returns: ReturnRequest[];
  onRequireAuth: () => void;
  onRefreshMarketplace: () => void;
}

export const MerchantWorkspace: React.FC<MerchantWorkspaceProps> = ({
  currentUser,
  authToken,
  categories,
  currency,
  shops,
  products,
  orders,
  promos,
  returns,
  onRequireAuth,
  onRefreshMarketplace,
}) => {
  const myShops = useMemo(
    () => (currentUser ? shops.filter((s) => s.ownerId === currentUser.uid) : []),
    [shops, currentUser]
  );
  const myProducts = useMemo(
    () => (currentUser ? products.filter((p) => p.ownerId === currentUser.uid) : []),
    [products, currentUser]
  );
  const myOrders = useMemo(
    () => (currentUser ? orders.filter((o) => o.merchantId === currentUser.uid) : []),
    [orders, currentUser]
  );
  const myReturns = useMemo(
    () => (currentUser ? returns.filter((r) => r.merchantId === currentUser.uid) : []),
    [returns, currentUser]
  );

  const [activeTab, setActiveTab] = useState<'overview' | 'products' | 'orders' | 'shop' | 'promos'>('overview');

  // Shop form
  const activeShop = myShops[0];
  const [shopName, setShopName] = useState(activeShop?.name || '');
  const [shopCategory, setShopCategory] = useState(activeShop?.category || categories[0]?.id || 'alimentation');
  const [shopCity, setShopCity] = useState(activeShop?.city || currentUser?.city || 'Dakar');
  const [shopAddress, setShopAddress] = useState(activeShop?.address || currentUser?.address || '');
  const [shopDesc, setShopDesc] = useState(activeShop?.description || '');
  const [shopLogo, setShopLogo] = useState(activeShop?.logoUrl || './src/assets/images/shop_food_market_1797006196230.jpg');
  const [shopBanner, setShopBanner] = useState(activeShop?.bannerUrl || './src/assets/images/hero_marketplace_showcase_1797006195270.jpg');
  const [salesMode, setSalesMode] = useState<'retail' | 'wholesale' | 'both'>(activeShop?.salesMode || 'both');

  useEffect(() => {
    if (activeShop) {
      setShopName(activeShop.name);
      setShopCategory(activeShop.category);
      setShopCity(activeShop.city);
      setShopAddress(activeShop.address);
      setShopDesc(activeShop.description);
      setShopLogo(activeShop.logoUrl);
      setShopBanner(activeShop.bannerUrl);
      setSalesMode(activeShop.salesMode);
    }
  }, [activeShop?.id]);

  // Product form
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodPromo, setProdPromo] = useState('');
  const [prodWholesale, setProdWholesale] = useState('');
  const [prodWholesaleQty, setProdWholesaleQty] = useState('5');
  const [prodStock, setProdStock] = useState('20');
  const [prodImage, setProdImage] = useState('./src/assets/images/product_featured_bundle_1797006196556.jpg');
  const [prodVideo, setProdVideo] = useState('');
  const [prodNegotiable, setProdNegotiable] = useState(true);
  const [prodDeal, setProdDeal] = useState(false);

  // Promo form
  const [promoCode, setPromoCode] = useState('');
  const [promoPct, setPromoPct] = useState('15');
  const [feedback, setFeedback] = useState('');

  if (!currentUser || !authToken) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center space-y-4">
        <Store className="w-10 h-10 mx-auto text-[#0F766E]" />
        <h2 className="text-2xl font-bold">Espace Commerçant COM.COMMERCE</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Connectez-vous ou créez votre compte commerçant pour ouvrir votre boutique, publier vos produits et gérer vos commandes.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-6 py-2.5 rounded-lg bg-[#0F766E] text-white text-sm font-semibold"
        >
          Créer un compte / Se connecter
        </button>
      </div>
    );
  }

  const totalRevenue = myOrders
    .filter((o) => o.status !== 'rejected' && o.status !== 'cancelled')
    .reduce((s, o) => s + o.totalAmount, 0);
  const uniqueCustomers = Array.from(
    new Map(myOrders.map((o) => [o.clientId, { id: o.clientId, name: o.clientName, phone: o.clientPhone }])).values()
  );

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      const endpoint = activeShop ? `/api/shops/${activeShop.id}` : '/api/shops';
      const method = activeShop ? 'PATCH' : 'POST';
      const resp = await apiFetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          name: shopName,
          category: shopCategory,
          city: shopCity,
          address: shopAddress,
          description: shopDesc,
          logoUrl: shopLogo,
          bannerUrl: shopBanner,
          salesMode,
        }),
      });
      const data = await safeJson<{ error?: string }>(resp);
      if (!resp.ok) {
        setFeedback(data.error || 'Erreur lors de la sauvegarde.');
        return;
      }
      setFeedback('Boutique enregistrée avec succès.');
      onRefreshMarketplace();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShop) {
      setFeedback('Créez d’abord votre boutique dans l’onglet Ma Boutique.');
      return;
    }
    setFeedback('');
    try {
      const endpoint = editingProductId ? `/api/products/${editingProductId}` : '/api/products';
      const method = editingProductId ? 'PATCH' : 'POST';
      const resp = await apiFetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          shopId: activeShop.id,
          name: prodName,
          description: prodDesc,
          category: activeShop.category,
          price: Number(prodPrice),
          promoPrice: prodPromo ? Number(prodPromo) : 0,
          wholesalePrice: prodWholesale ? Number(prodWholesale) : 0,
          wholesaleMinQty: Number(prodWholesaleQty) || 5,
          stock: Number(prodStock),
          imageUrl: prodImage,
          videoUrl: prodVideo,
          negotiable: prodNegotiable,
          isDealOfDay: prodDeal,
        }),
      });
      const data = await safeJson<{ error?: string }>(resp);
      if (!resp.ok) {
        setFeedback(data.error || 'Erreur produit.');
        return;
      }
      setEditingProductId(null);
      setProdName('');
      setProdDesc('');
      setProdPrice('');
      setProdPromo('');
      setProdWholesale('');
      setFeedback('Catalogue mis à jour.');
      onRefreshMarketplace();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erreur produit.');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await apiFetch(`/api/products/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      onRefreshMarketplace();
    } catch {
      setFeedback('Impossible de supprimer ce produit.');
    }
  };

  const handleOrderStatus = async (orderId: string, status: OrderStatus) => {
    try {
      await apiFetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status }),
      });
      onRefreshMarketplace();
    } catch {
      setFeedback('Mise à jour de commande impossible.');
    }
  };

  const handleToggleSponsored = async () => {
    if (!activeShop) return;
    try {
      await apiFetch(`/api/shops/${activeShop.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ isSponsored: !activeShop.isSponsored }),
      });
      onRefreshMarketplace();
    } catch {
      setFeedback('Impossible de modifier la campagne.');
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const resp = await apiFetch('/api/promos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          code: promoCode,
          discountPercent: Number(promoPct),
          shopId: activeShop?.id,
        }),
      });
      if (resp.ok) {
        setPromoCode('');
        setFeedback('Code promotionnel activé.');
        onRefreshMarketplace();
      }
    } catch {
      setFeedback('Impossible de créer le code promo.');
    }
  };

  const handleReturnDecision = async (retId: string, status: 'approved' | 'refunded' | 'rejected') => {
    try {
      await apiFetch(`/api/returns/${retId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status }),
      });
      onRefreshMarketplace();
    } catch {
      setFeedback('Action impossible.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
            Espace Commerçant {activeShop ? `· ${activeShop.name}` : ''}
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Gérez votre boutique, vos produits, vos stocks, vos commandes et vos campagnes promotionnelles
          </p>
        </div>

        <div className="w-full md:w-auto max-w-full flex items-center gap-1 p-1 bg-stone-100 dark:bg-stone-800/80 rounded-lg overflow-x-auto">
          {[
            { id: 'overview', label: 'Statistiques & Clients' },
            { id: 'products', label: `Produits (${myProducts.length})` },
            { id: 'orders', label: `Commandes (${myOrders.length})` },
            { id: 'promos', label: 'Publicité & Promos' },
            { id: 'shop', label: activeShop ? 'Ma Boutique' : 'Créer Boutique' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-sm'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-xs text-[#0F766E] dark:text-teal-300">
          {feedback}
        </div>
      )}

      {!activeShop && activeTab !== 'shop' && (
        <div className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold">Vous n’avez pas encore créé votre boutique</h3>
            <p className="text-xs text-stone-500">Configurez votre logo, votre type de commerce et votre adresse en 1 minute.</p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('shop')}
            className="px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold"
          >
            Créer ma boutique
          </button>
        </div>
      )}

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800">
              <p className="text-xs text-stone-500">Chiffre d’affaires</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1">{formatMoney(totalRevenue, currency)}</p>
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800">
              <p className="text-xs text-stone-500">Commandes totales</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1">{myOrders.length}</p>
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800">
              <p className="text-xs text-stone-500">Produits actifs</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1">{myProducts.length}</p>
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800">
              <p className="text-xs text-stone-500">Clients uniques</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1">{uniqueCustomers.length}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#0F766E]" />
                <span>Ventes par produit</span>
              </h3>
              <div className="divide-y divide-stone-100 dark:divide-stone-800">
                {myProducts.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="font-medium truncate pr-4">{p.name}</span>
                    <span className="font-mono tabular-nums text-stone-500">
                      {p.salesCount} vendus · Stock {p.stock}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold">Portefeuille clients</h3>
              {uniqueCustomers.length === 0 ? (
                <p className="text-xs text-stone-500">Vos clients apparaîtront ici dès la première commande.</p>
              ) : (
                <div className="divide-y divide-stone-100 dark:divide-stone-800">
                  {uniqueCustomers.map((c) => (
                    <div key={c.id} className="py-2.5 flex items-center justify-between text-xs">
                      <span className="font-medium">{c.name}</span>
                      <span className="font-mono text-stone-500">{c.phone}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'products' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveProduct}
            className="lg:col-span-5 bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4"
          >
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#0F766E]" />
              <span>{editingProductId ? 'Modifier le produit' : 'Ajouter un nouveau produit'}</span>
            </h3>
            <input
              required
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="Nom du produit *"
              className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
            />
            <textarea
              rows={2}
              value={prodDesc}
              onChange={(e) => setProdDesc(e.target.value)}
              placeholder="Description détaillée..."
              className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                type="number"
                value={prodPrice}
                onChange={(e) => setProdPrice(e.target.value)}
                placeholder="Prix détail (FCFA) *"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs tabular-nums"
              />
              <input
                type="number"
                value={prodPromo}
                onChange={(e) => setProdPromo(e.target.value)}
                placeholder="Prix promo (optionnel)"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs tabular-nums"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="number"
                value={prodWholesale}
                onChange={(e) => setProdWholesale(e.target.value)}
                placeholder="Prix gros"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs tabular-nums"
              />
              <input
                type="number"
                value={prodWholesaleQty}
                onChange={(e) => setProdWholesaleQty(e.target.value)}
                placeholder="Qté min gros"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs tabular-nums"
              />
              <input
                required
                type="number"
                value={prodStock}
                onChange={(e) => setProdStock(e.target.value)}
                placeholder="Stock"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs tabular-nums"
              />
            </div>
            <input
              value={prodImage}
              onChange={(e) => setProdImage(e.target.value)}
              placeholder="URL Photo du produit"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs"
            />
            <input
              value={prodVideo}
              onChange={(e) => setProdVideo(e.target.value)}
              placeholder="URL Vidéo de démonstration (optionnel)"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs"
            />
            <div className="flex flex-col gap-2 text-xs">
              <label className="inline-flex items-center gap-2 min-h-[36px]">
                <input type="checkbox" checked={prodNegotiable} onChange={(e) => setProdNegotiable(e.target.checked)} className="w-4 h-4" />
                <span>Négociation de prix autorisée</span>
              </label>
              <label className="inline-flex items-center gap-2 min-h-[36px]">
                <input type="checkbox" checked={prodDeal} onChange={(e) => setProdDeal(e.target.checked)} className="w-4 h-4" />
                <span>Mettre en avant dans « Offres du jour »</span>
              </label>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[44px] py-2.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold"
              >
                {editingProductId ? 'Enregistrer modifications' : 'Publier le produit'}
              </button>
              {editingProductId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingProductId(null);
                    setProdName('');
                  }}
                  className="px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 text-xs"
                >
                  Annuler
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {myProducts.map((p) => (
              <div
                key={p.id}
                className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[16/9] bg-stone-100 dark:bg-stone-900">
                  <MediaFallback src={p.imageUrl} alt={p.name} />
                </div>
                <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                  <div>
                    <h4 className="text-sm font-bold truncate">{p.name}</h4>
                    <p className="text-xs font-mono tabular-nums text-[#0F766E] dark:text-teal-400">
                      {formatMoney(p.promoPrice || p.price, currency)} · Stock : {p.stock}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProductId(p.id);
                        setProdName(p.name);
                        setProdDesc(p.description);
                        setProdPrice(String(p.price));
                        setProdPromo(p.promoPrice ? String(p.promoPrice) : '');
                        setProdWholesale(p.wholesalePrice ? String(p.wholesalePrice) : '');
                        setProdStock(String(p.stock));
                        setProdImage(p.imageUrl);
                        setProdVideo(p.videoUrl || '');
                        setProdNegotiable(p.negotiable);
                        setProdDeal(p.isDealOfDay);
                      }}
                      className="flex-1 min-h-[44px] sm:min-h-0 py-1.5 rounded border border-stone-200 dark:border-stone-700 text-xs font-medium inline-flex items-center justify-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(p.id)}
                      aria-label="Supprimer le produit"
                      className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded border border-red-200 dark:border-red-900 text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="space-y-6">
          <div className="space-y-3">
            {myOrders.length === 0 ? (
              <p className="text-sm text-stone-500">Aucune commande reçue pour l’instant.</p>
            ) : (
              myOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-sm">{ord.invoiceNumber}</span>
                      <span className="text-stone-500">· {ord.clientName} ({ord.clientPhone})</span>
                    </div>
                    <p className="text-stone-600 dark:text-stone-400">
                      {ord.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                    </p>
                    <p className="font-mono tabular-nums font-semibold">
                      Total : {formatMoney(ord.totalAmount, currency)} · Paiement : {ord.paymentMethod} ({ord.paymentStatus}) · Statut : {ord.status}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    {ord.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOrderStatus(ord.id, 'accepted')}
                          className="flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Accepter
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOrderStatus(ord.id, 'rejected')}
                          className="flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg border border-red-300 text-red-600 text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" /> Refuser
                        </button>
                      </>
                    )}
                    {ord.status === 'accepted' && ord.deliveryMode === 'home' && (
                      <button
                        type="button"
                        onClick={() => handleOrderStatus(ord.id, 'ready_for_delivery')}
                        className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <Package className="w-3.5 h-3.5" /> Prêt pour livreur
                      </button>
                    )}
                    {ord.status === 'accepted' && ord.deliveryMode === 'pickup' && (
                      <button
                        type="button"
                        onClick={() => handleOrderStatus(ord.id, 'delivered')}
                        className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold"
                      >
                        Marquer retirée en boutique
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {myReturns.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-stone-200 dark:border-stone-800">
              <h3 className="text-sm font-bold">Demandes de retours & remboursements</h3>
              {myReturns.map((ret) => (
                <div
                  key={ret.id}
                  className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold font-mono">{ret.invoiceNumber} · {ret.status}</p>
                    <p className="text-stone-500">{ret.reason}</p>
                  </div>
                  {ret.status === 'requested' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleReturnDecision(ret.id, 'refunded')}
                        className="px-3 py-1.5 rounded bg-[#0F766E] text-white font-semibold"
                      >
                        Rembourser
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReturnDecision(ret.id, 'rejected')}
                        className="px-3 py-1.5 rounded border border-stone-300 text-stone-600"
                      >
                        Refuser
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'promos' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <form
            onSubmit={handleCreatePromo}
            className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4"
          >
            <h3 className="text-sm font-bold">Créer un code de réduction</h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                placeholder="Ex. TABASKI20"
                className="px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs uppercase font-mono"
              />
              <input
                required
                type="number"
                min={1}
                max={90}
                value={promoPct}
                onChange={(e) => setPromoPct(e.target.value)}
                placeholder="% Réduction"
                className="px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs tabular-nums"
              />
            </div>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold">
              Activer le code promo
            </button>
            <div className="pt-2 space-y-1.5 text-xs">
              {promos
                .filter((pr) => pr.ownerId === currentUser.uid)
                .map((pr) => (
                  <div key={pr.id} className="flex justify-between py-1 border-b border-stone-100 dark:border-stone-800">
                    <span className="font-mono font-bold">{pr.code}</span>
                    <span className="tabular-nums">-{pr.discountPercent}%</span>
                  </div>
                ))}
            </div>
          </form>

          <div className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#C2410C]" />
              <span>Publicité boutique</span>
            </h3>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              Mettez votre boutique en avant dans la vitrine « Boutiques vérifiées & sponsorisées » pour augmenter votre visibilité locale.
            </p>
            {activeShop && (
              <button
                type="button"
                onClick={handleToggleSponsored}
                className={`px-4 py-2 rounded-lg text-xs font-semibold ${
                  activeShop.isSponsored
                    ? 'bg-amber-600 text-white'
                    : 'bg-stone-900 dark:bg-white text-white dark:text-stone-900'
                }`}
              >
                {activeShop.isSponsored ? 'Campagne publicitaire active (Désactiver)' : 'Sponsoriser ma boutique'}
              </button>
            )}
          </div>
        </div>
      )}

      {activeTab === 'shop' && (
        <form
          onSubmit={handleSaveShop}
          className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl p-6 max-w-3xl space-y-4"
        >
          <h3 className="text-base font-bold">{activeShop ? 'Modifier ma boutique' : 'Créer ma boutique'}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Nom de la boutique *</label>
              <input
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Type de commerce *</label>
              <select
                value={shopCategory}
                onChange={(e) => setShopCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.labelFr}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <textarea
            rows={2}
            value={shopDesc}
            onChange={(e) => setShopDesc(e.target.value)}
            placeholder="Présentation de votre boutique..."
            className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              value={shopCity}
              onChange={(e) => setShopCity(e.target.value)}
              placeholder="Ville"
              className="px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
            />
            <input
              value={shopAddress}
              onChange={(e) => setShopAddress(e.target.value)}
              placeholder="Adresse exacte"
              className="px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
            />
            <select
              value={salesMode}
              onChange={(e) => setSalesMode(e.target.value as 'retail' | 'wholesale' | 'both')}
              className="px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
            >
              <option value="both">Gros & Détail</option>
              <option value="retail">Détail</option>
              <option value="wholesale">Grossiste</option>
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              value={shopLogo}
              onChange={(e) => setShopLogo(e.target.value)}
              placeholder="URL Logo"
              className="px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
            />
            <input
              value={shopBanner}
              onChange={(e) => setShopBanner(e.target.value)}
              placeholder="URL Photo de couverture"
              className="px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
            />
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold">
            Enregistrer la boutique
          </button>
        </form>
      )}
    </div>
  );
};
