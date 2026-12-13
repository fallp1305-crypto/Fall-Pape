import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Bell,
  CheckCircle2,
  ClipboardList,
  Flame,
  Heart,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Package,
  Plus,
  Search,
  Settings,
  Shield,
  ShoppingBag,
  Store,
  Sun,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  auth,
  markNotificationReadInFirestore,
  persistProfileToFirestore,
  signOutFirebase,
  subscribeToPublicMarketplace,
  subscribeToUserFirestoreData,
  testFirestoreConnection,
} from './firebase';
import type {
  BusinessCategory,
  Conversation,
  Currency,
  Language,
  NotificationItem,
  Order,
  Product,
  PromoCode,
  ReturnRequest,
  Review,
  Shop,
  UserProfile,
} from './types';
import { TRANSLATIONS } from './i18n';
import {
  STATIC_FALLBACK_CATEGORIES,
  STATIC_FALLBACK_PRODUCTS,
  STATIC_FALLBACK_PROMOS,
  STATIC_FALLBACK_SHOPS,
} from './staticFallback';
import { apiFetch, safeJson } from './utils/api';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OnboardingFlow } from './components/OnboardingFlow';
import { MarketplaceView } from './components/MarketplaceView';
import { CartCheckoutModal, type CartEntry } from './components/CartCheckoutModal';
import { MerchantWorkspace } from './components/MerchantWorkspace';
import { DriverWorkspace } from './components/DriverWorkspace';
import { MessagingView } from './components/MessagingView';
import { OrdersAndProfileView } from './components/OrdersAndProfileView';
import { AdminDashboard } from './components/AdminDashboard';

type ActiveSection =
  | 'onboarding'
  | 'marketplace'
  | 'merchant'
  | 'driver'
  | 'messages'
  | 'orders'
  | 'admin';

interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

const SESSION_KEY = 'com_commerce_session_v1';
const PREFS_KEY = 'com_commerce_prefs_v1';
const CART_KEY = 'com_commerce_cart_v1';
const FAV_KEY = 'com_commerce_favs_v1';

function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function mergeById<T extends { id: string }>(base: T[], incoming: T[]): T[] {
  if (incoming.length === 0) return base;
  const map = new Map<string, T>();
  base.forEach((item) => map.set(item.id, item));
  incoming.forEach((item) => map.set(item.id, item));
  return Array.from(map.values());
}

export default function App() {
  const initialPrefs = readStoredJson<{ darkMode?: boolean; language?: Language; currency?: Currency }>(PREFS_KEY, {});
  const initialSession = readStoredJson<{ token?: string; user?: UserProfile | null }>(SESSION_KEY, {});

  const [darkMode, setDarkMode] = useState(Boolean(initialPrefs.darkMode));
  const [language, setLanguage] = useState<Language>(initialPrefs.language || 'fr');
  const [currency, setCurrency] = useState<Currency>(initialPrefs.currency || 'XOF');

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(initialSession.user || null);
  const [authToken, setAuthToken] = useState<string>(initialSession.token || '');
  const [activeSection, setActiveSection] = useState<ActiveSection>(
    initialSession.user?.onboardingCompleted ? 'marketplace' : 'onboarding'
  );
  const [onboardingStep, setOnboardingStep] = useState<1 | 2>(1);

  // Marketplace data
  const [categories, setCategories] = useState<BusinessCategory[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);

  // Client interactive states
  const [cart, setCart] = useState<CartEntry[]>(() => readStoredJson<CartEntry[]>(CART_KEY, []));
  const [cartOpen, setCartOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => readStoredJson<string[]>(FAV_KEY, []));
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [negotiateProd, setNegotiateProd] = useState<Product | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [feedFilter, setFeedFilter] = useState<'all' | 'wholesale' | 'deals' | 'favorites'>('all');
  const [selectedShopFilter, setSelectedShopFilter] = useState<string | null>(null);
  const [merchantTab, setMerchantTab] = useState<'overview' | 'products'>('overview');
  const [merchantSignal, setMerchantSignal] = useState(0);

  const [backendAvailable, setBackendAvailable] = useState(false);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const utilityRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const t = TRANSLATIONS[language];

  const showToast = useCallback((message: string, actionLabel?: string, onAction?: () => void) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, actionLabel, onAction });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  // Persist theme, language, currency
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify({ darkMode, language, currency }));
    } catch {
      // Ignore storage error
    }
  }, [darkMode, language, currency]);

  // Persist cart & favorites
  useEffect(() => {
    try {
      window.localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage error
    }
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage error
    }
  }, [favorites]);

  // Persist session
  useEffect(() => {
    try {
      if (authToken && currentUser) {
        window.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: authToken, user: currentUser }));
      } else {
        window.localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage error
    }
  }, [authToken, currentUser]);

  // Click-outside & Escape handler for utility popovers
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (utilityRef.current && !utilityRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
        setSettingsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const fetchMarketplace = useCallback(async (tokenOverride?: string) => {
    const activeTok = tokenOverride !== undefined ? tokenOverride : authToken;
    try {
      const resp = await apiFetch('/api/marketplace', {
        headers: activeTok ? { Authorization: `Bearer ${activeTok}` } : {},
      });
      const contentType = resp.headers.get('content-type') || '';
      if (!resp.ok || !contentType.includes('application/json')) {
        throw new Error('Static hosting fallback');
      }
      const data = await resp.json();
      setBackendAvailable(resp.headers.get('X-Static-Fallback') !== '1');
      if (activeTok && data.sessionValid === false) {
        setAuthToken('');
        setCurrentUser(null);
        showToast('Votre session a expiré, veuillez vous reconnecter.');
      }
      setCategories(data.categories || []);
      setShops((prev) => mergeById(data.shops || [], prev.filter((s) => !(data.shops || []).some((ds: Shop) => ds.id === s.id))));
      setProducts((prev) => mergeById(data.products || [], prev.filter((p) => !(data.products || []).some((dp: Product) => dp.id === p.id))));
      setPromos((prev) => mergeById(data.promos || [], prev.filter((pr) => !(data.promos || []).some((dpr: PromoCode) => dpr.id === pr.id))));
      setReviews((prev) => mergeById(data.reviews || [], prev.filter((r) => !(data.reviews || []).some((dr: Review) => dr.id === r.id))));
      setOrders((prev) => mergeById(data.orders || [], prev.filter((o) => !(data.orders || []).some((dord: Order) => dord.id === o.id))));
      setConversations(data.conversations || []);
      setNotifications((prev) => mergeById(data.notifications || [], prev.filter((n) => !(data.notifications || []).some((dn: NotificationItem) => dn.id === n.id))));
      setReturns((prev) => mergeById(data.returns || [], prev.filter((r) => !(data.returns || []).some((dr: ReturnRequest) => dr.id === r.id))));
    } catch {
      setBackendAvailable(false);
      setCategories((prev) => (prev.length > 0 ? prev : STATIC_FALLBACK_CATEGORIES));
      setShops((prev) => (prev.length > 0 ? prev : STATIC_FALLBACK_SHOPS));
      setProducts((prev) => (prev.length > 0 ? prev : STATIC_FALLBACK_PRODUCTS));
      setPromos((prev) => (prev.length > 0 ? prev : STATIC_FALLBACK_PROMOS));
    }
  }, [authToken]);

  useEffect(() => {
    testFirestoreConnection();
    fetchMarketplace();
  }, [fetchMarketplace]);

  // Real-time public Firestore database sync (shops, products, reviews, promos)
  useEffect(() => {
    const prevShopIds = new Set<string>();
    const prevProdIds = new Set<string>();
    const prevReviewIds = new Set<string>();
    const prevPromoIds = new Set<string>();

    const syncSlice = <T extends { id: string }>(
      prev: T[],
      incoming: T[],
      trackedIds: Set<string>
    ): T[] => {
      const nextIds = new Set(incoming.map((item) => item.id));
      const kept = prev.filter((item) => !trackedIds.has(item.id) || nextIds.has(item.id));
      trackedIds.clear();
      nextIds.forEach((id) => trackedIds.add(id));
      return mergeById(kept, incoming);
    };

    return subscribeToPublicMarketplace({
      onShops: (fsShops) => setShops((prev) => syncSlice(prev, fsShops, prevShopIds)),
      onProducts: (fsProducts) => setProducts((prev) => syncSlice(prev, fsProducts, prevProdIds)),
      onReviews: (fsReviews) => setReviews((prev) => syncSlice(prev, fsReviews, prevReviewIds)),
      onPromos: (fsPromos) => setPromos((prev) => syncSlice(prev, fsPromos, prevPromoIds)),
    });
  }, []);

  // Listen to Firebase Auth state changes (Google Sign-In persistence)
  useEffect(() => {
    if (!auth) return;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUid(fbUser ? fbUser.uid : null);
      if (fbUser && !authToken) {
        const parts = (fbUser.displayName || '').trim().split(/\s+/);
        try {
          const resp = await apiFetch('/api/auth/sync-firebase', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              uid: fbUser.uid,
              firstName: parts[0] || 'Utilisateur',
              lastName: parts.slice(1).join(' ') || 'COM',
              email: fbUser.email || '',
              photoUrl: fbUser.photoURL || '',
            }),
          });
          const contentType = resp.headers.get('content-type') || '';
          if (resp.ok && contentType.includes('application/json')) {
            const data = await resp.json();
            setAuthToken(data.token);
            setCurrentUser(data.user);
            await persistProfileToFirestore(data.user);
            fetchMarketplace(data.token);
            if (data.user.onboardingCompleted) {
              setActiveSection('marketplace');
            }
          }
        } catch {
          // Ignore backend sync errors when hosted statically
        }
      }
    });
    return unsub;
  }, [authToken, fetchMarketplace]);

  // Real-time user-scoped Firestore sync (orders, notifications, returns)
  useEffect(() => {
    if (!firebaseUid) return;
    return subscribeToUserFirestoreData(firebaseUid, {
      onOrders: (fsOrders) => setOrders((prev) => mergeById(prev, fsOrders)),
      onNotifications: (fsNotifs) => setNotifications((prev) => mergeById(prev, fsNotifs)),
      onReturns: (fsReturns) => setReturns((prev) => mergeById(prev, fsReturns)),
    });
  }, [firebaseUid]);

  // Real-time WebSocket connection
  useEffect(() => {
    if (!backendAvailable) return;
    let ws: WebSocket | null = null;
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (currentUser?.uid && ws) {
          ws.send(JSON.stringify({ type: 'auth', uid: currentUser.uid }));
        }
      };

      ws.onmessage = (evt) => {
        try {
          const event = JSON.parse(evt.data) as { type: string; payload: unknown };
          if (event.type === 'notification:new') {
            const notif = event.payload as NotificationItem;
            setNotifications((prev) => [notif, ...prev]);
            showToast(notif.title);
          } else if (
            event.type === 'chat:message' ||
            event.type === 'order:updated' ||
            event.type === 'catalog:updated'
          ) {
            fetchMarketplace();
          }
        } catch {
          // Ignore malformed ws event
        }
      };

      ws.onerror = () => {
        // Ignore ws errors on static previews
      };
    } catch {
      // Ignore ws unsupported/blocked
    }

    return () => {
      if (ws) ws.close();
    };
  }, [backendAvailable, currentUser?.uid, fetchMarketplace, showToast]);

  const handleAuthenticated = (token: string, user: UserProfile) => {
    setAuthToken(token);
    setCurrentUser(user);
    fetchMarketplace(token);
  };

  const handleLogout = async () => {
    await signOutFirebase().catch(() => {});
    setAuthToken('');
    setCurrentUser(null);
    setActiveSection('onboarding');
    setOnboardingStep(1);
    fetchMarketplace('');
    showToast('Vous êtes déconnecté.');
  };

  const handleAddToCart = (
    product: Product,
    qty: number,
    isWholesale: boolean,
    negotiatedPrice?: number,
    openDrawer = false
  ) => {
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          qty: next[idx].qty + qty,
          isWholesale: isWholesale || next[idx].isWholesale,
          negotiatedPrice: negotiatedPrice || next[idx].negotiatedPrice,
        };
        return next;
      }
      return [...prev, { product, qty, isWholesale, negotiatedPrice }];
    });
    if (openDrawer) {
      setCartOpen(true);
    } else {
      showToast(`« ${product.name} » ajouté au panier`, 'Voir le panier', () => setCartOpen(true));
    }
  };

  const handleContactMerchant = async (shop: Shop, product?: Product) => {
    if (!authToken || !currentUser) {
      setOnboardingStep(1);
      setActiveSection('onboarding');
      showToast('Connectez-vous pour discuter ou négocier avec ce commerçant.');
      return;
    }
    try {
      const resp = await apiFetch('/api/conversations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ shopId: shop.id }),
      });
      const data = await safeJson<{ conversation: Conversation }>(resp);
      if (resp.ok) {
        setActiveConvId(data.conversation.id);
        setNegotiateProd(product || null);
        await fetchMarketplace();
        setActiveSection('messages');
      }
    } catch {
      showToast('Impossible d’ouvrir la messagerie pour le moment.');
    }
  };

  const unreadNotifs = notifications.filter((n) => !n.read).length;
  const cartCount = cart.reduce((s, c) => s + c.qty, 0);
  const myActiveOrdersCount = currentUser
    ? orders.filter(
        (o) =>
          o.clientId === currentUser.uid &&
          !['delivered', 'cancelled', 'rejected'].includes(o.status)
      ).length
    : 0;

  const navigateFeed = (filter: 'all' | 'wholesale' | 'deals' | 'favorites', shopId: string | null = null) => {
    setFeedFilter(filter);
    setSelectedShopFilter(shopId);
    setActiveSection('marketplace');
    setMobileMenuOpen(false);
  };

  const openAddProduct = () => {
    setMerchantTab('products');
    setMerchantSignal((s) => s + 1);
    setActiveSection('merchant');
    setMobileMenuOpen(false);
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-white dark:bg-[#0F0F0F] text-[#0F0F0F] dark:text-[#F1F1F1] pb-20 md:pb-0">
        {/* YouTube-Style Top Header */}
        <header
          ref={utilityRef}
          className="sticky top-0 z-40 h-14 bg-white/95 dark:bg-[#0F0F0F]/95 backdrop-blur-md border-b border-neutral-200/80 dark:border-neutral-800/80 no-print"
        >
          <div className="h-full px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-4">
            {/* Zone 1: Menu toggle + YouTube-style Brand Mark */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <button
                type="button"
                aria-label="Basculer le menu"
                onClick={() => {
                  if (window.innerWidth < 768) setMobileMenuOpen((o) => !o);
                  else setSidebarOpen((o) => !o);
                }}
                className="w-10 h-10 rounded-full hover:bg-neutral-100 dark:hover:bg-[#272727] flex items-center justify-center text-[#0F0F0F] dark:text-[#F1F1F1] transition-colors"
              >
                <Menu className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => navigateFeed('all', null)}
                className="inline-flex items-center gap-2 font-display text-base sm:text-lg font-extrabold tracking-tight text-[#0F0F0F] dark:text-[#F1F1F1] whitespace-nowrap shrink-0"
              >
                <span className="inline-flex items-center justify-center w-8 h-7 rounded-lg bg-[#FF0000] text-white shadow-xs shrink-0">
                  <svg
                    viewBox="0 0 24 24"
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M6 8h12l1.2 11a1.5 1.5 0 0 1-1.5 1.7H6.3a1.5 1.5 0 0 1-1.5-1.7L6 8Z" />
                    <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
                    <path d="M13.8 12.2a2.5 2.5 0 1 0 0 3.6" />
                  </svg>
                </span>
                <span>COM.COMMERCE</span>
              </button>
            </div>

            {/* Zone 2: Centered YouTube Search Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setActiveSection('marketplace');
              }}
              className="hidden sm:flex flex-1 max-w-xl mx-2 items-center"
            >
              <div className="relative flex-1 flex items-center">
                <input
                  type="search"
                  value={globalSearch}
                  onChange={(e) => {
                    setGlobalSearch(e.target.value);
                    if (activeSection !== 'marketplace') setActiveSection('marketplace');
                  }}
                  placeholder={t.searchPlaceholder}
                  className="w-full h-10 pl-4 pr-8 rounded-l-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121212] text-sm text-[#0F0F0F] dark:text-[#F1F1F1] placeholder:text-neutral-500 focus:outline-none focus:border-[#065FD4]"
                />
                {globalSearch && (
                  <button
                    type="button"
                    aria-label="Effacer la recherche"
                    onClick={() => setGlobalSearch('')}
                    className="absolute right-2 p-1 rounded-full text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                aria-label="Rechercher"
                className="h-10 px-5 rounded-r-full border border-l-0 border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-[#222222] hover:bg-neutral-200 dark:hover:bg-[#303030] text-[#0F0F0F] dark:text-[#F1F1F1] flex items-center justify-center transition-colors shrink-0"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>

            {/* Zone 3: Utility Icons + Account + Primary Cart CTA */}
            <div className="flex items-center gap-1 sm:gap-2 relative shrink-0">
              <button
                type="button"
                onClick={openAddProduct}
                className="h-9 px-3 rounded-full bg-[#F2F2F2] dark:bg-[#272727] hover:bg-[#E5E5E5] dark:hover:bg-[#3F3F3F] text-[#0F0F0F] dark:text-[#F1F1F1] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Ajouter un produit</span>
              </button>

              {/* Notifications */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    setSettingsOpen(false);
                  }}
                  aria-label="Notifications"
                  className="relative w-10 h-10 rounded-full hover:bg-neutral-100 dark:hover:bg-[#272727] text-[#0F0F0F] dark:text-[#F1F1F1] inline-flex items-center justify-center transition-colors"
                >
                  <Bell className="w-5 h-5" />
                  {unreadNotifs > 0 && (
                    <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#CC0000] text-white font-mono text-[10px] font-bold tabular-nums flex items-center justify-center">
                      {unreadNotifs}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="animate-ui-enter fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 bg-white dark:bg-[#212121] border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-2xl p-3.5 z-50 space-y-2 text-xs">
                    <div className="flex justify-between items-center pb-2 border-b border-neutral-200 dark:border-neutral-700">
                      <span className="font-semibold text-sm text-[#0F0F0F] dark:text-[#F1F1F1]">Notifications</span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-neutral-500 hover:text-[#0F0F0F] dark:hover:text-white"
                      >
                        Fermer
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-neutral-500 py-6 text-center">Aucune nouvelle notification</p>
                    ) : (
                      <div className="max-h-64 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
                        {notifications.map((n) => (
                          <div
                            key={n.id}
                            onClick={async () => {
                              if (!n.read && authToken) {
                                try {
                                  await apiFetch(`/api/notifications/${n.id}/read`, {
                                    method: 'PATCH',
                                    headers: { Authorization: `Bearer ${authToken}` },
                                  });
                                  await markNotificationReadInFirestore(n.id);
                                  setNotifications((prev) =>
                                    prev.map((item) => (item.id === n.id ? { ...item, read: true } : item))
                                  );
                                } catch {
                                  // Ignore network error
                                }
                              }
                            }}
                            className={`py-2.5 cursor-pointer transition-opacity ${n.read ? 'opacity-60' : 'font-medium'}`}
                          >
                            <p className="text-[#0F0F0F] dark:text-[#F1F1F1]">{n.title}</p>
                            <p className="text-neutral-500 dark:text-neutral-400 text-[11px] mt-0.5">{n.body}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Paramètres Dropdown Panel */}
              <div className="relative">
                <button
                  type="button"
                  aria-label="Paramètres"
                  onClick={() => {
                    setSettingsOpen((s) => !s);
                    setNotifOpen(false);
                  }}
                  className={`w-10 h-10 rounded-full inline-flex items-center justify-center transition-colors ${
                    settingsOpen
                      ? 'bg-[#0F0F0F] text-white dark:bg-white dark:text-[#0F0F0F]'
                      : 'hover:bg-neutral-100 dark:hover:bg-[#272727] text-[#0F0F0F] dark:text-[#F1F1F1]'
                  }`}
                >
                  <Settings className="w-5 h-5" />
                </button>

                {settingsOpen && (
                  <div className="animate-ui-enter fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 max-h-[75vh] overflow-y-auto bg-white dark:bg-[#212121] border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-2xl p-4 z-50 space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-700">
                      <span className="text-sm font-bold text-[#0F0F0F] dark:text-[#F1F1F1]">Paramètres</span>
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(false)}
                        aria-label="Fermer les paramètres"
                        className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-[#303030] text-neutral-500"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Langue */}
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                        Langue de l’application
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'fr', label: 'Français' },
                          { id: 'en', label: 'English' },
                          { id: 'wo', label: 'Wolof' },
                        ].map((lang) => (
                          <button
                            key={lang.id}
                            type="button"
                            onClick={() => setLanguage(lang.id as Language)}
                            className={`min-h-[38px] py-1.5 px-2 rounded-lg text-xs font-medium transition-colors ${
                              language === lang.id
                                ? 'bg-[#0F0F0F] text-white dark:bg-white dark:text-[#0F0F0F]'
                                : 'bg-neutral-100 dark:bg-[#2A2A2A] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-[#3A3A3A]'
                            }`}
                          >
                            {lang.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Devise */}
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                        Devise affichée
                      </span>
                      <div className="grid grid-cols-1 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCurrency('XOF')}
                          className="min-h-[38px] py-1.5 px-3 rounded-lg text-xs font-mono font-medium bg-[#0F0F0F] text-white dark:bg-white dark:text-[#0F0F0F]"
                        >
                          FCFA
                        </button>
                      </div>
                    </div>

                    {/* Apparence */}
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                        Apparence
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDarkMode(false)}
                          className={`min-h-[38px] py-1.5 px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
                            !darkMode
                              ? 'bg-[#0F0F0F] text-white'
                              : 'bg-[#2A2A2A] text-neutral-300 hover:bg-[#3A3A3A]'
                          }`}
                        >
                          <Sun className="w-3.5 h-3.5" />
                          <span>Mode clair</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDarkMode(true)}
                          className={`min-h-[38px] py-1.5 px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
                            darkMode
                              ? 'bg-white text-[#0F0F0F]'
                              : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                          }`}
                        >
                          <Moon className="w-3.5 h-3.5" />
                          <span>Mode sombre</span>
                        </button>
                      </div>
                    </div>

                    {/* Compte & Configuration */}
                    {currentUser && (
                      <div className="pt-2 border-t border-neutral-200 dark:border-neutral-700 space-y-1">
                        <span className="block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-1">
                          Compte & Configuration
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSection('orders');
                            setSettingsOpen(false);
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-[#303030] text-xs text-[#0F0F0F] dark:text-[#F1F1F1]"
                        >
                          Mon profil, fidélité & factures
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            handleLogout();
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-xs text-[#CC0000] dark:text-[#FF4E45] font-medium"
                        >
                          Se déconnecter
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {currentUser ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveSection('orders')}
                    className="h-9 px-2.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-[#0F0F0F] dark:text-[#F1F1F1] hover:bg-neutral-100 dark:hover:bg-[#272727] whitespace-nowrap"
                  >
                    <span className="w-6 h-6 rounded-full bg-[#FF0000] text-white text-[11px] font-bold flex items-center justify-center uppercase">
                      {currentUser.firstName.charAt(0)}
                    </span>
                    <span className="hidden lg:inline">{currentUser.firstName}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    aria-label="Se déconnecter"
                    title="Déconnexion"
                    className="hidden sm:flex w-9 h-9 items-center justify-center rounded-full text-neutral-500 hover:text-[#CC0000] hover:bg-neutral-100 dark:hover:bg-[#272727]"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setOnboardingStep(1);
                    setActiveSection('onboarding');
                  }}
                  className="h-9 px-3 rounded-full border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-[#065FD4] dark:text-[#3EA6FF] hover:bg-blue-50 dark:hover:bg-blue-950/30 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Connexion</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="h-9 px-3.5 rounded-full bg-[#FF0000] hover:bg-[#CC0000] text-white text-xs font-semibold active:scale-[0.98] transition-all duration-150 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span className="tabular-nums">Panier ({cartCount})</span>
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Drawer Guide */}
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="md:hidden fixed inset-0 z-50 bg-black/60 flex"
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className="w-64 max-w-[80vw] h-full bg-white dark:bg-[#0F0F0F] p-3 overflow-y-auto space-y-4"
            >
              <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
                <span className="font-display font-extrabold text-sm">COM.COMMERCE</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Fermer le menu"
                  className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-[#272727]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setActiveSection('marketplace');
                  setMobileMenuOpen(false);
                }}
                className="flex items-center"
              >
                <input
                  type="search"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder="Rechercher..."
                  className="w-full h-9 px-3 rounded-l-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121212] text-sm"
                />
                <button
                  type="submit"
                  aria-label="Rechercher"
                  className="h-9 px-3 rounded-r-full border border-l-0 border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-[#222222]"
                >
                  <Search className="w-4 h-4" />
                </button>
              </form>
              <div className="space-y-1 text-sm">
                {[
                  { label: 'Accueil', icon: Home, onClick: () => navigateFeed('all', null), active: activeSection === 'marketplace' && feedFilter === 'all' },
                  { label: 'Offres du jour', icon: Flame, onClick: () => navigateFeed('deals', null), active: activeSection === 'marketplace' && feedFilter === 'deals' },
                  { label: 'Vente en gros', icon: Package, onClick: () => navigateFeed('wholesale', null), active: activeSection === 'marketplace' && feedFilter === 'wholesale' },
                  { label: `Favoris (${favorites.length})`, icon: Heart, onClick: () => navigateFeed('favorites', null), active: activeSection === 'marketplace' && feedFilter === 'favorites' },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.onClick}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                        item.active
                          ? 'bg-[#F2F2F2] dark:bg-[#272727] font-semibold'
                          : 'hover:bg-[#F2F2F2]/70 dark:hover:bg-[#272727]/70'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-1 text-sm">
                <button
                  type="button"
                  onClick={openAddProduct}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left font-semibold bg-[#FF0000] text-white hover:bg-[#CC0000] transition-colors"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span className="truncate">Ajouter un produit</span>
                </button>
                {[
                  { id: 'merchant', label: t.navMerchant, icon: Store },
                  { id: 'driver', label: t.navDriver, icon: Truck },
                  { id: 'messages', label: t.navMessages, icon: MessageSquare },
                  { id: 'orders', label: t.navOrders, icon: ClipboardList },
                  ...(currentUser?.role === 'admin' ? [{ id: 'admin', label: t.navAdmin, icon: Shield }] : []),
                ].map((ws) => {
                  const Icon = ws.icon;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => {
                        setActiveSection(ws.id as ActiveSection);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                        activeSection === ws.id
                          ? 'bg-[#F2F2F2] dark:bg-[#272727] font-semibold'
                          : 'hover:bg-[#F2F2F2]/70 dark:hover:bg-[#272727]/70'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{ws.label}</span>
                    </button>
                  );
                })}
              </div>
            </aside>
          </div>
        )}

        {/* YouTube Layout Body: Left Guide Sidebar + Main Feed */}
        <div className="flex flex-1 min-w-0">
          <aside
            aria-label="Guide de navigation"
            className={`hidden md:flex flex-col shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto no-scrollbar bg-white dark:bg-[#0F0F0F] border-r border-neutral-200/70 dark:border-neutral-800/70 transition-all duration-150 no-print ${
              sidebarOpen ? 'w-56 px-3 py-3' : 'w-[74px] px-1.5 py-3'
            }`}
          >
            {/* Primary Feed Nav */}
            <div className="space-y-1">
              {[
                {
                  id: 'all',
                  label: 'Vitrine',
                  icon: Home,
                  active: activeSection === 'marketplace' && feedFilter === 'all' && !selectedShopFilter,
                  onClick: () => navigateFeed('all', null),
                },
                {
                  id: 'deals',
                  label: 'Offres',
                  icon: Flame,
                  active: activeSection === 'marketplace' && feedFilter === 'deals',
                  onClick: () => navigateFeed('deals', null),
                },
                {
                  id: 'wholesale',
                  label: 'Grossistes',
                  icon: Package,
                  active: activeSection === 'marketplace' && feedFilter === 'wholesale',
                  onClick: () => navigateFeed('wholesale', null),
                },
                {
                  id: 'favorites',
                  label: sidebarOpen ? `Favoris (${favorites.length})` : 'Favoris',
                  icon: Heart,
                  active: activeSection === 'marketplace' && feedFilter === 'favorites',
                  onClick: () => navigateFeed('favorites', null),
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    title={item.label}
                    className={`w-full rounded-xl transition-colors ${
                      sidebarOpen
                        ? 'px-3 py-2.5 flex items-center gap-4 text-[13px]'
                        : 'py-3 px-1 flex flex-col items-center justify-center gap-1 text-[10px]'
                    } ${
                      item.active
                        ? 'bg-[#F2F2F2] dark:bg-[#272727] font-semibold text-[#0F0F0F] dark:text-white'
                        : 'text-[#0F0F0F] dark:text-[#F1F1F1] hover:bg-[#F2F2F2]/70 dark:hover:bg-[#272727]/60'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" strokeWidth={item.active ? 2.2 : 1.75} />
                    <span className="truncate max-w-full">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="my-3 border-t border-neutral-200 dark:border-neutral-800" />

            {/* Workspaces Section */}
            <div className="space-y-1">
              {sidebarOpen && (
                <p className="px-3 pb-1 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                  Espaces
                </p>
              )}
              <button
                type="button"
                onClick={openAddProduct}
                title="Ajouter un produit"
                className={`w-full rounded-xl transition-colors ${
                  sidebarOpen
                    ? 'px-3 py-2.5 flex items-center gap-4 text-[13px]'
                    : 'py-3 px-1 flex flex-col items-center justify-center gap-1 text-[10px]'
                } ${
                  activeSection === 'merchant' && merchantTab === 'products'
                    ? 'bg-[#FF0000] text-white font-semibold'
                    : 'text-[#0F0F0F] dark:text-[#F1F1F1] hover:bg-[#F2F2F2]/70 dark:hover:bg-[#272727]/60 font-medium'
                }`}
              >
                <Plus className="w-5 h-5 shrink-0" />
                <span className="truncate max-w-full">
                  {sidebarOpen ? 'Ajouter un produit' : 'Ajouter'}
                </span>
              </button>
              {[
                { id: 'merchant', label: t.navMerchant, icon: Store },
                { id: 'driver', label: t.navDriver, icon: Truck },
                {
                  id: 'messages',
                  label:
                    sidebarOpen && conversations.length > 0
                      ? `${t.navMessages} (${conversations.length})`
                      : t.navMessages,
                  icon: MessageSquare,
                },
                {
                  id: 'orders',
                  label:
                    sidebarOpen && myActiveOrdersCount > 0
                      ? `${t.navOrders} (${myActiveOrdersCount})`
                      : t.navOrders,
                  icon: ClipboardList,
                },
                ...(currentUser?.role === 'admin'
                  ? [{ id: 'admin', label: t.navAdmin, icon: Shield }]
                  : []),
              ].map((ws) => {
                const Icon = ws.icon;
                const active = activeSection === ws.id;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    onClick={() => {
                      if (ws.id === 'merchant') setMerchantTab('overview');
                      setActiveSection(ws.id as ActiveSection);
                    }}
                    title={ws.label}
                    className={`w-full rounded-xl transition-colors ${
                      sidebarOpen
                        ? 'px-3 py-2.5 flex items-center gap-4 text-[13px]'
                        : 'py-3 px-1 flex flex-col items-center justify-center gap-1 text-[10px]'
                    } ${
                      active
                        ? 'bg-[#F2F2F2] dark:bg-[#272727] font-semibold text-[#0F0F0F] dark:text-white'
                        : 'text-[#0F0F0F] dark:text-[#F1F1F1] hover:bg-[#F2F2F2]/70 dark:hover:bg-[#272727]/60'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" strokeWidth={active ? 2.2 : 1.75} />
                    <span className="truncate max-w-full">{ws.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Subscriptions / Top Shops */}
            {sidebarOpen && shops.length > 0 && (
              <>
                <div className="my-3 border-t border-neutral-200 dark:border-neutral-800" />
                <div className="space-y-1">
                  <p className="px-3 pb-1 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                    Boutiques
                  </p>
                  {shops.slice(0, 5).map((shop) => {
                    const active = activeSection === 'marketplace' && selectedShopFilter === shop.id;
                    return (
                      <button
                        key={shop.id}
                        type="button"
                        onClick={() => navigateFeed('all', active ? null : shop.id)}
                        className={`w-full px-3 py-2 rounded-xl flex items-center gap-3 text-[13px] text-left transition-colors ${
                          active
                            ? 'bg-[#F2F2F2] dark:bg-[#272727] font-semibold'
                            : 'hover:bg-[#F2F2F2]/70 dark:hover:bg-[#272727]/60'
                        }`}
                      >
                        <span className="w-6 h-6 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold">
                          {shop.logoUrl ? (
                            <img
                              src={shop.logoUrl.startsWith('/src/assets/') ? `.${shop.logoUrl}` : shop.logoUrl}
                              alt={shop.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            shop.name.charAt(0)
                          )}
                        </span>
                        <span className="truncate">{shop.name}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </aside>

          {/* Main Workspace Viewport */}
          <main className="flex-1 min-w-0 animate-ui-enter" key={activeSection}>
          {activeSection === 'onboarding' && (
            <OnboardingFlow
              language={language}
              initialStep={onboardingStep}
              currentUser={currentUser}
              authToken={authToken}
              onAuthenticated={handleAuthenticated}
              onShopAndProductCreated={() => {
                fetchMarketplace();
                showToast('Boutique et produit publiés avec succès !');
              }}
              onSkipToMarketplace={() => setActiveSection('marketplace')}
            />
          )}

          {activeSection === 'marketplace' && (
            <MarketplaceView
              language={language}
              currency={currency}
              categories={categories}
              shops={shops}
              products={products}
              reviews={reviews}
              favorites={favorites}
              compareIds={compareIds}
              currentUser={currentUser}
              authToken={authToken}
              externalSearch={globalSearch}
              onExternalSearchChange={setGlobalSearch}
              externalSalesFilter={feedFilter}
              onExternalSalesFilterChange={setFeedFilter}
              externalShopId={selectedShopFilter}
              onExternalShopIdChange={setSelectedShopFilter}
              onToggleFavorite={(id) => {
                const adding = !favorites.includes(id);
                setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
                showToast(adding ? 'Ajouté aux favoris' : 'Retiré des favoris');
              }}
              onToggleCompare={(id) => {
                setCompareIds((prev) => {
                  if (prev.includes(id)) return prev.filter((x) => x !== id);
                  if (prev.length >= 3) {
                    showToast('Maximum 3 produits comparables simultanément.');
                    return prev;
                  }
                  return [...prev, id];
                });
              }}
              onAddToCart={(product, qty, isWholesale) => handleAddToCart(product, qty, isWholesale)}
              onContactMerchant={handleContactMerchant}
              onOpenMerchantOnboarding={() => {
                setOnboardingStep(currentUser ? 2 : 1);
                setActiveSection('onboarding');
              }}
              onReviewAdded={() => {
                fetchMarketplace();
                showToast('Avis publié, merci pour votre retour.');
              }}
              onNotify={(msg) => showToast(msg)}
            />
          )}

          {activeSection === 'merchant' && (
            <MerchantWorkspace
              currentUser={currentUser}
              authToken={authToken}
              categories={categories}
              currency={currency}
              shops={shops}
              products={products}
              orders={orders}
              promos={promos}
              returns={returns}
              initialTab={merchantTab}
              tabSignal={merchantSignal}
              onRequireAuth={() => {
                setOnboardingStep(1);
                setActiveSection('onboarding');
              }}
              onRefreshMarketplace={() => fetchMarketplace()}
            />
          )}

          {activeSection === 'driver' && (
            <DriverWorkspace
              currentUser={currentUser}
              authToken={authToken}
              currency={currency}
              orders={orders}
              onRequireAuth={() => {
                setOnboardingStep(1);
                setActiveSection('onboarding');
              }}
              onRefreshMarketplace={() => fetchMarketplace()}
            />
          )}

          {activeSection === 'messages' && (
            <MessagingView
              currentUser={currentUser}
              authToken={authToken}
              currency={currency}
              conversations={conversations}
              products={products}
              activeConversationId={activeConvId}
              negotiateProduct={negotiateProd}
              onSelectConversation={(id) => setActiveConvId(id)}
              onAddNegotiatedToCart={(prod, price) => handleAddToCart(prod, 1, false, price, true)}
              onRequireAuth={() => {
                setOnboardingStep(1);
                setActiveSection('onboarding');
              }}
              onRefreshMarketplace={() => fetchMarketplace()}
            />
          )}

          {activeSection === 'orders' && (
            <OrdersAndProfileView
              currentUser={currentUser}
              authToken={authToken}
              currency={currency}
              orders={orders}
              returns={returns}
              onRequireAuth={() => {
                setOnboardingStep(1);
                setActiveSection('onboarding');
              }}
              onUserUpdated={(u) => {
                setCurrentUser(u);
                showToast('Profil enregistré.');
              }}
              onRefreshMarketplace={() => fetchMarketplace()}
            />
          )}

          {activeSection === 'admin' && (
            <AdminDashboard
              currentUser={currentUser}
              authToken={authToken}
              currency={currency}
              onRefreshMarketplace={() => fetchMarketplace()}
            />
          )}
          </main>
        </div>

        {/* Non-intrusive Feedback Toast */}
        {toast && (
          <div
            key={toast.id}
            role="status"
            aria-live="polite"
            className="animate-ui-enter fixed bottom-20 md:bottom-6 right-4 left-4 sm:left-auto sm:max-w-sm z-50 bg-[#0F0F0F] dark:bg-white text-white dark:text-[#0F0F0F] rounded-xl shadow-xl px-4 py-3 flex items-center justify-between gap-3 text-xs no-print"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-[#FF0000] shrink-0" />
              <span className="font-medium truncate">{toast.message}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction?.();
                    setToast(null);
                  }}
                  className="font-semibold underline text-[#3EA6FF] dark:text-[#065FD4] whitespace-nowrap"
                >
                  {toast.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Fermer la notification"
                className="opacity-70 hover:opacity-100 p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Shopping Bag & Checkout Slide-over */}
        <CartCheckoutModal
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          cart={cart}
          shops={shops}
          promos={promos}
          currency={currency}
          currentUser={currentUser}
          authToken={authToken}
          onUpdateQty={(productId, delta) =>
            setCart((prev) =>
              prev
                .map((item) => (item.product.id === productId ? { ...item, qty: item.qty + delta } : item))
                .filter((item) => item.qty > 0)
            )
          }
          onRemoveItem={(productId) => setCart((prev) => prev.filter((item) => item.product.id !== productId))}
          onClearCart={() => setCart([])}
          onOrdersCreated={(_orders, pts) => {
            if (currentUser) setCurrentUser({ ...currentUser, loyaltyPoints: pts });
            fetchMarketplace();
          }}
          onRequireAuth={() => {
            setOnboardingStep(1);
            setActiveSection('onboarding');
            showToast('Identifiez-vous pour finaliser votre commande.');
          }}
        />

        {/* Fixed Thumb-Zone Mobile Bottom Tab Bar */}
        <nav
          aria-label="Navigation mobile"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-[#0F0F0F]/95 backdrop-blur-md border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-5 items-center no-print"
        >
          {[
            { id: 'marketplace', label: t.navShops, icon: Home },
            { id: 'merchant', label: t.navMerchant, icon: Store },
            { id: 'driver', label: t.navDriver, icon: Truck },
            { id: 'messages', label: t.navMessages, icon: MessageSquare },
            { id: 'orders', label: t.navOrders, icon: ClipboardList },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id as ActiveSection)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                  active ? 'text-[#0F0F0F] dark:text-white font-semibold' : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.75} />
                <span className="text-[10px] leading-none truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </ErrorBoundary>
  );
}
