import type { Currency, Language } from './types';

export const EXCHANGE_RATES: Record<Currency, number> = {
  XOF: 1,
  EUR: 0.00152,
  USD: 0.00165
};

export function formatMoney(amountXof: number, currency: Currency): string {
  const converted = amountXof * EXCHANGE_RATES[currency];
  if (currency === 'XOF') {
    return `${Math.round(converted).toLocaleString('fr-FR')} FCFA`;
  }
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2
  }).format(converted);
}

export function computeDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

export const TRANSLATIONS: Record<Language, Record<string, string>> = {
  fr: {
    navShops: 'Boutiques',
    navCatalog: 'Catalogue',
    navMerchant: 'Commerçant',
    navDriver: 'Livreur',
    navMessages: 'Messagerie',
    navOrders: 'Commandes',
    navAdmin: 'Admin',
    heroKicker: 'Plateforme commerciale universelle',
    heroTitle: 'Vendez, achetez et livrez sans frontières',
    heroSubtitle: 'Connectez boutiques locales, grossistes, clients et livreurs avec paiements mobiles intégrés, négociation directe et suivi temps réel.',
    ctaExplore: 'Explorer le catalogue',
    ctaOpenShop: 'Créer ma boutique',
    searchPlaceholder: 'Rechercher un produit, une boutique ou une catégorie…',
    nearMe: 'Proche de moi',
    allCategories: 'Toutes catégories',
    dealOfDay: 'Offres du jour',
    popularProducts: 'Produits populaires',
    verifiedShops: 'Boutiques vérifiées',
    addToCart: 'Ajouter au panier',
    compare: 'Comparer',
    negotiate: 'Négocier',
    wholesaleLabel: 'Tarif gros',
    retailLabel: 'Au détail',
    checkout: 'Finaliser la commande',
    cartTitle: 'Votre panier',
    emptyCart: 'Votre panier est actuellement vide.',
    onboardingTitle1: 'Identité & Compte Google',
    onboardingTitle2: 'Type de commerce & Produits'
  },
  en: {
    navShops: 'Shops',
    navCatalog: 'Catalog',
    navMerchant: 'Merchant',
    navDriver: 'Driver',
    navMessages: 'Messages',
    navOrders: 'Orders',
    navAdmin: 'Admin',
    heroKicker: 'Universal commerce platform',
    heroTitle: 'Sell, buy, and deliver everywhere',
    heroSubtitle: 'Connect local stores, wholesalers, shoppers, and drivers with mobile money payments, live negotiation, and real-time tracking.',
    ctaExplore: 'Browse catalog',
    ctaOpenShop: 'Open my store',
    searchPlaceholder: 'Search products, shops, or business types…',
    nearMe: 'Near me',
    allCategories: 'All categories',
    dealOfDay: 'Deals of the day',
    popularProducts: 'Most popular',
    verifiedShops: 'Verified shops',
    addToCart: 'Add to cart',
    compare: 'Compare',
    negotiate: 'Negotiate',
    wholesaleLabel: 'Wholesale',
    retailLabel: 'Retail',
    checkout: 'Complete order',
    cartTitle: 'Your bag',
    emptyCart: 'Your shopping bag is currently empty.',
    onboardingTitle1: 'Identity & Google Account',
    onboardingTitle2: 'Business Type & Products'
  },
  wo: {
    navShops: 'Bitig yi',
    navCatalog: 'Marsandiis',
    navMerchant: 'Jaaykat',
    navDriver: 'Yóbbukat',
    navMessages: 'Bataaxal',
    navOrders: 'Komand yi',
    navAdmin: 'Njiit',
    heroKicker: 'Marxe bu mag bi ci internet',
    heroTitle: 'Jaay, jënd te yóbbu ci jàmm',
    heroSubtitle: 'Lëkkaleel bitig yi, jëndkat yi ak yóbbukat yi ak fay ci Wave, Orange Money walla Free Money.',
    ctaExplore: 'Seet marsandiis yi',
    ctaOpenShop: 'Ubbi sama bitig',
    searchPlaceholder: 'Seet marsandiis walla bitig…',
    nearMe: 'Li ma jege',
    allCategories: 'Xeet yépp',
    dealOfDay: 'Njàgg mu bees bi',
    popularProducts: 'Yi gën a siiw',
    verifiedShops: 'Bitig yu wóor',
    addToCart: 'Dugal ci saak bi',
    compare: 'Méngale',
    negotiate: 'Waxtaan njëg',
    wholesaleLabel: 'Jënd bu mag',
    retailLabel: 'Tuuti-tuuti',
    checkout: 'Fay komand bi',
    cartTitle: 'Sa saak',
    emptyCart: 'Sa saak dafa wëy.',
    onboardingTitle1: 'Sa tur ak sa Google',
    onboardingTitle2: 'Sa xeetu jaay ak marsandiis'
  }
};
