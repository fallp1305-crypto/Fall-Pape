import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Flag,
  Heart,
  MapPin,
  MessageSquare,
  Play,
  Search,
  ShoppingBag,
  Star,
  Store,
  X,
} from 'lucide-react';
import {
  type BusinessCategory,
  type Currency,
  type Language,
  type Product,
  type Review,
  type Shop,
  type UserProfile,
} from '../types';
import { computeDistanceKm, formatMoney, TRANSLATIONS } from '../i18n';
import { apiFetch, safeJson } from '../utils/api';
import { MediaFallback } from './MediaFallback';

interface MarketplaceViewProps {
  language: Language;
  currency: Currency;
  categories: BusinessCategory[];
  shops: Shop[];
  products: Product[];
  reviews: Review[];
  favorites: string[];
  compareIds: string[];
  currentUser: UserProfile | null;
  authToken: string;
  onToggleFavorite: (productId: string) => void;
  onToggleCompare: (productId: string) => void;
  onAddToCart: (product: Product, qty: number, isWholesale: boolean) => void;
  onContactMerchant: (shop: Shop, product?: Product) => void;
  onOpenMerchantOnboarding: () => void;
  onReviewAdded: (review: Review) => void;
}

export const MarketplaceView: React.FC<MarketplaceViewProps> = ({
  language,
  currency,
  categories,
  shops,
  products,
  reviews,
  favorites,
  compareIds,
  currentUser,
  authToken,
  onToggleFavorite,
  onToggleCompare,
  onAddToCart,
  onContactMerchant,
  onOpenMerchantOnboarding,
  onReviewAdded,
}) => {
  const t = TRANSLATIONS[language];
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [salesFilter, setSalesFilter] = useState<'all' | 'retail' | 'wholesale' | 'deals' | 'favorites'>('all');
  const [nearMeOnly, setNearMeOnly] = useState(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>({
    lat: currentUser?.lat || 14.7167,
    lng: currentUser?.lng || -17.4677,
  });
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [compareModalOpen, setCompareModalOpen] = useState(false);

  // Review form state
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewStatus, setReviewStatus] = useState('');

  // Report modal state
  const [reportTarget, setReportTarget] = useState<{ id: string; name: string; type: 'shop' | 'product' } | null>(null);
  const [reportReason, setReportReason] = useState('');

  const shopMap = useMemo(() => {
    const map = new Map<string, Shop>();
    shops.forEach((s) => map.set(s.id, s));
    return map;
  }, [shops]);

  const handleEnableNearMe = () => {
    if (!nearMeOnly && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setNearMeOnly(true);
        },
        () => setNearMeOnly((prev) => !prev)
      );
    } else {
      setNearMeOnly((prev) => !prev);
    }
  };

  const filteredProducts = useMemo(() => {
    return products
      .filter((p) => {
        const shop = shopMap.get(p.shopId);
        if (selectedShopId && p.shopId !== selectedShopId) return false;
        if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
        if (salesFilter === 'deals' && !p.isDealOfDay && !p.promoPrice) return false;
        if (salesFilter === 'wholesale' && !p.wholesalePrice) return false;
        if (salesFilter === 'favorites' && !favorites.includes(p.id)) return false;
        if (nearMeOnly && shop) {
          const dist = computeDistanceKm(userCoords.lat, userCoords.lng, shop.lat, shop.lng);
          if (dist > 25) return false;
        }
        if (search.trim()) {
          const q = search.toLowerCase();
          const shopName = shop?.name.toLowerCase() || '';
          return (
            p.name.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q) ||
            shopName.includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (nearMeOnly) {
          const sa = shopMap.get(a.shopId);
          const sb = shopMap.get(b.shopId);
          const da = sa ? computeDistanceKm(userCoords.lat, userCoords.lng, sa.lat, sa.lng) : 999;
          const db = sb ? computeDistanceKm(userCoords.lat, userCoords.lng, sb.lat, sb.lng) : 999;
          return da - db;
        }
        return b.salesCount - a.salesCount;
      });
  }, [products, shopMap, selectedShopId, selectedCategory, salesFilter, nearMeOnly, userCoords, search, favorites]);

  const compareProducts = useMemo(
    () => products.filter((p) => compareIds.includes(p.id)),
    [products, compareIds]
  );

  const catLabel = (catId: string) => {
    const found = categories.find((c) => c.id === catId);
    if (!found) return catId;
    return language === 'en' ? found.labelEn : language === 'wo' ? found.labelWo : found.labelFr;
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct || !authToken) {
      setReviewStatus('Connectez-vous pour publier un avis.');
      return;
    }
    try {
      const resp = await apiFetch('/api/reviews', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          productId: selectedProduct.id,
          rating: reviewRating,
          comment: reviewComment,
        }),
      });
      const data = await safeJson<{ error?: string; review: Review }>(resp);
      if (!resp.ok) throw new Error(data.error || 'Erreur');
      onReviewAdded(data.review);
      setReviewComment('');
      setReviewStatus('Merci, votre avis a été publié.');
    } catch (err) {
      setReviewStatus(err instanceof Error ? err.message : 'Erreur lors de l’envoi.');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || !authToken) return;
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          targetId: reportTarget.id,
          targetName: reportTarget.name,
          targetType: reportTarget.type,
          reason: reportReason,
        }),
      });
    } catch {
      // Ignore network error
    }
    setReportTarget(null);
    setReportReason('');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-12">
      {/* 1. Storefront Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-2xl p-6 sm:p-10">
          <div className="space-y-4">
            <p className="text-xs font-semibold tracking-wide text-[#0F766E] dark:text-teal-400">
              {t.heroKicker} · Dakar · Afrique de l’Ouest · International
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-stone-900 dark:text-stone-100 leading-[1.15] [text-wrap:balance]">
              {t.heroTitle}
            </h1>
            <p className="text-sm sm:text-base text-stone-600 dark:text-stone-400 leading-relaxed max-w-xl">
              {t.heroSubtitle}
            </p>
          </div>

          <div className="pt-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              <a
                href="#catalogue-section"
                className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D655E] transition-colors inline-flex items-center justify-center whitespace-nowrap shrink-0"
              >
                {t.ctaExplore}
              </a>
              <button
                type="button"
                onClick={onOpenMerchantOnboarding}
                className="min-h-[44px] px-5 py-2.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 text-sm font-semibold hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors inline-flex items-center justify-center whitespace-nowrap shrink-0"
              >
                {t.ctaOpenShop}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
              <span>Wave · Orange Money · Free Money · Carte · À la livraison</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-stone-200 dark:border-stone-800 min-h-[260px] lg:min-h-[380px] relative">
          <img
            src="./src/assets/images/hero_marketplace_showcase_1797006195270.jpg"
            alt="COM.COMMERCE Marketplace"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover lg:absolute lg:inset-0"
          />
          <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/80 via-black/40 to-transparent text-white">
            <p className="text-xs font-medium text-stone-200">
              Offre du jour · Code promo actif : <span className="font-mono font-semibold">TERANGA15</span> (-15%)
            </p>
          </div>
        </div>
      </section>

      {/* 2. Search, Geolocation & Category Filter Bar */}
      <section id="catalogue-section" className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-2xl">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#141921] text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleEnableNearMe}
              className={`px-3.5 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                nearMeOnly
                  ? 'border-[#0F766E] bg-[#0F766E] text-white'
                  : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-[#141921] text-stone-700 dark:text-stone-300'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>{t.nearMe}</span>
            </button>

            <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-stone-800/80 rounded-lg">
              {[
                { id: 'all', label: 'Tout' },
                { id: 'deals', label: t.dealOfDay },
                { id: 'wholesale', label: t.wholesaleLabel },
                { id: 'favorites', label: `Favoris (${favorites.length})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSalesFilter(tab.id as typeof salesFilter)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    salesFilter === tab.id
                      ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-sm'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={() => setCompareModalOpen(true)}
                className="px-3.5 py-2 rounded-lg bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Comparer ({compareIds.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* 14 Business Categories Horizontal Selector */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSelectedShopId(null);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === 'all' && !selectedShopId
                ? 'bg-[#0F766E] text-white'
                : 'bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800'
            }`}
          >
            {t.allCategories}
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCategory(cat.id);
                setSelectedShopId(null);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat.id
                  ? 'bg-[#0F766E] text-white'
                  : 'bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800'
              }`}
            >
              {language === 'en' ? cat.labelEn : language === 'wo' ? cat.labelWo : cat.labelFr}
            </button>
          ))}
        </div>

        {selectedShopId && (
          <div className="flex items-center justify-between py-2 px-4 rounded-lg bg-stone-100 dark:bg-stone-800 text-xs">
            <span>
              Boutique sélectionnée : <strong>{shopMap.get(selectedShopId)?.name}</strong>
            </span>
            <button
              type="button"
              onClick={() => setSelectedShopId(null)}
              className="text-[#0F766E] dark:text-teal-400 font-semibold hover:underline"
            >
              Afficher toutes les boutiques
            </button>
          </div>
        )}

        {/* 3. Featured Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-2xl p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Aucun produit trouvé pour ces critères
            </p>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Modifiez votre recherche ou réinitialisez les filtres de catégorie et proximité.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((product) => {
              const shop = shopMap.get(product.shopId);
              const dist = shop ? computeDistanceKm(userCoords.lat, userCoords.lng, shop.lat, shop.lng) : null;
              const effectivePrice =
                product.promoPrice && product.promoPrice < product.price ? product.promoPrice : product.price;
              const isFav = favorites.includes(product.id);
              const isCompared = compareIds.includes(product.id);

              return (
                <article
                  key={product.id}
                  className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <div
                    onClick={() => setSelectedProduct(product)}
                    className="aspect-[4/3] bg-stone-100 dark:bg-stone-900 relative cursor-pointer overflow-hidden"
                  >
                    <MediaFallback src={product.imageUrl} alt={product.name} label={product.name} />
                    {product.videoUrl && (
                      <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-1 rounded bg-black/70 text-white text-[11px] font-medium">
                        <Play className="w-3 h-3" /> Vidéo
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label="Favori"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(product.id);
                      }}
                      className={`absolute top-2.5 right-2.5 w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                        isFav
                          ? 'bg-red-600 text-white'
                          : 'bg-white/90 dark:bg-stone-900/90 text-stone-700 dark:text-stone-200'
                      }`}
                    >
                      <Heart className="w-4 h-4" fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 truncate">
                        <span>{catLabel(product.category)}</span>
                        {shop && (
                          <>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => setSelectedShopId(shop.id)}
                              className="hover:text-[#0F766E] dark:hover:text-teal-400 truncate"
                            >
                              {shop.name}
                            </button>
                          </>
                        )}
                        {dist !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{dist} km</span>
                          </>
                        )}
                      </div>

                      <h3
                        onClick={() => setSelectedProduct(product)}
                        className="text-base font-semibold text-stone-900 dark:text-stone-100 cursor-pointer hover:text-[#0F766E] dark:hover:text-teal-400 line-clamp-1"
                      >
                        {product.name}
                      </h3>

                      <div className="flex items-baseline gap-2.5">
                        <span className="text-base font-bold font-mono tabular-nums text-stone-900 dark:text-stone-100">
                          {formatMoney(effectivePrice, currency)}
                        </span>
                        {product.promoPrice && product.promoPrice < product.price && (
                          <span className="text-xs font-mono tabular-nums line-through text-stone-400">
                            {formatMoney(product.price, currency)}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Star className="w-3.5 h-3.5 text-amber-500" fill="currentColor" />
                          {product.rating.toFixed(1)} ({product.reviewCount})
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">Stock : {product.stock}</span>
                        {product.wholesalePrice && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#0F766E] dark:text-teal-400 font-medium tabular-nums">
                              Gros {formatMoney(product.wholesalePrice, currency)} (≥{product.wholesaleMinQty})
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={product.stock <= 0}
                        onClick={() => onAddToCart(product, 1, false)}
                        className="flex-1 min-h-[44px] py-2.5 px-3 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D655E] transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>{t.addToCart}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleCompare(product.id)}
                        title={t.compare}
                        className={`min-h-[44px] min-w-[44px] p-2 rounded-lg border text-xs inline-flex items-center justify-center transition-colors ${
                          isCompared
                            ? 'border-[#0F766E] bg-teal-50 dark:bg-teal-950/40 text-[#0F766E]'
                            : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                        }`}
                      >
                        <ArrowLeftRight className="w-4 h-4" />
                      </button>

                      {shop && (
                        <button
                          type="button"
                          onClick={() => onContactMerchant(shop, product)}
                          title={product.negotiable ? t.negotiate : 'Contacter'}
                          className="min-h-[44px] min-w-[44px] p-2 rounded-lg border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800 inline-flex items-center justify-center transition-colors"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Verified & Sponsored Shops */}
      <section className="space-y-5 pt-4 border-t border-stone-200 dark:border-stone-800">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">{t.verifiedShops}</h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Boutiques certifiées, grossistes et vendeurs sponsorisés près de chez vous
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {shops.map((shop) => {
            const dist = computeDistanceKm(userCoords.lat, userCoords.lng, shop.lat, shop.lng);
            return (
              <div
                key={shop.id}
                className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[16/9] bg-stone-100 dark:bg-stone-900">
                    <MediaFallback src={shop.bannerUrl || shop.logoUrl} alt={shop.name} label={shop.name} />
                  </div>
                  <div className="p-4 space-y-2">
                    <div className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1.5 truncate">
                      <span>{shop.isVerified ? 'Vérifiée' : 'Boutique'}</span>
                      {shop.isSponsored && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#C2410C] dark:text-amber-400 font-medium">Sponsorisée</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{dist} km</span>
                    </div>
                    <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 truncate">{shop.name}</h3>
                    <p className="text-xs text-stone-600 dark:text-stone-400 line-clamp-2">{shop.description}</p>
                    <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                      {shop.city} · {catLabel(shop.category)}
                    </p>
                  </div>
                </div>
                <div className="px-4 pb-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedShopId(shop.id);
                      document.getElementById('catalogue-section')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="flex-1 py-2 px-3 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-semibold text-stone-800 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>Voir produits</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onContactMerchant(shop)}
                    className="py-2 px-3 rounded-lg bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold whitespace-nowrap"
                  >
                    Discuter
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Product Detail Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-t-3xl sm:rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {catLabel(selectedProduct.category)} · {shopMap.get(selectedProduct.shopId)?.name}
                </p>
                <h2 className="text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100 mt-0.5">
                  {selectedProduct.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="p-2 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <div className="aspect-[4/3] rounded-xl overflow-hidden bg-stone-100 dark:bg-stone-900">
                  <MediaFallback src={selectedProduct.imageUrl} alt={selectedProduct.name} />
                </div>
                {selectedProduct.videoUrl && (
                  <video controls className="w-full rounded-xl border border-stone-200 dark:border-stone-800 max-h-48">
                    <source src={selectedProduct.videoUrl} />
                  </video>
                )}
              </div>

              <div className="space-y-4">
                <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                  {selectedProduct.description}
                </p>
                <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-900/70 space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-stone-500">Prix unitaire (Détail)</span>
                    <span className="text-lg font-bold font-mono tabular-nums text-stone-900 dark:text-stone-100">
                      {formatMoney(selectedProduct.promoPrice || selectedProduct.price, currency)}
                    </span>
                  </div>
                  {selectedProduct.wholesalePrice && (
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-stone-500">
                        Prix grossiste (min. {selectedProduct.wholesaleMinQty || 5} unités)
                      </span>
                      <span className="text-sm font-bold font-mono tabular-nums text-[#0F766E] dark:text-teal-400">
                        {formatMoney(selectedProduct.wholesalePrice, currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between text-xs text-stone-500">
                    <span>Disponibilité en stock</span>
                    <span className="tabular-nums font-medium">{selectedProduct.stock} unités</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onAddToCart(selectedProduct, 1, false);
                      setSelectedProduct(null);
                    }}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D655E] whitespace-nowrap"
                  >
                    Acheter au détail
                  </button>
                  {selectedProduct.wholesalePrice && (
                    <button
                      type="button"
                      onClick={() => {
                        onAddToCart(selectedProduct, selectedProduct.wholesaleMinQty || 5, true);
                        setSelectedProduct(null);
                      }}
                      className="flex-1 py-2.5 px-4 rounded-lg border border-[#0F766E] text-[#0F766E] dark:text-teal-400 text-sm font-semibold whitespace-nowrap"
                    >
                      Acheter en gros (×{selectedProduct.wholesaleMinQty || 5})
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2">
                  {shopMap.get(selectedProduct.shopId) && (
                    <button
                      type="button"
                      onClick={() => {
                        const s = shopMap.get(selectedProduct.shopId);
                        if (s) onContactMerchant(s, selectedProduct);
                        setSelectedProduct(null);
                      }}
                      className="text-xs font-semibold text-[#0F766E] dark:text-teal-400 hover:underline inline-flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>
                        {selectedProduct.negotiable
                          ? 'Négocier le prix avec le commerçant'
                          : 'Contacter le commerçant'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setReportTarget({
                        id: selectedProduct.id,
                        name: selectedProduct.name,
                        type: 'product',
                      })
                    }
                    className="text-xs text-stone-400 hover:text-red-500 inline-flex items-center gap-1"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Signaler</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Reviews Section */}
            <div className="pt-5 border-t border-stone-200 dark:border-stone-800 space-y-4">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                Avis et notes clients ({reviews.filter((r) => r.productId === selectedProduct.id).length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2.5 max-h-48 overflow-y-auto pr-2">
                  {reviews.filter((r) => r.productId === selectedProduct.id).length === 0 ? (
                    <p className="text-xs text-stone-500">Aucun avis pour le moment.</p>
                  ) : (
                    reviews
                      .filter((r) => r.productId === selectedProduct.id)
                      .map((rev) => (
                        <div key={rev.id} className="p-3 rounded-lg bg-stone-50 dark:bg-stone-900/60 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-stone-800 dark:text-stone-200">{rev.authorName}</span>
                            <span className="text-amber-500 font-mono tabular-nums">{rev.rating}/5 ★</span>
                          </div>
                          <p className="text-stone-600 dark:text-stone-400">{rev.comment}</p>
                        </div>
                      ))
                  )}
                </div>

                <form onSubmit={handleSubmitReview} className="space-y-3">
                  <div className="flex items-center gap-3">
                    <label className="text-xs font-medium text-stone-600 dark:text-stone-400">Note :</label>
                    <select
                      value={reviewRating}
                      onChange={(e) => setReviewRating(Number(e.target.value))}
                      className="px-2.5 py-1 rounded border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
                    >
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>
                          {n} étoiles
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Partagez votre avis sur la qualité et la livraison..."
                    className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
                  />
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold"
                  >
                    Publier l’avis
                  </button>
                  {reviewStatus && <p className="text-xs text-[#0F766E] dark:text-teal-400">{reviewStatus}</p>}
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Product Comparison Modal */}
      {compareModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-2xl max-w-4xl w-full p-6 space-y-5 overflow-x-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                Comparateur de produits ({compareProducts.length})
              </h3>
              <button
                type="button"
                onClick={() => setCompareModalOpen(false)}
                className="p-2 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-800">
                  <th className="py-2.5 pr-4 text-stone-500 font-medium">Critère</th>
                  {compareProducts.map((p) => (
                    <th key={p.id} className="py-2.5 px-3 font-bold text-stone-900 dark:text-stone-100">
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                <tr>
                  <td className="py-2.5 pr-4 text-stone-500">Boutique</td>
                  {compareProducts.map((p) => (
                    <td key={p.id} className="py-2.5 px-3">{shopMap.get(p.shopId)?.name}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-stone-500">Prix détail</td>
                  {compareProducts.map((p) => (
                    <td key={p.id} className="py-2.5 px-3 font-mono font-bold tabular-nums">
                      {formatMoney(p.promoPrice || p.price, currency)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-stone-500">Prix gros</td>
                  {compareProducts.map((p) => (
                    <td key={p.id} className="py-2.5 px-3 font-mono tabular-nums">
                      {p.wholesalePrice ? formatMoney(p.wholesalePrice, currency) : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-stone-500">Note</td>
                  {compareProducts.map((p) => (
                    <td key={p.id} className="py-2.5 px-3 tabular-nums">{p.rating.toFixed(1)} / 5</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-stone-500">Négociation</td>
                  {compareProducts.map((p) => (
                    <td key={p.id} className="py-2.5 px-3">{p.negotiable ? 'Autorisée' : 'Prix fixe'}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-stone-500">Action</td>
                  {compareProducts.map((p) => (
                    <td key={p.id} className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => onAddToCart(p, 1, false)}
                        className="px-3 py-1.5 rounded bg-[#0F766E] text-white font-semibold"
                      >
                        Ajouter
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReport}
            className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl max-w-md w-full p-5 space-y-4"
          >
            <h4 className="text-base font-bold">Signaler : {reportTarget.name}</h4>
            <textarea
              required
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Décrivez le problème (produit non conforme, fraude, prix abusif)..."
              className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs"
              >
                Annuler
              </button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold">
                Envoyer signalement
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
