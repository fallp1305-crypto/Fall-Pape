import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Copy,
  Flag,
  Heart,
  MapPin,
  MessageSquare,
  Minus,
  Play,
  Plus,
  RotateCcw,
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
import { syncReportToFirestore, syncReviewToFirestore } from '../firebase';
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
  externalSearch?: string;
  onExternalSearchChange?: (val: string) => void;
  externalSalesFilter?: 'all' | 'wholesale' | 'deals' | 'favorites';
  onExternalSalesFilterChange?: (val: 'all' | 'wholesale' | 'deals' | 'favorites') => void;
  externalShopId?: string | null;
  onExternalShopIdChange?: (val: string | null) => void;
  onToggleFavorite: (productId: string) => void;
  onToggleCompare: (productId: string) => void;
  onAddToCart: (product: Product, qty: number, isWholesale: boolean) => void;
  onContactMerchant: (shop: Shop, product?: Product) => void;
  onOpenMerchantOnboarding?: () => void;
  onReviewAdded: (review: Review) => void;
  onNotify?: (message: string) => void;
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
  externalSearch,
  onExternalSearchChange,
  externalSalesFilter,
  onExternalSalesFilterChange,
  externalShopId,
  onExternalShopIdChange,
  onToggleFavorite,
  onToggleCompare,
  onAddToCart,
  onContactMerchant,
  onReviewAdded,
  onNotify,
}) => {
  const t = TRANSLATIONS[language];
  const [internalSearch, setInternalSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [internalSalesFilter, setInternalSalesFilter] = useState<'all' | 'wholesale' | 'deals' | 'favorites'>('all');
  const [sortBy, setSortBy] = useState<'popular' | 'price_asc' | 'price_desc' | 'rating' | 'distance'>('popular');
  const [nearMeOnly, setNearMeOnly] = useState(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>({
    lat: currentUser?.lat || 14.7167,
    lng: currentUser?.lng || -17.4677,
  });
  const [internalShopId, setInternalShopId] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [pdpQty, setPdpQty] = useState(1);
  const [addedFeedbackId, setAddedFeedbackId] = useState<string | null>(null);
  const [compareModalOpen, setCompareModalOpen] = useState(false);

  const search = externalSearch !== undefined ? externalSearch : internalSearch;
  const setSearch = (val: string) => {
    setInternalSearch(val);
    onExternalSearchChange?.(val);
  };

  const salesFilter = externalSalesFilter !== undefined ? externalSalesFilter : internalSalesFilter;
  const setSalesFilter = (val: 'all' | 'wholesale' | 'deals' | 'favorites') => {
    setInternalSalesFilter(val);
    onExternalSalesFilterChange?.(val);
  };

  const selectedShopId = externalShopId !== undefined ? externalShopId : internalShopId;
  const setSelectedShopId = (val: string | null) => {
    setInternalShopId(val);
    onExternalShopIdChange?.(val);
  };

  // Review form state
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewStatus, setReviewStatus] = useState('');

  // Report modal state
  const [reportTarget, setReportTarget] = useState<{ id: string; name: string; type: 'shop' | 'product' } | null>(null);
  const [reportReason, setReportReason] = useState('');

  useEffect(() => {
    setPdpQty(1);
    setReviewStatus('');
  }, [selectedProduct?.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedProduct(null);
        setCompareModalOpen(false);
        setReportTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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
          setSortBy('distance');
        },
        () => {
          setNearMeOnly((prev) => !prev);
          setSortBy('distance');
        }
      );
    } else {
      setNearMeOnly((prev) => !prev);
    }
  };

  const handleResetFilters = () => {
    setSearch('');
    setSelectedCategory('all');
    setSelectedShopId(null);
    setSalesFilter('all');
    setNearMeOnly(false);
    setSortBy('popular');
  };

  const handleQuickAdd = (product: Product, qty: number, isWholesale: boolean) => {
    onAddToCart(product, qty, isWholesale);
    setAddedFeedbackId(product.id);
    window.setTimeout(() => {
      setAddedFeedbackId((prev) => (prev === product.id ? null : prev));
    }, 1100);
  };

  const handleCopyPromo = async () => {
    try {
      await navigator.clipboard.writeText('TERANGA15');
      onNotify?.('Code promo TERANGA15 (-15%) copié !');
    } catch {
      onNotify?.('Utilisez le code TERANGA15 dans votre panier (-15%).');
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
        if (sortBy === 'distance' || nearMeOnly) {
          const sa = shopMap.get(a.shopId);
          const sb = shopMap.get(b.shopId);
          const da = sa ? computeDistanceKm(userCoords.lat, userCoords.lng, sa.lat, sa.lng) : 999;
          const db = sb ? computeDistanceKm(userCoords.lat, userCoords.lng, sb.lat, sb.lng) : 999;
          if (da !== db) return da - db;
        }
        const pa = a.promoPrice && a.promoPrice < a.price ? a.promoPrice : a.price;
        const pb = b.promoPrice && b.promoPrice < b.price ? b.promoPrice : b.price;
        if (sortBy === 'price_asc') return pa - pb;
        if (sortBy === 'price_desc') return pb - pa;
        if (sortBy === 'rating') return b.rating - a.rating;
        return b.salesCount - a.salesCount;
      });
  }, [products, shopMap, selectedShopId, selectedCategory, salesFilter, sortBy, nearMeOnly, userCoords, search, favorites]);

  const compareProducts = useMemo(
    () => products.filter((p) => compareIds.includes(p.id)),
    [products, compareIds]
  );

  const relatedProducts = useMemo(() => {
    if (!selectedProduct) return [];
    return products
      .filter((p) => p.id !== selectedProduct.id)
      .sort((a, b) => {
        const aSame = a.category === selectedProduct.category || a.shopId === selectedProduct.shopId ? 1 : 0;
        const bSame = b.category === selectedProduct.category || b.shopId === selectedProduct.shopId ? 1 : 0;
        return bSame - aSame || b.salesCount - a.salesCount;
      })
      .slice(0, 8);
  }, [products, selectedProduct]);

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
      await syncReviewToFirestore(data.review);
      onReviewAdded(data.review);
      setReviewComment('');
      setReviewStatus('Merci, votre avis a été publié.');
    } catch (err) {
      setReviewStatus(err instanceof Error ? err.message : 'Erreur lors de l’envoi.');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || !authToken) {
      onNotify?.('Connectez-vous pour envoyer un signalement.');
      return;
    }
    try {
      const resp = await apiFetch('/api/reports', {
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
      if (resp.ok) {
        const data = await safeJson<{ report?: import('../types').ReportItem }>(resp).catch(
          () => ({} as { report?: import('../types').ReportItem })
        );
        if (data.report) await syncReportToFirestore(data.report);
      }
      onNotify?.('Signalement transmis à la modération.');
    } catch {
      // Ignore network error
    }
    setReportTarget(null);
    setReportReason('');
  };

  const hasActiveFilters =
    Boolean(search.trim()) ||
    selectedCategory !== 'all' ||
    Boolean(selectedShopId) ||
    salesFilter !== 'all' ||
    nearMeOnly;

  const pdpShop = selectedProduct ? shopMap.get(selectedProduct.shopId) : undefined;
  const pdpIsWholesale = Boolean(
    selectedProduct?.wholesalePrice &&
      selectedProduct?.wholesaleMinQty &&
      pdpQty >= selectedProduct.wholesaleMinQty
  );
  const pdpUnitPrice = selectedProduct
    ? pdpIsWholesale && selectedProduct.wholesalePrice
      ? selectedProduct.wholesalePrice
      : selectedProduct.promoPrice && selectedProduct.promoPrice < selectedProduct.price
      ? selectedProduct.promoPrice
      : selectedProduct.price
    : 0;

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 pb-10 space-y-6">
      {/* Sticky YouTube Category & Filter Chips Bar */}
      <div
        id="catalogue-section"
        className="sticky top-14 z-30 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3 bg-white/95 dark:bg-[#0F0F0F]/95 backdrop-blur-md border-b border-neutral-200/70 dark:border-neutral-800/70 space-y-2.5"
      >
        {/* Mobile-only Search Bar */}
        <div className="relative sm:hidden">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full min-h-[42px] pl-10 pr-4 py-2 rounded-full border border-neutral-300 dark:border-neutral-700 bg-[#F8F8F8] dark:bg-[#121212] text-base text-[#0F0F0F] dark:text-[#F1F1F1] focus:outline-none focus:border-[#065FD4]"
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          {/* Horizontal Category Chips */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 flex-1">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSelectedShopId(null);
                setSalesFilter('all');
              }}
              className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === 'all' && !selectedShopId && salesFilter === 'all'
                  ? 'bg-[#0F0F0F] text-white dark:bg-white dark:text-[#0F0F0F]'
                  : 'bg-[#F2F2F2] text-[#0F0F0F] hover:bg-[#E5E5E5] dark:bg-[#272727] dark:text-[#F1F1F1] dark:hover:bg-[#3F3F3F]'
              }`}
            >
              Tous
            </button>

            <button
              type="button"
              onClick={() => setSalesFilter(salesFilter === 'deals' ? 'all' : 'deals')}
              className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                salesFilter === 'deals'
                  ? 'bg-[#FF0000] text-white'
                  : 'bg-[#F2F2F2] text-[#0F0F0F] hover:bg-[#E5E5E5] dark:bg-[#272727] dark:text-[#F1F1F1] dark:hover:bg-[#3F3F3F]'
              }`}
            >
              {t.dealOfDay}
            </button>

            <button
              type="button"
              onClick={() => setSalesFilter(salesFilter === 'wholesale' ? 'all' : 'wholesale')}
              className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                salesFilter === 'wholesale'
                  ? 'bg-[#0F0F0F] text-white dark:bg-white dark:text-[#0F0F0F]'
                  : 'bg-[#F2F2F2] text-[#0F0F0F] hover:bg-[#E5E5E5] dark:bg-[#272727] dark:text-[#F1F1F1] dark:hover:bg-[#3F3F3F]'
              }`}
            >
              {t.wholesaleLabel}
            </button>

            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(selectedCategory === cat.id ? 'all' : cat.id);
                  setSelectedShopId(null);
                }}
                className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat.id
                    ? 'bg-[#0F0F0F] text-white dark:bg-white dark:text-[#0F0F0F]'
                    : 'bg-[#F2F2F2] text-[#0F0F0F] hover:bg-[#E5E5E5] dark:bg-[#272727] dark:text-[#F1F1F1] dark:hover:bg-[#3F3F3F]'
                }`}
              >
                {language === 'en' ? cat.labelEn : language === 'wo' ? cat.labelWo : cat.labelFr}
              </button>
            ))}
          </div>

          {/* Right compact controls */}
          <div className="hidden md:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleEnableNearMe}
              className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                nearMeOnly
                  ? 'bg-[#0F0F0F] text-white dark:bg-white dark:text-[#0F0F0F]'
                  : 'bg-[#F2F2F2] text-[#0F0F0F] hover:bg-[#E5E5E5] dark:bg-[#272727] dark:text-[#F1F1F1] dark:hover:bg-[#3F3F3F]'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>{t.nearMe}</span>
            </button>

            <select
              aria-label="Trier les produits"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="h-8 px-2.5 rounded-lg bg-[#F2F2F2] dark:bg-[#272727] text-xs font-medium text-[#0F0F0F] dark:text-[#F1F1F1] border-0"
            >
              <option value="popular">Populaires</option>
              <option value="price_asc">Prix croissant</option>
              <option value="price_desc">Prix décroissant</option>
              <option value="rating">Mieux notés</option>
              <option value="distance">Plus proches</option>
            </select>

            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={() => setCompareModalOpen(true)}
                className="h-8 px-3 rounded-lg bg-[#065FD4] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Comparer ({compareIds.length})</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Slim Promo Strip */}
      <section>
        <div className="rounded-xl bg-[#F2F2F2] dark:bg-[#1F1F1F] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-medium text-[#0F0F0F] dark:text-[#F1F1F1]">
            <span className="font-bold text-[#CC0000] dark:text-[#FF4E45] mr-1.5">Promo</span>
            Code actif <span className="font-mono font-bold">TERANGA15</span> (-15% sur votre commande)
          </p>
          <button
            type="button"
            onClick={handleCopyPromo}
            className="px-3 py-1 rounded-full bg-[#0F0F0F] dark:bg-white text-white dark:text-[#0F0F0F] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            <Copy className="w-3 h-3" />
            <span>Copier</span>
          </button>
        </div>
      </section>

      {selectedShopId && (
        <div className="flex items-center justify-between py-2.5 px-4 rounded-xl bg-[#F2F2F2] dark:bg-[#272727] text-xs">
          <span>
            Chaîne / Boutique : <strong>{shopMap.get(selectedShopId)?.name}</strong>
          </span>
          <button
            type="button"
            onClick={() => setSelectedShopId(null)}
            className="text-[#065FD4] dark:text-[#3EA6FF] font-semibold hover:underline"
          >
            Tout afficher
          </button>
        </div>
      )}

      {/* YouTube 16:9 Video-Card Product Feed */}
      <section>
        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl bg-[#F9F9F9] dark:bg-[#181818] border border-neutral-200 dark:border-neutral-800 p-12 text-center space-y-3">
            <p className="text-base font-semibold text-[#0F0F0F] dark:text-[#F1F1F1]">
              Aucun produit trouvé pour ces critères
            </p>
            <p className="text-xs text-[#606060] dark:text-[#AAAAAA]">
              Modifiez votre recherche ou réinitialisez les filtres actifs.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="min-h-[40px] px-4 py-2 rounded-full bg-[#0F0F0F] dark:bg-white text-white dark:text-[#0F0F0F] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Réinitialiser les filtres</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-8">
            {filteredProducts.map((product) => {
              const shop = shopMap.get(product.shopId);
              const dist = shop ? computeDistanceKm(userCoords.lat, userCoords.lng, shop.lat, shop.lng) : null;
              const hasPromo = Boolean(product.promoPrice && product.promoPrice < product.price);
              const effectivePrice = hasPromo && product.promoPrice ? product.promoPrice : product.price;
              const promoPct =
                hasPromo && product.promoPrice
                  ? Math.round(((product.price - product.promoPrice) / product.price) * 100)
                  : 0;
              const isFav = favorites.includes(product.id);
              const isCompared = compareIds.includes(product.id);
              const justAdded = addedFeedbackId === product.id;

              return (
                <article key={product.id} className="group flex flex-col">
                  {/* 16:9 YouTube Thumbnail */}
                  <div
                    onClick={() => setSelectedProduct(product)}
                    className="aspect-video rounded-xl bg-neutral-100 dark:bg-neutral-900 relative cursor-pointer overflow-hidden"
                  >
                    <MediaFallback
                      src={product.imageUrl}
                      alt={product.name}
                      label={product.name}
                      className="transition-transform duration-300 group-hover:scale-[1.03]"
                    />

                    {/* Bottom-right YouTube Timestamp-style Tag */}
                    <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/80 text-white text-[11px] font-mono tabular-nums font-semibold">
                      {product.videoUrl ? (
                        <>
                          <Play className="w-2.5 h-2.5 fill-current" />
                          <span>Vidéo</span>
                        </>
                      ) : promoPct > 0 ? (
                        <span>-{promoPct}%</span>
                      ) : product.isDealOfDay ? (
                        <span>Offre</span>
                      ) : (
                        <span>{formatMoney(effectivePrice, currency)}</span>
                      )}
                    </span>

                    <button
                      type="button"
                      aria-label={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(product.id);
                      }}
                      className={`absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center transition-all active:scale-90 ${
                        isFav
                          ? 'bg-[#FF0000] text-white opacity-100'
                          : 'bg-black/60 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-black/80'
                      }`}
                    >
                      <Heart className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  {/* YouTube Channel Avatar + Title + Inline Metadata */}
                  <div className="flex gap-3 mt-3">
                    {shop ? (
                      <button
                        type="button"
                        onClick={() => setSelectedShopId(shop.id)}
                        title={shop.name}
                        className="w-9 h-9 rounded-full overflow-hidden bg-neutral-200 dark:bg-neutral-800 shrink-0"
                      >
                        <MediaFallback src={shop.logoUrl} alt={shop.name} label={shop.name} />
                      </button>
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-neutral-200 dark:bg-neutral-800 shrink-0" />
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <h3
                        onClick={() => setSelectedProduct(product)}
                        className="text-[15px] font-semibold leading-snug text-[#0F0F0F] dark:text-[#F1F1F1] cursor-pointer line-clamp-2 group-hover:text-[#CC0000] dark:group-hover:text-[#FF4E45] transition-colors"
                      >
                        {product.name}
                      </h3>

                      <div className="text-[13px] text-[#606060] dark:text-[#AAAAAA] space-y-0.5">
                        {shop && (
                          <button
                            type="button"
                            onClick={() => setSelectedShopId(shop.id)}
                            className="inline-flex items-center gap-1 hover:text-[#0F0F0F] dark:hover:text-white max-w-full"
                          >
                            <span className="truncate">{shop.name}</span>
                            {shop.isVerified && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#606060] dark:text-[#AAAAAA] shrink-0" />
                            )}
                          </button>
                        )}

                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums">
                          <span className="font-bold font-mono text-[#0F0F0F] dark:text-[#F1F1F1]">
                            {formatMoney(effectivePrice, currency)}
                          </span>
                          {hasPromo && (
                            <span className="text-xs font-mono line-through text-neutral-400">
                              {formatMoney(product.price, currency)}
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5">
                            <Star className="w-3 h-3 text-amber-500" fill="currentColor" />
                            {product.rating.toFixed(1)}
                          </span>
                          {dist !== null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{dist} km</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Quick Action Row */}
                      <div className="pt-1.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={product.stock <= 0}
                          onClick={() => handleQuickAdd(product, 1, false)}
                          className={`flex-1 min-h-[36px] py-1.5 px-3 rounded-full text-xs font-semibold transition-all inline-flex items-center justify-center gap-1.5 disabled:opacity-40 whitespace-nowrap active:scale-[0.98] ${
                            justAdded
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#0F0F0F] dark:bg-white text-white dark:text-[#0F0F0F] hover:opacity-90'
                          }`}
                        >
                          {justAdded ? <Check className="w-3.5 h-3.5" /> : <ShoppingBag className="w-3.5 h-3.5" />}
                          <span>{justAdded ? 'Ajouté' : product.stock > 0 ? t.addToCart : 'Rupture'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onToggleCompare(product.id)}
                          title={t.compare}
                          aria-label={t.compare}
                          className={`min-h-[36px] min-w-[36px] p-1.5 rounded-full text-xs inline-flex items-center justify-center transition-colors ${
                            isCompared
                              ? 'bg-[#065FD4] text-white'
                              : 'bg-[#F2F2F2] dark:bg-[#272727] text-[#0F0F0F] dark:text-[#F1F1F1] hover:bg-[#E5E5E5] dark:hover:bg-[#3F3F3F]'
                          }`}
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                        </button>

                        {shop && (
                          <button
                            type="button"
                            onClick={() => onContactMerchant(shop, product)}
                            title={product.negotiable ? t.negotiate : 'Contacter'}
                            aria-label={product.negotiable ? t.negotiate : 'Contacter'}
                            className="min-h-[36px] min-w-[36px] p-1.5 rounded-full bg-[#F2F2F2] dark:bg-[#272727] text-[#0F0F0F] dark:text-[#F1F1F1] hover:bg-[#E5E5E5] dark:hover:bg-[#3F3F3F] inline-flex items-center justify-center transition-colors"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Chaînes & Boutiques vérifiées */}
      <section className="space-y-4 pt-6 border-t border-neutral-200 dark:border-neutral-800">
        <div>
          <h2 className="text-lg font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">{t.verifiedShops}</h2>
          <p className="text-xs text-[#606060] dark:text-[#AAAAAA]">
            Boutiques certifiées, grossistes et chaînes locales
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {shops.map((shop) => {
            const dist = computeDistanceKm(userCoords.lat, userCoords.lng, shop.lat, shop.lng);
            return (
              <div
                key={shop.id}
                className="bg-[#F9F9F9] dark:bg-[#181818] border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden flex flex-col justify-between transition-transform duration-150 hover:-translate-y-0.5"
              >
                <div>
                  <div className="aspect-video bg-neutral-200 dark:bg-neutral-900 relative">
                    <MediaFallback src={shop.bannerUrl || shop.logoUrl} alt={shop.name} label={shop.name} />
                  </div>
                  <div className="p-4 space-y-1.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-full overflow-hidden bg-neutral-200 dark:bg-neutral-800 shrink-0">
                        <MediaFallback src={shop.logoUrl} alt={shop.name} label={shop.name} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[#0F0F0F] dark:text-[#F1F1F1] truncate flex items-center gap-1">
                          <span className="truncate">{shop.name}</span>
                          {shop.isVerified && <CheckCircle2 className="w-3.5 h-3.5 text-[#606060] shrink-0" />}
                        </h3>
                        <p className="text-[11px] text-[#606060] dark:text-[#AAAAAA] truncate tabular-nums">
                          {shop.city} · {dist} km {shop.isSponsored ? '· Sponsorisée' : ''}
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-[#606060] dark:text-[#AAAAAA] line-clamp-2 pt-1">{shop.description}</p>
                  </div>
                </div>

                <div className="px-4 pb-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedShopId(shop.id);
                      document.getElementById('catalogue-section')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="flex-1 min-h-[38px] py-1.5 px-3 rounded-full bg-[#F2F2F2] dark:bg-[#272727] hover:bg-[#E5E5E5] dark:hover:bg-[#3F3F3F] text-xs font-semibold text-[#0F0F0F] dark:text-[#F1F1F1] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>Voir produits</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onContactMerchant(shop)}
                    className="min-h-[38px] py-1.5 px-4 rounded-full bg-[#0F0F0F] dark:bg-white text-white dark:text-[#0F0F0F] text-xs font-semibold whitespace-nowrap"
                  >
                    Discuter
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* YouTube Watch-Page Product Detail Modal */}
      {selectedProduct && (
        <div
          onClick={() => setSelectedProduct(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-ui-enter bg-white dark:bg-[#0F0F0F] border border-neutral-200 dark:border-neutral-800 rounded-t-3xl sm:rounded-2xl max-w-6xl w-full max-h-[94vh] overflow-y-auto p-4 sm:p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs font-medium text-[#606060] dark:text-[#AAAAAA]">
                {catLabel(selectedProduct.category)} · {pdpShop?.name}
              </span>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                aria-label="Fermer la fiche produit"
                className="w-10 h-10 flex items-center justify-center rounded-full text-[#0F0F0F] dark:text-[#F1F1F1] hover:bg-[#F2F2F2] dark:hover:bg-[#272727]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Video/Image Player + Channel Row + Description + Comments */}
              <div className="lg:col-span-8 space-y-4">
                <div className="aspect-video rounded-xl overflow-hidden bg-black">
                  {selectedProduct.videoUrl ? (
                    <video
                      key={selectedProduct.id}
                      controls
                      poster={
                        selectedProduct.imageUrl?.startsWith('/src/assets/')
                          ? `.${selectedProduct.imageUrl}`
                          : selectedProduct.imageUrl
                      }
                      className="w-full h-full object-cover"
                    >
                      <source src={selectedProduct.videoUrl} />
                    </video>
                  ) : (
                    <MediaFallback src={selectedProduct.imageUrl} alt={selectedProduct.name} />
                  )}
                </div>

                <h2 className="text-xl sm:text-2xl font-bold text-[#0F0F0F] dark:text-[#F1F1F1] [text-wrap:balance]">
                  {selectedProduct.name}
                </h2>

                {/* YouTube Channel & Primary Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 py-2">
                  <div className="flex items-center gap-3">
                    {pdpShop && (
                      <div className="w-10 h-10 rounded-full overflow-hidden bg-neutral-200 dark:bg-neutral-800 shrink-0">
                        <MediaFallback src={pdpShop.logoUrl} alt={pdpShop.name} label={pdpShop.name} />
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-bold text-[#0F0F0F] dark:text-[#F1F1F1] inline-flex items-center gap-1">
                        <span>{pdpShop?.name}</span>
                        {pdpShop?.isVerified && <CheckCircle2 className="w-4 h-4 text-[#606060]" />}
                      </p>
                      <p className="text-xs text-[#606060] dark:text-[#AAAAAA] tabular-nums">
                        {pdpShop?.city} · Stock : {selectedProduct.stock} · {selectedProduct.salesCount} vendus
                      </p>
                    </div>
                    {pdpShop && (
                      <button
                        type="button"
                        onClick={() => {
                          onContactMerchant(pdpShop, selectedProduct);
                          setSelectedProduct(null);
                        }}
                        className="ml-2 h-9 px-4 rounded-full bg-[#0F0F0F] dark:bg-white text-white dark:text-[#0F0F0F] text-xs font-semibold hover:opacity-90 whitespace-nowrap"
                      >
                        {selectedProduct.negotiable ? 'Négocier' : 'Contacter'}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center bg-[#F2F2F2] dark:bg-[#272727] rounded-full p-0.5">
                      <button
                        type="button"
                        onClick={() => setPdpQty((q) => Math.max(1, q - 1))}
                        aria-label="Diminuer la quantité"
                        className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-neutral-200 dark:hover:bg-[#3F3F3F]"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center font-mono font-bold tabular-nums text-xs">{pdpQty}</span>
                      <button
                        type="button"
                        onClick={() => setPdpQty((q) => Math.min(Math.max(1, selectedProduct.stock), q + 1))}
                        aria-label="Augmenter la quantité"
                        className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-neutral-200 dark:hover:bg-[#3F3F3F]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={selectedProduct.stock <= 0}
                      onClick={() => {
                        onAddToCart(selectedProduct, pdpQty, pdpIsWholesale);
                        setSelectedProduct(null);
                      }}
                      className="h-10 px-5 rounded-full bg-[#FF0000] hover:bg-[#CC0000] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-40"
                    >
                      Ajouter · {formatMoney(pdpUnitPrice * pdpQty, currency)}
                    </button>

                    {selectedProduct.wholesalePrice && !pdpIsWholesale && (
                      <button
                        type="button"
                        onClick={() => {
                          onAddToCart(selectedProduct, selectedProduct.wholesaleMinQty || 5, true);
                          setSelectedProduct(null);
                        }}
                        className="h-10 px-4 rounded-full bg-[#F2F2F2] dark:bg-[#272727] text-[#0F0F0F] dark:text-[#F1F1F1] text-xs font-semibold whitespace-nowrap hover:bg-[#E5E5E5] dark:hover:bg-[#3F3F3F]"
                      >
                        Lot gros (×{selectedProduct.wholesaleMinQty || 5})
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
                      aria-label="Signaler"
                      title="Signaler"
                      className="w-10 h-10 rounded-full bg-[#F2F2F2] dark:bg-[#272727] text-[#606060] hover:text-[#CC0000] flex items-center justify-center"
                    >
                      <Flag className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* YouTube Description Box */}
                <div className="rounded-xl bg-[#F2F2F2] dark:bg-[#272727] p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center gap-3 font-semibold text-[#0F0F0F] dark:text-[#F1F1F1] tabular-nums">
                    <span>Prix : {formatMoney(pdpUnitPrice, currency)}</span>
                    {selectedProduct.wholesalePrice && (
                      <span>
                        · Tarif gros : {formatMoney(selectedProduct.wholesalePrice, currency)} (dès{' '}
                        {selectedProduct.wholesaleMinQty || 5} unités)
                      </span>
                    )}
                    <span>· Note : {selectedProduct.rating.toFixed(1)}/5 ★</span>
                  </div>
                  <p className="text-sm text-[#0F0F0F] dark:text-[#F1F1F1] leading-relaxed">
                    {selectedProduct.description}
                  </p>
                </div>

                {/* YouTube Comments / Reviews */}
                <div className="pt-2 space-y-4">
                  <h3 className="text-base font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                    {reviews.filter((r) => r.productId === selectedProduct.id).length} avis clients
                  </h3>

                  <form onSubmit={handleSubmitReview} className="flex flex-col sm:flex-row gap-2 items-start">
                    <select
                      value={reviewRating}
                      onChange={(e) => setReviewRating(Number(e.target.value))}
                      className="h-10 px-3 rounded-full bg-[#F2F2F2] dark:bg-[#272727] text-xs font-medium text-[#0F0F0F] dark:text-[#F1F1F1]"
                    >
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>
                          {n} ★
                        </option>
                      ))}
                    </select>
                    <input
                      required
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Ajouter un commentaire ou avis..."
                      className="flex-1 w-full h-10 px-4 rounded-full border border-neutral-300 dark:border-neutral-700 bg-transparent text-sm text-[#0F0F0F] dark:text-[#F1F1F1]"
                    />
                    <button
                      type="submit"
                      className="h-10 px-5 rounded-full bg-[#065FD4] text-white text-xs font-semibold shrink-0"
                    >
                      Publier
                    </button>
                  </form>
                  {reviewStatus && <p className="text-xs text-[#065FD4] dark:text-[#3EA6FF]">{reviewStatus}</p>}

                  <div className="space-y-3">
                    {reviews.filter((r) => r.productId === selectedProduct.id).length === 0 ? (
                      <p className="text-xs text-[#606060] dark:text-[#AAAAAA]">
                        Aucun avis pour le moment. Soyez le premier à noter ce produit.
                      </p>
                    ) : (
                      reviews
                        .filter((r) => r.productId === selectedProduct.id)
                        .map((rev) => (
                          <div key={rev.id} className="flex items-start gap-3 text-xs">
                            <div className="w-8 h-8 rounded-full bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center font-bold shrink-0">
                              {rev.authorName.charAt(0)}
                            </div>
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-[#0F0F0F] dark:text-[#F1F1F1]">
                                  {rev.authorName}
                                </span>
                                <span className="text-amber-500 font-mono tabular-nums">{rev.rating}/5 ★</span>
                              </div>
                              <p className="text-[#0F0F0F] dark:text-[#F1F1F1]">{rev.comment}</p>
                            </div>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              </div>

              {/* Right Column: YouTube Up-Next / Related Products */}
              <div className="lg:col-span-4 space-y-3">
                <h3 className="text-sm font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                  À suivre · Produits similaires
                </h3>
                <div className="space-y-2.5">
                  {relatedProducts.map((rel) => {
                    const relShop = shopMap.get(rel.shopId);
                    const relPrice = rel.promoPrice && rel.promoPrice < rel.price ? rel.promoPrice : rel.price;
                    return (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => setSelectedProduct(rel)}
                        className="w-full flex items-start gap-2.5 text-left group rounded-xl p-1.5 hover:bg-[#F2F2F2] dark:hover:bg-[#272727] transition-colors"
                      >
                        <div className="w-36 aspect-video rounded-lg overflow-hidden bg-neutral-100 dark:bg-neutral-900 shrink-0">
                          <MediaFallback src={rel.imageUrl} alt={rel.name} label={rel.name} />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-xs font-semibold line-clamp-2 text-[#0F0F0F] dark:text-[#F1F1F1] group-hover:text-[#CC0000]">
                            {rel.name}
                          </p>
                          <p className="text-[11px] text-[#606060] dark:text-[#AAAAAA] truncate">{relShop?.name}</p>
                          <p className="text-xs font-bold font-mono tabular-nums text-[#0F0F0F] dark:text-[#F1F1F1]">
                            {formatMoney(relPrice, currency)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Product Comparison Modal */}
      {compareModalOpen && (
        <div
          onClick={() => setCompareModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-ui-enter bg-white dark:bg-[#212121] border border-neutral-200 dark:border-neutral-800 rounded-t-3xl sm:rounded-2xl max-w-4xl w-full p-5 sm:p-6 space-y-5 overflow-x-auto max-h-[90vh]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                Comparateur de produits ({compareProducts.length})
              </h3>
              <button
                type="button"
                onClick={() => setCompareModalOpen(false)}
                aria-label="Fermer le comparateur"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-[#F2F2F2] dark:hover:bg-[#303030]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-700">
                  <th className="py-2.5 pr-4 text-[#606060] font-medium">Critère</th>
                  {compareProducts.map((p) => (
                    <th key={p.id} className="py-2.5 px-3 font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                <tr>
                  <td className="py-2.5 pr-4 text-[#606060]">Boutique</td>
                  {compareProducts.map((p) => (
                    <td key={p.id} className="py-2.5 px-3">
                      {shopMap.get(p.shopId)?.name}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[#606060]">Prix détail</td>
                  {compareProducts.map((p) => (
                    <td key={p.id} className="py-2.5 px-3 font-mono font-bold tabular-nums">
                      {formatMoney(p.promoPrice || p.price, currency)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[#606060]">Prix gros</td>
                  {compareProducts.map((p) => (
                    <td key={p.id} className="py-2.5 px-3 font-mono tabular-nums">
                      {p.wholesalePrice ? formatMoney(p.wholesalePrice, currency) : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[#606060]">Note</td>
                  {compareProducts.map((p) => (
                    <td key={p.id} className="py-2.5 px-3 tabular-nums">
                      {p.rating.toFixed(1)} / 5
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[#606060]">Négociation</td>
                  {compareProducts.map((p) => (
                    <td key={p.id} className="py-2.5 px-3">
                      {p.negotiable ? 'Autorisée' : 'Prix fixe'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[#606060]">Action</td>
                  {compareProducts.map((p) => (
                    <td key={p.id} className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => handleQuickAdd(p, 1, false)}
                        className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#FF0000] text-white font-semibold"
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
        <div
          onClick={() => setReportTarget(null)}
          className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitReport}
            className="animate-ui-enter bg-white dark:bg-[#212121] border border-neutral-200 dark:border-neutral-800 rounded-t-3xl sm:rounded-2xl max-w-md w-full p-5 space-y-4"
          >
            <h4 className="text-base font-bold">Signaler : {reportTarget.name}</h4>
            <textarea
              required
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Décrivez le problème (produit non conforme, fraude, prix abusif)..."
              className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121212] text-base sm:text-xs text-[#0F0F0F] dark:text-[#F1F1F1]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="min-h-[40px] px-4 py-1.5 rounded-full bg-[#F2F2F2] dark:bg-[#303030] text-xs font-medium"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 py-1.5 rounded-full bg-[#CC0000] text-white text-xs font-semibold"
              >
                Envoyer signalement
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
