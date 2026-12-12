import React, { useState } from 'react';
import { ArrowRight, Check, MapPin, ShieldCheck, Store, Truck, User } from 'lucide-react';
import { BUSINESS_CATEGORIES, type Language, type Product, type Shop, type UserProfile, type UserRole } from '../types';
import { persistProfileToFirestore, signInWithGoogle } from '../firebase';

interface OnboardingFlowProps {
  language: Language;
  initialStep?: 1 | 2;
  currentUser: UserProfile | null;
  onAuthenticated: (token: string, user: UserProfile) => void;
  onShopAndProductCreated: (shop: Shop, product?: Product) => void;
  onSkipToMarketplace: () => void;
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  language,
  initialStep = 1,
  currentUser,
  onAuthenticated,
  onShopAndProductCreated,
  onSkipToMarketplace,
}) => {
  const [page, setPage] = useState<1 | 2>(initialStep);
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
  const [role, setRole] = useState<UserRole>(currentUser?.role || 'client');
  const [lat, setLat] = useState(currentUser?.lat || 14.7167);
  const [lng, setLng] = useState(currentUser?.lng || -17.4677);
  const [driverVehicle, setDriverVehicle] = useState(currentUser?.driverVehicle || 'Moto Express');
  const [driverZone, setDriverZone] = useState(currentUser?.driverZone || 'Dakar Centre & Almadies');

  // Login / Reset state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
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

  const parseApiJson = async (resp: Response) => {
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(
        'Le serveur backend n’est pas disponible sur cet hébergement statique. Cliquez sur « Explorer la marketplace » pour parcourir les boutiques.'
      );
    }
    return resp.json();
  };

  const handleGoogleOnboarding = async () => {
    setError('');
    setLoading(true);
    try {
      const fbUser = await signInWithGoogle();
      const displayParts = (fbUser.displayName || '').trim().split(/\s+/);
      const resolvedFirst = firstName.trim() || displayParts[0] || 'Utilisateur';
      const resolvedLast = lastName.trim() || displayParts.slice(1).join(' ') || 'COM';

      const resp = await fetch('/api/auth/sync-firebase', {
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
      if (data.user.role === 'merchant' || data.user.role === 'driver') {
        setPage(2);
      } else {
        setPage(2);
      }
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
      const resp = await fetch('/api/auth/register', {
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
      const resp = await fetch('/api/auth/login', {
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
      const resp = await fetch('/api/auth/forgot-password', {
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
      const resp = await fetch('/api/auth/reset-password', {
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
    const activeToken = sessionToken;
    if (!activeToken && !currentUser) {
      onSkipToMarketplace();
      return;
    }
    setLoading(true);
    try {
      if (role === 'merchant' || shopName.trim()) {
        const shopResp = await fetch('/api/shops', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeToken}`,
          },
          body: JSON.stringify({
            name: shopName.trim() || `Boutique ${firstName || 'COM'}`,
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

        let createdProd: Product | undefined;
        if (prodName.trim()) {
          const prodResp = await fetch('/api/products', {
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
              imageUrl: './src/assets/images/product_featured_bundle_1797006196556.jpg',
            }),
          });
          const prodData = await parseApiJson(prodResp);
          if (prodResp.ok) createdProd = prodData.product;
        }
        onShopAndProductCreated(shopData.shop, createdProd);
      }

      if (activeToken) {
        const uResp = await fetch('/api/users/me', {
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
        const uData = await uResp.json();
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
      <div className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-2xl overflow-hidden">
        {/* Progress Header */}
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#0F766E] dark:text-teal-400">
              COM.COMMERCE · Configuration initiale
            </p>
            <h1 className="text-lg sm:text-2xl font-bold text-stone-900 dark:text-stone-100 mt-1">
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
                className={`min-h-[40px] px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  page === 1
                    ? 'bg-[#0F766E] text-white'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                }`}
              >
                Page 1 · Identité
              </button>
              <button
                type="button"
                onClick={() => setPage(2)}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  page === 2
                    ? 'bg-[#0F766E] text-white'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                }`}
              >
                Page 2 · Commerce
              </button>
            </div>
            <button
              type="button"
              onClick={onSkipToMarketplace}
              className="min-h-[40px] text-xs font-medium text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 underline whitespace-nowrap shrink-0"
            >
              Explorer la plateforme
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-8">
          {error && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-5 p-3.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 text-sm text-teal-800 dark:text-teal-300">
              {info}
            </div>
          )}

          {page === 1 ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Auth Mode & Google Account */}
              <div className="lg:col-span-5 space-y-6">
                <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-stone-800/80 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setAuthMode('register')}
                    className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      authMode === 'register'
                        ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-sm'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    Créer un compte
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      authMode === 'login'
                        ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-sm'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    Se connecter
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('forgot')}
                    className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      authMode === 'forgot'
                        ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-sm'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    Mot de passe
                  </button>
                </div>

                {/* Google Account Creation */}
                <div className="p-5 rounded-xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200 dark:border-stone-800 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
                    <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
                    <span>Compte Google recommandé</span>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                    Renseignez d’abord votre identité, téléphone et adresse ci-contre, puis liez votre compte Google en un clic pour synchroniser vos commandes et votre boutique.
                  </p>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGoogleOnboarding}
                    className="w-full py-2.5 px-4 rounded-lg bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-sm font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <span>Continuer / Créer avec Google</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Role Selector */}
                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Votre profil principal
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {[
                      { id: 'client', title: 'Client / Acheteur', desc: 'Rechercher, comparer, négocier et commander', icon: User },
                      { id: 'merchant', title: 'Commerçant / Commercial', desc: 'Créer votre boutique, publier vos produits et vendre', icon: Store },
                      { id: 'driver', title: 'Livreur', desc: 'Accepter les courses et livrer les commandes', icon: Truck },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const active = role === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setRole(opt.id as UserRole)}
                          className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                            active
                              ? 'border-[#0F766E] bg-teal-50/50 dark:bg-teal-950/30'
                              : 'border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-900/40'
                          }`}
                        >
                          <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${active ? 'text-[#0F766E]' : 'text-stone-500'}`} />
                          <div>
                            <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">{opt.title}</div>
                            <div className="text-xs text-stone-500 dark:text-stone-400">{opt.desc}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column: Identity / Login / Forgot Password Form */}
              <div className="lg:col-span-7">
                {authMode === 'register' && (
                  <form onSubmit={handleEmailRegister} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                          Prénom *
                        </label>
                        <input
                          required
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="Ex. Moussa"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                          Nom *
                        </label>
                        <input
                          required
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="Ex. Diop"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                          Numéro de téléphone *
                        </label>
                        <input
                          required
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+221 77 000 00 00"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                          Adresse e-mail
                        </label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="nom@exemple.com"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                          Adresse complète *
                        </label>
                        <input
                          required
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="Quartier, Rue, Point de repère"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                          Ville
                        </label>
                        <input
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="Dakar"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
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
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] dark:text-teal-400 hover:underline"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>Détecter ma position exacte</span>
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                        Mot de passe sécurisé (min. 6 caractères) *
                      </label>
                      <input
                        required
                        type="password"
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                      />
                    </div>

                    <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
                      <button
                        type="submit"
                        disabled={loading}
                        className="px-6 py-2.5 rounded-lg bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D655E] transition-colors inline-flex items-center gap-2 disabled:opacity-50"
                      >
                        <span>Enregistrer & Passer à la Page 2</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                )}

                {authMode === 'login' && (
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                        E-mail ou Numéro de téléphone
                      </label>
                      <input
                        required
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="nom@exemple.com ou +22177..."
                        className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                        Mot de passe
                      </label>
                      <input
                        required
                        type="password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-6 py-2.5 rounded-lg bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D655E] transition-colors"
                    >
                      Se connecter
                    </button>
                  </form>
                )}

                {authMode === 'forgot' && (
                  <div className="space-y-6">
                    <form onSubmit={handleRequestReset} className="space-y-3">
                      <label className="block text-xs font-medium text-stone-700 dark:text-stone-300">
                        E-mail ou Téléphone associé au compte
                      </label>
                      <div className="flex gap-2">
                        <input
                          required
                          value={resetIdentifier}
                          onChange={(e) => setResetIdentifier(e.target.value)}
                          placeholder="nom@exemple.com ou +22177..."
                          className="flex-1 px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-lg bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold whitespace-nowrap"
                        >
                          Envoyer code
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
                        className="w-full px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
                      />
                      <input
                        required
                        type="password"
                        minLength={6}
                        value={resetNewPassword}
                        onChange={(e) => setResetNewPassword(e.target.value)}
                        placeholder="Nouveau mot de passe (6+ car.)"
                        className="w-full px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
                      />
                      <button
                        type="submit"
                        className="px-5 py-2 rounded-lg bg-[#0F766E] text-white text-sm font-semibold"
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
                      className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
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
                      className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-2">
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
                            className={`min-h-[44px] px-3 py-2.5 rounded-lg border text-xs font-medium text-left transition-colors flex items-center justify-between gap-2 ${
                              selected
                                ? 'border-[#0F766E] bg-teal-50/60 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-300'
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
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-stone-200 dark:border-stone-800">
                      <div className="space-y-4">
                        <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                          Informations de votre boutique
                        </h3>
                        <div>
                          <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                            Nom de la boutique *
                          </label>
                          <input
                            required
                            value={shopName}
                            onChange={(e) => setShopName(e.target.value)}
                            placeholder="Ex. Maison Ndiaye Commerce"
                            className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                            Description de l’activité
                          </label>
                          <textarea
                            rows={2}
                            value={shopDesc}
                            onChange={(e) => setShopDesc(e.target.value)}
                            placeholder="Décrivez vos spécialités et conditions de livraison..."
                            className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                            Mode de vente
                          </label>
                          <select
                            value={salesMode}
                            onChange={(e) => setSalesMode(e.target.value as 'retail' | 'wholesale' | 'both')}
                            className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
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
                          <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                            Nom du produit
                          </label>
                          <input
                            value={prodName}
                            onChange={(e) => setProdName(e.target.value)}
                            placeholder="Ex. Sac de riz parfumé 25kg / Téléphone"
                            className="w-full px-3.5 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                              Prix détail (FCFA)
                            </label>
                            <input
                              type="number"
                              value={prodPrice}
                              onChange={(e) => setProdPrice(e.target.value)}
                              className="w-full px-3 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                              Prix gros (FCFA)
                            </label>
                            <input
                              type="number"
                              value={prodWholesalePrice}
                              onChange={(e) => setProdWholesalePrice(e.target.value)}
                              className="w-full px-3 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                              Stock initial
                            </label>
                            <input
                              type="number"
                              value={prodStock}
                              onChange={(e) => setProdStock(e.target.value)}
                              className="w-full px-3 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm tabular-nums"
                            />
                          </div>
                        </div>
                        <label className="inline-flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 py-1">
                          <input
                            type="checkbox"
                            checked={prodNegotiable}
                            onChange={(e) => setProdNegotiable(e.target.checked)}
                            className="rounded border-stone-300 text-[#0F766E]"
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
                  className="min-h-[44px] px-4 py-2.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-300"
                >
                  Retour à la Page 1
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] px-6 py-2.5 rounded-lg bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D655E] transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <span>Terminer & Accéder à COM.COMMERCE</span>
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
