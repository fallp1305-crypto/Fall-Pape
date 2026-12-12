import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Bell, ClipboardList, LogOut, MessageSquare, Moon, Settings, ShoppingBag, Store, Sun, Truck, UserCheck, X } from 'lucide-react';
import { auth, persistProfileToFirestore, signOutFirebase, testFirestoreConnection } from './firebase';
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

export default function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [language, setLanguage] = useState<Language>('fr');
  const [currency, setCurrency] = useState<Currency>('XOF');

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authToken, setAuthToken] = useState<string>('');
  const [activeSection, setActiveSection] = useState<ActiveSection>('onboarding');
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
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [negotiateProd, setNegotiateProd] = useState<Product | null>(null);

  const [backendAvailable, setBackendAvailable] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const t = TRANSLATIONS[language];

  // Apply Dark Mode cleanly to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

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
      setCategories(data.categories || []);
      setShops(data.shops || []);
      setProducts(data.products || []);
      setPromos(data.promos || []);
      setReviews(data.reviews || []);
      setOrders(data.orders || []);
      setConversations(data.conversations || []);
      setNotifications(data.notifications || []);
      setReturns(data.returns || []);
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

  // Listen to Firebase Auth state changes (Google Sign-In persistence)
  useEffect(() => {
    if (!auth) return;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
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
  }, [backendAvailable, currentUser?.uid, fetchMarketplace]);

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
  };

  const handleAddToCart = (product: Product, qty: number, isWholesale: boolean, negotiatedPrice?: number) => {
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
    setCartOpen(true);
  };

  const handleContactMerchant = async (shop: Shop, product?: Product) => {
    if (!authToken || !currentUser) {
      setOnboardingStep(1);
      setActiveSection('onboarding');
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
      // Ignore if backend unavailable in static preview
    }
  };

  const unreadNotifs = notifications.filter((n) => !n.read).length;

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#FAF9F7] dark:bg-[#0B0F14] text-stone-900 dark:text-stone-100 pb-16 md:pb-0">
        {/* Strict 3-Zone Top Bar Contract */}
        <header className="md:sticky md:top-0 z-40 bg-white/95 dark:bg-[#141921]/95 backdrop-blur-md border-b border-stone-200 dark:border-stone-800 no-print">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-3 md:gap-8">
            {/* Zone 1: Single text wordmark */}
            <button
              type="button"
              onClick={() => setActiveSection('marketplace')}
              className="text-lg font-extrabold tracking-tight text-stone-900 dark:text-stone-100 whitespace-nowrap shrink-0"
            >
              COM.COMMERCE
            </button>

            {/* Zone 2: Clean single-line text nav links */}
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600 dark:text-stone-300">
              {[
                { id: 'marketplace', label: t.navShops },
                { id: 'merchant', label: t.navMerchant },
                { id: 'driver', label: t.navDriver },
                { id: 'messages', label: t.navMessages },
                { id: 'orders', label: t.navOrders },
              ].map((link) => (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => setActiveSection(link.id as ActiveSection)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    activeSection === link.id
                      ? 'border-[#0F766E] text-stone-900 dark:text-stone-100 font-semibold'
                      : 'border-transparent hover:text-stone-900 dark:hover:text-white'
                  }`}
                >
                  {link.label}
                </button>
              ))}
            </nav>

            {/* Zone 3: Primary CTA */}
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D655E] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Panier ({cart.reduce((s, c) => s + c.qty, 0)})</span>
              </button>
            </div>
          </div>
        </header>

        {/* Secondary Workspace Utility Bar */}
        <div className="bg-stone-100/70 dark:bg-[#0E131A] border-b border-stone-200 dark:border-stone-800/80 no-print">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-stone-500 dark:text-stone-400">
              <span>{language.toUpperCase()}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{currency}</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline">{darkMode ? 'Mode sombre' : 'Mode clair'}</span>
            </div>

            <div className="flex items-center gap-3 relative">
              {/* Notifications */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    setSettingsOpen(false);
                  }}
                  aria-label="Notifications"
                  className="p-1.5 rounded-lg hover:bg-stone-200/70 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300 inline-flex items-center gap-1"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifs > 0 && <span className="font-mono font-bold text-[#0F766E]">{unreadNotifs}</span>}
                </button>

                {notifOpen && (
                  <div className="fixed inset-x-3 top-28 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl shadow-lg p-3 z-50 space-y-2">
                    <div className="flex justify-between items-center pb-1 border-b border-stone-100 dark:border-stone-800">
                      <span className="font-bold">Notifications</span>
                      <button type="button" onClick={() => setNotifOpen(false)} className="text-stone-400">
                        Fermer
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-stone-500 py-3 text-center">Aucune notification</p>
                    ) : (
                      <div className="max-h-60 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800">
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
                                  setNotifications((prev) =>
                                    prev.map((item) => (item.id === n.id ? { ...item, read: true } : item))
                                  );
                                } catch {
                                  // Ignore network error
                                }
                              }
                            }}
                            className={`py-2 cursor-pointer ${n.read ? 'opacity-60' : 'font-medium'}`}
                          >
                            <p className="text-stone-900 dark:text-stone-100">{n.title}</p>
                            <p className="text-stone-500 text-[11px]">{n.body}</p>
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
                  onClick={() => {
                    setSettingsOpen((s) => !s);
                    setNotifOpen(false);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 font-medium transition-colors whitespace-nowrap shrink-0 ${
                    settingsOpen
                      ? 'bg-[#0F766E] text-white'
                      : 'hover:bg-stone-200/70 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Paramètres</span>
                </button>

                {settingsOpen && (
                  <div className="fixed inset-x-3 top-28 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 max-h-[75vh] overflow-y-auto bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl shadow-xl p-4 z-50 space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-stone-100 dark:border-stone-800">
                      <span className="text-sm font-bold text-stone-900 dark:text-stone-100">Paramètres</span>
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(false)}
                        className="p-1 rounded hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-400"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Langue */}
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-semibold text-stone-500 dark:text-stone-400">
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
                            className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition-colors ${
                              language === lang.id
                                ? 'border-[#0F766E] bg-teal-50/70 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-300'
                                : 'border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                            }`}
                          >
                            {lang.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Devise */}
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                        Devise affichée
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'XOF', label: 'FCFA' },
                          { id: 'EUR', label: 'EUR (€)' },
                          { id: 'USD', label: 'USD ($)' },
                        ].map((cur) => (
                          <button
                            key={cur.id}
                            type="button"
                            onClick={() => setCurrency(cur.id as Currency)}
                            className={`py-1.5 px-2 rounded-lg text-xs font-mono font-medium border transition-colors ${
                              currency === cur.id
                                ? 'border-[#0F766E] bg-teal-50/70 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-300'
                                : 'border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                            }`}
                          >
                            {cur.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Apparence */}
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                        Apparence
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDarkMode(false)}
                          className={`py-1.5 px-2.5 rounded-lg text-xs font-medium border inline-flex items-center justify-center gap-1.5 ${
                            !darkMode
                              ? 'border-[#0F766E] bg-teal-50/70 text-[#0F766E]'
                              : 'border-stone-200 dark:border-stone-700 text-stone-400'
                          }`}
                        >
                          <Sun className="w-3.5 h-3.5" />
                          <span>Mode clair</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDarkMode(true)}
                          className={`py-1.5 px-2.5 rounded-lg text-xs font-medium border inline-flex items-center justify-center gap-1.5 ${
                            darkMode
                              ? 'border-[#0F766E] bg-teal-950/40 text-teal-300'
                              : 'border-stone-200 dark:border-stone-700 text-stone-600'
                          }`}
                        >
                          <Moon className="w-3.5 h-3.5" />
                          <span>Mode sombre</span>
                        </button>
                      </div>
                    </div>

                    {/* Compte & Configuration */}
                    <div className="pt-2 border-t border-stone-100 dark:border-stone-800 space-y-1.5">
                      <span className="block text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                        Compte & Configuration
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setOnboardingStep(1);
                          setActiveSection('onboarding');
                          setSettingsOpen(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 text-xs text-stone-700 dark:text-stone-200"
                      >
                        Page 1 · Identité & Compte Google
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOnboardingStep(2);
                          setActiveSection('onboarding');
                          setSettingsOpen(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 text-xs text-stone-700 dark:text-stone-200"
                      >
                        Page 2 · Type de commerce & Produits
                      </button>
                      {currentUser && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSection('orders');
                              setSettingsOpen(false);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 text-xs text-stone-700 dark:text-stone-200"
                          >
                            Mon profil, fidélité & factures
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSettingsOpen(false);
                              handleLogout();
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-xs text-red-600"
                          >
                            Se déconnecter
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {currentUser?.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => setActiveSection('admin')}
                  className="font-semibold text-[#C2410C] dark:text-amber-400 hover:underline whitespace-nowrap"
                >
                  {t.navAdmin}
                </button>
              )}

              {currentUser ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveSection('orders')}
                    className="inline-flex items-center gap-1 font-medium text-stone-800 dark:text-stone-200 hover:underline whitespace-nowrap"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-[#0F766E]" />
                    <span>{currentUser.firstName}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    title="Déconnexion"
                    className="p-1 text-stone-500 hover:text-red-500"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setOnboardingStep(1);
                    setActiveSection('onboarding');
                  }}
                  className="font-semibold text-[#0F766E] dark:text-teal-400 hover:underline whitespace-nowrap"
                >
                  Inscription / Google
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Main Workspace Viewport */}
        <main className="flex-1">
          {activeSection === 'onboarding' && (
            <OnboardingFlow
              language={language}
              initialStep={onboardingStep}
              currentUser={currentUser}
              authToken={authToken}
              onAuthenticated={handleAuthenticated}
              onShopAndProductCreated={() => {
                fetchMarketplace();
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
              onToggleFavorite={(id) =>
                setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
              }
              onToggleCompare={(id) =>
                setCompareIds((prev) =>
                  prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev
                )
              }
              onAddToCart={handleAddToCart}
              onContactMerchant={handleContactMerchant}
              onOpenMerchantOnboarding={() => {
                setOnboardingStep(currentUser ? 2 : 1);
                setActiveSection('onboarding');
              }}
              onReviewAdded={() => fetchMarketplace()}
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
              onAddNegotiatedToCart={(prod, price) => handleAddToCart(prod, 1, false, price)}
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
              onUserUpdated={(u) => setCurrentUser(u)}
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

        {/* Clean Footer */}
        <footer className="border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-[#141921] py-8 mt-12 no-print">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-stone-500 dark:text-stone-400">
            <p className="font-semibold text-stone-800 dark:text-stone-200">
              COM.COMMERCE · Plateforme Commerciale Universelle
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={() => setActiveSection('onboarding')} className="hover:underline">
                Inscription & Pages 1–2
              </button>
              <button type="button" onClick={() => setActiveSection('merchant')} className="hover:underline">
                Espace Commerçant
              </button>
              <button type="button" onClick={() => setActiveSection('driver')} className="hover:underline">
                Espace Livreur
              </button>
              <span>Wave · Orange Money · Free Money · Carte · Livraison</span>
            </div>
          </div>
        </footer>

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
          }}
        />

        {/* Fixed Thumb-Zone Mobile Bottom Tab Bar */}
        <nav
          aria-label="Navigation mobile"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-[#141921]/95 backdrop-blur-md border-t border-stone-200 dark:border-stone-800 grid grid-cols-5 items-center no-print"
        >
          {[
            { id: 'marketplace', label: t.navShops, icon: Store },
            { id: 'merchant', label: t.navMerchant, icon: ShoppingBag },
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
                  active ? 'text-[#0F766E] dark:text-teal-400 font-semibold' : 'text-stone-500 dark:text-stone-400'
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
