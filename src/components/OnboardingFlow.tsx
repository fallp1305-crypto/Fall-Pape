import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Eye, EyeOff, ImagePlus, MapPin, ShieldCheck, Store, Truck, User } from 'lucide-react';
import { BUSINESS_CATEGORIES, type Language, type Product, type Shop, type UserProfile, type UserRole } from '../types';
import { persistProfileToFirestore, signInWithGoogle, syncProductToFirestore, syncShopToFirestore } from '../firebase';
import { apiFetch, safeJson } from '../utils/api';

interface OnboardingFlowProps {
  language: Language;
  initialStep?: 1 | 2;
  currentUser: UserProfile | null;
  authToken?: string;
  onAuthenticated: (token: string, user: UserProfile) => void;
  onShopAndProductCreated: (shop: Shop, product?: Product) => void;
  onSkipToMarketplace: () => void;
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  language,
  initialStep = 1,
  currentUser,
  authToken = '',
  onAuthenticated,
  onShopAndProductCreated,
  onSkipToMarketplace,
}) => {
  const [page, setPage] = useState<1 | 2>(initialStep);

  useEffect(() => {
    setPage(initialStep);
  }, [initialStep]);

  const [authMode, setAuthMode] = useState<'register' | 'login' | 'forgot'>('register');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Page 1: Identity & Google Account
  const [firstName, setFirstName] = useState(currentUser?.firstName || '');
  const [lastName, setLastName] = useState(currentUser?.lastName || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [address, setAddress] = useState(currentUser?.address || '');
  const [city, setCity] = useState(currentUser?.city || 'Dakar');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>(currentUser?.role || 'client');
  const [lat, setLat] = useState(currentUser?.lat || 14.7167);
  const [lng, setLng] = useState(currentUser?.lng || -17.4677);
  const [driverVehicle, setDriverVehicle] = useState(currentUser?.driverVehicle || 'Moto Express');
  const [driverZone, setDriverZone] = useState(currentUser?.driverZone || 'Dakar Centre & Almadies');

  // Login / Reset state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [codeSentPreview, setCodeSentPreview] = useState('');

  // Page 2: Business Type & Initial Products
  const [shopName, setShopName] = useState('');
  const [shopCategory, setShopCategory] = useState(BUSINESS_CATEGORIES[0].id);
  const [shopDesc, setShopDesc] = useState('');
  const [salesMode, setSalesMode] = useState<'retail' | 'wholesale' | 'both'>('both');
  const [prodName, setProdName] = useState('');
  const [prodPrice, setProdPrice] = useState('15000');
  const [prodWholesalePrice, setProdWholesalePrice] = useState('12000');
  const [prodStock, setProdStock] = useState('25');
  const [prodNegotiable, setProdNegotiable] = useState(true);
  const [prodImage, setProdImage] = useState('./src/assets/images/product_featured_bundle_1797006196556.jpg');

  const [sessionToken, setSessionToken] = useState('');

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setError('La géolocalisation n’est pas supportée par ce navigateur.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(5)));
        setLng(Number(pos.coords.longitude.toFixed(5)));
        setInfo('Position GPS capturée avec succès.');
      },
      () => setError('Impossible d’obtenir votre position GPS.')
    );
  };

  const handleProdPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProdImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const parseApiJson = (resp: Response) => safeJson<any>(resp);

  const handleGoogleOnboarding = async () => {
    setError('');
    setLoading(true);
    try {
      const fbUser = await signInWithGoogle();
      const displayParts = (fbUser.displayName || '').trim().split(/\s+/);
      const resolvedFirst = firstName.trim() || displayParts[0] || 'Utilisateur';
      const resolvedLast = lastName.trim() || displayParts.slice(1).join(' ') || 'COM';

      const resp = await apiFetch('/api/auth/sync-firebase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: fbUser.uid,
          firstName: resolvedFirst,
          lastName: resolvedLast,
          email: fbUser.email || email,
          phone,
          address,
          city,
          lat,
          lng,
          role,
          photoUrl: fbUser.photoURL || '',
          driverVehicle,
          driverZone,
          onboardingCompleted: role === 'client',
        }),
      });
      const data = await parseApiJson(resp);
      if (!resp.ok) throw new Error(data.error || 'Erreur de synchronisation Google.');

      await persistProfileToFirestore(data.user);
      setSessionToken(data.token);
      onAuthenticated(data.token, data.user);
      setPage(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec de la connexion Google.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const resp = await apiFetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName,
          lastName,
          email,
          phone,
          address,
          city,
          lat,
          lng,
          password,
          role,
          driverVehicle,
          driverZone,
          onboardingCompleted: false,
        }),
      });
      const data = await parseApiJson(resp);
      if (!resp.ok) throw new Error(data.error || 'Inscription impossible.');
      setSessionToken(data.token);
      onAuthenticated(data.token, data.user);
      setPage(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’inscription.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const resp = await apiFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: loginIdentifier, password: loginPassword }),
      });
      const data = await parseApiJson(resp);
      if (!resp.ok) throw new Error(data.error || 'Connexion échouée.');
      onAuthenticated(data.token, data.user);
      onSkipToMarketplace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    try {
      const resp = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: resetIdentifier }),
      });
      const data = await parseApiJson(resp);
      if (!resp.ok) throw new Error(data.error || 'Identifiant introuvable.');
      setCodeSentPreview(data.verificationCodePreview);
      setInfo('Code de réinitialisation généré. Saisissez-le ci-dessous.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const resp = await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: resetIdentifier,
          code: resetCode,
          newPassword: resetNewPassword,
        }),
      });
      const data = await parseApiJson(resp);
      if (!resp.ok) throw new Error(data.error || 'Réinitialisation échouée.');
      setInfo('Mot de passe mis à jour. Connectez-vous maintenant.');
      setAuthMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleCompletePage2 = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const activeToken = sessionToken || authToken;
    if (!activeToken && !currentUser) {
      onSkipToMarketplace();
      return;
    }
    setLoading(true);
    try {
      if (role === 'merchant' || shopName.trim()) {
        const shopResp = await apiFetch('/api/shops', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeToken}`,
          },
          body: JSON.stringify({
            name: shopName.trim() || `Boutique ${firstName || currentUser?.firstName || 'COM'}`,
            category: shopCategory,
            description: shopDesc.trim() || 'Boutique officielle sur COM.COMMERCE',
            city,
            address,
            lat,
            lng,
            salesMode,
            logoUrl: './src/assets/images/shop_food_market_1797006196230.jpg',
            bannerUrl: './src/assets/images/hero_marketplace_showcase_1797006195270.jpg',
          }),
        });
        const shopData = await parseApiJson(shopResp);
        if (!shopResp.ok) throw new Error(shopData.error || 'Création de boutique échouée.');
        await syncShopToFirestore(shopData.shop);

        let createdProd: Product | undefined;
        if (prodName.trim()) {
          const prodResp = await apiFetch('/api/products', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${activeToken}`,
            },
            body: JSON.stringify({
              shopId: shopData.shop.id,
              name: prodName.trim(),
              description: `Disponible chez ${shopData.shop.name}`,
              category: shopCategory,
              price: Number(prodPrice) || 10000,
              wholesalePrice: Number(prodWholesalePrice) || undefined,
              wholesaleMinQty: 5,
              stock: Number(prodStock) || 15,
              negotiable: prodNegotiable,
              imageUrl: prodImage || './src/assets/images/product_featured_bundle_1797006196556.jpg',
            }),
          });
          const prodData = await parseApiJson(prodResp);
          if (prodResp.ok) {
            createdProd = prodData.product;
            if (createdProd) await syncProductToFirestore(createdProd, shopData.shop);
          }
        }
        onShopAndProductCreated(shopData.shop, createdProd);
      }

      if (activeToken) {
        const uResp = await apiFetch('/api/users/me', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeToken}`,
          },
          body: JSON.stringify({
            onboardingCompleted: true,
            driverVehicle,
            driverZone,
          }),
        });
        const uData = await parseApiJson(uResp);
        if (uResp.ok) onAuthenticated(activeToken, uData.user);
      }

      onSkipToMarketplace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de finalisation.');
    } finally {
      setLoading(false);
    }
  };

  const catLabel = (cat: (typeof BUSINESS_CATEGORIES)[number]) =>
    language === 'en' ? cat.labelEn : language === 'wo' ? cat.labelWo : cat.labelFr;

  return (
    <section className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
      <div className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-2xl overflow-hidden shadow-xs">
        {/* Progress Bar */}
        <div className="h-1 w-full bg-stone-100 dark:bg-stone-800">
          <div
            className="h-full bg-[#0F766E] transition-all duration-300"
            style={{ width: page === 1 ? '50%' : '100%' }}
          />
        </div>

        {/* Progress Header */}
        <div className="px-4 sm:px-8 py-5 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#0F766E] dark:text-teal-400">
              COM.COMMERCE · Étape {page} sur 2
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100 mt-1 [text-wrap:balance]">
              {page === 1
                ? 'Page 1 — Identité, Coordonnées & Compte Google'
                : 'Page 2 — Votre Activité Commerciale & Produits'}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
            <div className="flex items-center gap-2 text-xs font-medium">
              <button
                type="button"
                onClick={() => setPage(1)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  page === 1
                    ? 'bg-[#0F766E] text-white'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700'
                }`}
              >
                Page 1 · Identité
              </button>
            </div>
            <button
              type="button"
              onClick={onSkipToMarketplace}
              className="min-h-[40px] px-3 text-xs font-semibold text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 underline whitespace-nowrap shrink-0"
            >
              Explorer la vitrine
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-8">
          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}
          {info && (
            <div className="mb-5 p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 text-sm text-teal-800 dark:text-teal-300">
              {info}
            </div>
          )}

          {page === 1 ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Auth Mode, Google Account & Role */}
              <div className="lg:col-span-5 space-y-6">
                <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-stone-800/80 rounded-xl">
                  {[
                    { id: 'register', label: 'Créer un compte' },
                    { id: 'login', label: 'Se connecter' },
                    { id: 'forgot', label: 'Mot de passe' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setAuthMode(tab.id as typeof authMode);
                        setError('');
                      }}
                      className={`flex-1 min-h-[38px] py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                        authMode === tab.id
                          ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                          : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Role Selector */}
                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Choisissez votre profil principal
                  </label>
                  <div className="grid grid-cols-1 gap-2.5">
                    {[
                      { id: 'client', title: 'Client / Acheteur', desc: 'Rechercher, comparer, négocier et commander', icon: User },
                      { id: 'merchant', title: 'Commerçant / Commercial', desc: 'Créer votre boutique, publier vos produits et vendre', icon: Store },
                      { id: 'driver', title: 'Livreur', desc: 'Accepter les courses et confirmer les livraisons', icon: Truck },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const active = role === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setRole(opt.id as UserRole)}
                          className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all duration-150 ${
                            active
                              ? 'border-[#0F766E] bg-teal-50/60 dark:bg-teal-950/30 shadow-xs'
                              : 'border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-900/40'
                          }`}
                        >
                          <div
                            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                              active
                                ? 'bg-[#0F766E] text-white'
                                : 'bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center justify-between gap-2">
                              <span>{opt.title}</span>
                              {active && <Check className="w-4 h-4 text-[#0F766E] shrink-0" />}
                            </div>
                            <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">{opt.desc}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Google Account Creation */}
                <div className="p-5 rounded-xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200 dark:border-stone-800 space-y-3.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
                    <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
                    <span>Connexion rapide avec Google</span>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                    Liez votre compte Google en un clic pour synchroniser vos commandes, messages et votre boutique sur tous vos appareils.
                  </p>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGoogleOnboarding}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-sm font-semibold hover:opacity-90 active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 disabled:opacity-50"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="currentColor"
                        d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81"
                      />
                    </svg>
                    <span>Continuer / Créer avec Google</span>
                  </button>
                </div>
              </div>

              {/* Right Column: Identity / Login / Forgot Password Form */}
              <div className="lg:col-span-7 bg-stone-50/50 dark:bg-stone-900/20 border border-stone-200/80 dark:border-stone-800/80 rounded-2xl p-5 sm:p-6">
                {authMode === 'register' && (
                  <form onSubmit={handleEmailRegister} className="space-y-4">
                    <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                      Vos coordonnées personnelles
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                          Prénom *
                        </label>
                        <input
                          required
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="Ex. Moussa"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                          Nom *
                        </label>
                        <input
                          required
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="Ex. Diop"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                          Numéro de téléphone *
                        </label>
                        <input
                          required
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+221 77 000 00 00"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                          Adresse e-mail
                        </label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="nom@exemple.com"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                          Adresse complète *
                        </label>
                        <input
                          required
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="Quartier, Rue, Point de repère"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                          Ville
                        </label>
                        <input
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="Dakar"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 py-1">
                      <span className="text-xs font-mono tabular-nums text-stone-500 dark:text-stone-400">
                        GPS : {lat}, {lng}
                      </span>
                      <button
                        type="button"
                        onClick={handleDetectLocation}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-teal-400 hover:underline"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>Détecter ma position exacte</span>
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                        Mot de passe sécurisé (min. 6 caractères) *
                      </label>
                      <div className="relative">
                        <input
                          required
                          type={showPassword ? 'text' : 'password'}
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-md text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D655E] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <span>{loading ? 'Création en cours…' : 'Enregistrer & Passer à la Page 2'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                )}

                {authMode === 'login' && (
                  <form onSubmit={handleLogin} className="space-y-4">
                    <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                      Accédez à votre espace
                    </h2>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                        E-mail ou Numéro de téléphone
                      </label>
                      <input
                        required
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="nom@exemple.com ou +22177..."
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                        Mot de passe
                      </label>
                      <div className="relative">
                        <input
                          required
                          type={showLoginPassword ? 'text' : 'password'}
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((v) => !v)}
                          aria-label={showLoginPassword ? 'Masquer' : 'Afficher'}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-md text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                        >
                          {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D655E] transition-colors disabled:opacity-50"
                    >
                      {loading ? 'Connexion…' : 'Se connecter'}
                    </button>
                  </form>
                )}

                {authMode === 'forgot' && (
                  <div className="space-y-6">
                    <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                      Réinitialiser votre mot de passe
                    </h2>
                    <form onSubmit={handleRequestReset} className="space-y-3">
                      <label className="block text-xs font-medium text-stone-700 dark:text-stone-300">
                        E-mail ou Téléphone associé au compte
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          required
                          value={resetIdentifier}
                          onChange={(e) => setResetIdentifier(e.target.value)}
                          placeholder="nom@exemple.com ou +22177..."
                          className="flex-1 min-h-[44px] px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100"
                        />
                        <button
                          type="submit"
                          className="min-h-[44px] px-4 py-2 rounded-lg bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold whitespace-nowrap"
                        >
                          Envoyer le code
                        </button>
                      </div>
                      {codeSentPreview && (
                        <p className="text-xs font-mono text-[#0F766E] dark:text-teal-400">
                          Code de vérification reçu : {codeSentPreview}
                        </p>
                      )}
                    </form>

                    <form onSubmit={handleConfirmReset} className="space-y-3 pt-4 border-t border-stone-200 dark:border-stone-800">
                      <input
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                        placeholder="Code à 6 chiffres"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100"
                      />
                      <input
                        required
                        type="password"
                        minLength={6}
                        value={resetNewPassword}
                        onChange={(e) => setResetNewPassword(e.target.value)}
                        placeholder="Nouveau mot de passe (6+ car.)"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100"
                      />
                      <button
                        type="submit"
                        className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold"
                      >
                        Réinitialiser le mot de passe
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* PAGE 2: Business Type & Products OR Driver Setup */
            <form onSubmit={handleCompletePage2} className="space-y-6">
              {role === 'driver' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                      Type de véhicule de livraison
                    </label>
                    <select
                      value={driverVehicle}
                      onChange={(e) => setDriverVehicle(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm text-stone-900 dark:text-stone-100"
                    >
                      <option value="Moto Express">Moto Express</option>
                      <option value="Vélo Cargo">Vélo Cargo</option>
                      <option value="Voiture Berline">Voiture Berline</option>
                      <option value="Utilitaire / Camionnette">Utilitaire / Camionnette</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                      Zone géographique couverte
                    </label>
                    <input
                      value={driverZone}
                      onChange={(e) => setDriverZone(e.target.value)}
                      placeholder="Ex. Dakar Plateau, Almadies, Pikine"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100"
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-2.5">
                      {role === 'merchant'
                        ? 'Quel type de commerce faites-vous ? *'
                        : 'Quelles catégories de produits recherchez-vous ou souhaitez-vous vendre ?'}
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                      {BUSINESS_CATEGORIES.map((cat) => {
                        const selected = shopCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setShopCategory(cat.id)}
                            className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-xs font-medium text-left transition-colors flex items-center justify-between gap-2 ${
                              selected
                                ? 'border-[#0F766E] bg-teal-50/70 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-300'
                                : 'border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-900'
                            }`}
                          >
                            <span className="truncate">{catLabel(cat)}</span>
                            {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {role === 'merchant' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-5 border-t border-stone-200 dark:border-stone-800">
                      <div className="space-y-4">
                        <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                          Informations de votre boutique
                        </h3>
                        <div>
                          <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
                            Nom de la boutique *
                          </label>
                          <input
                            required
                            value={shopName}
                            onChange={(e) => setShopName(e.target.value)}
                            placeholder="Ex. Maison Ndiaye Commerce"
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
                            Description de l’activité
                          </label>
                          <textarea
                            rows={2}
                            value={shopDesc}
                            onChange={(e) => setShopDesc(e.target.value)}
                            placeholder="Décrivez vos spécialités et conditions de livraison..."
                            className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
                            Mode de vente
                          </label>
                          <select
                            value={salesMode}
                            onChange={(e) => setSalesMode(e.target.value as 'retail' | 'wholesale' | 'both')}
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm text-stone-900 dark:text-stone-100"
                          >
                            <option value="both">Gros & Détail</option>
                            <option value="retail">Vente au détail uniquement</option>
                            <option value="wholesale">Grossiste uniquement</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-4">
                        <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                          Votre premier produit à vendre
                        </h3>
                        <div>
                          <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
                            Nom du produit
                          </label>
                          <input
                            value={prodName}
                            onChange={(e) => setProdName(e.target.value)}
                            placeholder="Ex. Sac de riz parfumé 25kg / Téléphone"
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm text-stone-900 dark:text-stone-100"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
                              Prix détail (FCFA)
                            </label>
                            <input
                              type="number"
                              value={prodPrice}
                              onChange={(e) => setProdPrice(e.target.value)}
                              className="w-full min-h-[44px] px-3 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm tabular-nums text-stone-900 dark:text-stone-100"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
                              Prix gros (FCFA)
                            </label>
                            <input
                              type="number"
                              value={prodWholesalePrice}
                              onChange={(e) => setProdWholesalePrice(e.target.value)}
                              className="w-full min-h-[44px] px-3 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm tabular-nums text-stone-900 dark:text-stone-100"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
                              Stock initial
                            </label>
                            <input
                              type="number"
                              value={prodStock}
                              onChange={(e) => setProdStock(e.target.value)}
                              className="w-full min-h-[44px] px-3 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-sm tabular-nums text-stone-900 dark:text-stone-100"
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <img
                            src={prodImage}
                            alt="Aperçu produit"
                            className="w-12 h-12 rounded-lg object-cover border border-stone-200 dark:border-stone-700 shrink-0"
                          />
                          <label className="min-h-[40px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium inline-flex items-center gap-2 hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer">
                            <ImagePlus className="w-4 h-4 text-[#0F766E]" />
                            <span>Choisir une photo du produit</span>
                            <input type="file" accept="image/*" onChange={handleProdPhotoUpload} className="hidden" />
                          </label>
                        </div>
                        <label className="inline-flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 py-1">
                          <input
                            type="checkbox"
                            checked={prodNegotiable}
                            onChange={(e) => setProdNegotiable(e.target.checked)}
                            className="w-4 h-4 rounded border-stone-300 text-[#0F766E]"
                          />
                          <span>Autoriser la négociation des prix par messagerie</span>
                        </label>
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="pt-4 border-t border-stone-200 dark:border-stone-800 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setPage(1)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
                >
                  Retour à la Page 1
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D655E] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <span>{loading ? 'Finalisation…' : 'Terminer & Accéder à COM.COMMERCE'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};
