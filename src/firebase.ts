import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, type Auth } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  Currency,
  DeliveryMode,
  NotificationItem,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  PromoCode,
  ReportItem,
  ReturnRequest,
  Review,
  Shop,
  UserProfile,
} from './types';

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let auth: Auth | null = null;
let googleProvider: GoogleAuthProvider | null = null;

try {
  app = initializeApp(firebaseConfig);
  db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  auth = getAuth(app);
  googleProvider = new GoogleAuthProvider();
} catch (err) {
  console.warn('Firebase initialization skipped:', err);
}

export { db, auth, googleProvider };

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function isValidDocId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed.slice(0, maxLen);
}

function clampUrl(val: unknown, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.length > 512) return fallback;
  return trimmed;
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

function hasVerifiedSession(): boolean {
  return Boolean(db && auth?.currentUser && auth.currentUser.emailVerified);
}

export async function testFirestoreConnection(): Promise<void> {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'publicProfiles', 'healthcheck'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Mode hors ligne : vérification Firestore différée.');
    }
  }
}

export async function signInWithGoogle() {
  if (!auth || !googleProvider) {
    throw new Error('Authentification Google indisponible sur cet environnement.');
  }
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase() {
  if (!auth) return;
  await signOut(auth);
}

export async function persistProfileToFirestore(profile: UserProfile) {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== profile.uid || !auth.currentUser.emailVerified) return;
  if (!isValidDocId(profile.uid)) return;
  const userRef = doc(db, 'users', profile.uid);
  const publicRef = doc(db, 'publicProfiles', profile.uid);
  const safeRole = profile.role === 'admin' ? 'client' : profile.role;
  const safePhoto = clampUrl(profile.photoUrl, '');
  try {
    const existingUser = await getDoc(userRef);
    if (!existingUser.exists()) {
      await setDoc(userRef, {
        uid: profile.uid,
        firstName: clampStr(profile.firstName, 80, 'Utilisateur'),
        lastName: clampStr(profile.lastName, 80, 'COM'),
        email: clampStr(profile.email, 160),
        phone: clampStr(profile.phone, 32),
        address: clampStr(profile.address, 240),
        city: clampStr(profile.city, 80, 'Dakar'),
        lat: Number.isFinite(profile.lat) ? profile.lat : 14.7167,
        lng: Number.isFinite(profile.lng) ? profile.lng : -17.4677,
        role: safeRole,
        photoUrl: safePhoto,
        loyaltyPoints: 0,
        status: 'active',
        onboardingCompleted: Boolean(profile.onboardingCompleted),
        preferredLanguage: profile.preferredLanguage || 'fr',
        preferredCurrency: profile.preferredCurrency || 'XOF',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        firstName: clampStr(profile.firstName, 80, 'Utilisateur'),
        lastName: clampStr(profile.lastName, 80, 'COM'),
        phone: clampStr(profile.phone, 32),
        address: clampStr(profile.address, 240),
        city: clampStr(profile.city, 80, 'Dakar'),
        lat: Number.isFinite(profile.lat) ? profile.lat : 14.7167,
        lng: Number.isFinite(profile.lng) ? profile.lng : -17.4677,
        role: safeRole,
        photoUrl: safePhoto,
        onboardingCompleted: Boolean(profile.onboardingCompleted),
        preferredLanguage: profile.preferredLanguage || 'fr',
        preferredCurrency: profile.preferredCurrency || 'XOF',
        updatedAt: serverTimestamp(),
      });
    }

    const existingPublic = await getDoc(publicRef);
    if (!existingPublic.exists()) {
      await setDoc(publicRef, {
        uid: profile.uid,
        displayName: clampStr(`${profile.firstName} ${profile.lastName}`, 120, 'Utilisateur COM'),
        photoUrl: safePhoto,
        role: safeRole,
        city: clampStr(profile.city, 80, 'Dakar'),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(publicRef, {
        displayName: clampStr(`${profile.firstName} ${profile.lastName}`, 120, 'Utilisateur COM'),
        photoUrl: safePhoto,
        role: safeRole,
        city: clampStr(profile.city, 80, 'Dakar'),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.warn('Firestore profile sync note:', error);
  }
}

export async function syncShopToFirestore(shop: Shop): Promise<boolean> {
  if (!hasVerifiedSession() || !db || !auth?.currentUser) return false;
  if (shop.ownerId !== auth.currentUser.uid || !isValidDocId(shop.id)) return false;

  const shopRef = doc(db, 'shops', shop.id);
  const safeLogo = clampUrl(shop.logoUrl, './src/assets/images/shop_food_market_1797006196230.jpg');
  const safeBanner = clampUrl(shop.bannerUrl, './src/assets/images/hero_marketplace_showcase_1797006195270.jpg');
  const safeName = clampStr(shop.name, 120, 'Boutique COM');
  const safeCategory = clampStr(shop.category, 80, 'alimentation');
  const safeCity = clampStr(shop.city, 80, 'Dakar');

  try {
    const existing = await getDoc(shopRef);
    if (!existing.exists()) {
      await setDoc(shopRef, {
        id: shop.id,
        ownerId: auth.currentUser.uid,
        name: safeName.length >= 2 ? safeName : 'Boutique COM',
        category: safeCategory.length >= 2 ? safeCategory : 'alimentation',
        description: clampStr(shop.description, 1000),
        logoUrl: safeLogo,
        bannerUrl: safeBanner,
        city: safeCity.length >= 2 ? safeCity : 'Dakar',
        address: clampStr(shop.address, 240),
        lat: Number.isFinite(shop.lat) ? shop.lat : 14.7167,
        lng: Number.isFinite(shop.lng) ? shop.lng : -17.4677,
        isVerified: false,
        isSponsored: false,
        salesMode: shop.salesMode === 'wholesale' || shop.salesMode === 'both' ? shop.salesMode : 'retail',
        rating: Number.isFinite(shop.rating) ? shop.rating : 5,
        reviewCount: Number.isFinite(shop.reviewCount) ? shop.reviewCount : 0,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(shopRef, {
        name: safeName.length >= 2 ? safeName : 'Boutique COM',
        category: safeCategory.length >= 2 ? safeCategory : 'alimentation',
        description: clampStr(shop.description, 1000),
        logoUrl: safeLogo,
        bannerUrl: safeBanner,
        city: safeCity.length >= 2 ? safeCity : 'Dakar',
        address: clampStr(shop.address, 240),
        lat: Number.isFinite(shop.lat) ? shop.lat : 14.7167,
        lng: Number.isFinite(shop.lng) ? shop.lng : -17.4677,
        salesMode: shop.salesMode === 'wholesale' || shop.salesMode === 'both' ? shop.salesMode : 'retail',
        isSponsored: Boolean(shop.isSponsored),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    console.warn('Firestore shop sync note:', error);
    return false;
  }
}

export async function syncProductToFirestore(product: Product, shop?: Shop): Promise<boolean> {
  if (!hasVerifiedSession() || !db || !auth?.currentUser) return false;
  if (product.ownerId !== auth.currentUser.uid || !isValidDocId(product.id) || !isValidDocId(product.shopId)) {
    return false;
  }

  try {
    const shopRef = doc(db, 'shops', product.shopId);
    const shopSnap = await getDoc(shopRef);
    if (!shopSnap.exists()) {
      if (!shop) return false;
      const shopOk = await syncShopToFirestore(shop);
      if (!shopOk) return false;
    }

    const prodRef = doc(db, 'products', product.id);
    const safeName = clampStr(product.name, 140, 'Produit');
    const safeCategory = clampStr(product.category, 80, 'alimentation');
    const safeImage = clampUrl(product.imageUrl, './src/assets/images/product_featured_bundle_1797006196556.jpg');
    const safeVideo = clampUrl(product.videoUrl, '');
    const safeCurrency: Currency =
      product.currency === 'EUR' || product.currency === 'USD' ? product.currency : 'XOF';
    const existing = await getDoc(prodRef);

    if (!existing.exists()) {
      const payload: Record<string, unknown> = {
        id: product.id,
        shopId: product.shopId,
        ownerId: auth.currentUser.uid,
        name: safeName.length >= 2 ? safeName : 'Produit',
        description: clampStr(product.description, 1500),
        category: safeCategory.length >= 2 ? safeCategory : 'alimentation',
        price: Number.isFinite(product.price) && product.price >= 0 ? product.price : 0,
        currency: safeCurrency,
        stock: Number.isFinite(product.stock) && product.stock >= 0 ? Math.floor(product.stock) : 0,
        imageUrl: safeImage,
        videoUrl: safeVideo,
        negotiable: Boolean(product.negotiable),
        isDealOfDay: Boolean(product.isDealOfDay),
        salesCount: Number.isFinite(product.salesCount) ? product.salesCount : 0,
        rating: Number.isFinite(product.rating) ? product.rating : 5,
        reviewCount: Number.isFinite(product.reviewCount) ? product.reviewCount : 0,
        status: product.status === 'archived' ? 'archived' : 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (typeof product.promoPrice === 'number' && Number.isFinite(product.promoPrice) && product.promoPrice > 0) {
        payload.promoPrice = product.promoPrice;
      }
      if (
        typeof product.wholesalePrice === 'number' &&
        Number.isFinite(product.wholesalePrice) &&
        product.wholesalePrice > 0
      ) {
        payload.wholesalePrice = product.wholesalePrice;
      }
      if (
        typeof product.wholesaleMinQty === 'number' &&
        Number.isFinite(product.wholesaleMinQty) &&
        product.wholesaleMinQty >= 1
      ) {
        payload.wholesaleMinQty = Math.floor(product.wholesaleMinQty);
      }
      await setDoc(prodRef, payload);
    } else {
      await updateDoc(prodRef, {
        name: safeName.length >= 2 ? safeName : 'Produit',
        description: clampStr(product.description, 1500),
        category: safeCategory.length >= 2 ? safeCategory : 'alimentation',
        price: Number.isFinite(product.price) && product.price >= 0 ? product.price : 0,
        promoPrice:
          typeof product.promoPrice === 'number' && Number.isFinite(product.promoPrice) && product.promoPrice > 0
            ? product.promoPrice
            : deleteField(),
        wholesalePrice:
          typeof product.wholesalePrice === 'number' &&
          Number.isFinite(product.wholesalePrice) &&
          product.wholesalePrice > 0
            ? product.wholesalePrice
            : deleteField(),
        wholesaleMinQty:
          typeof product.wholesaleMinQty === 'number' &&
          Number.isFinite(product.wholesaleMinQty) &&
          product.wholesaleMinQty >= 1
            ? Math.floor(product.wholesaleMinQty)
            : deleteField(),
        currency: safeCurrency,
        stock: Number.isFinite(product.stock) && product.stock >= 0 ? Math.floor(product.stock) : 0,
        imageUrl: safeImage,
        videoUrl: safeVideo,
        negotiable: Boolean(product.negotiable),
        isDealOfDay: Boolean(product.isDealOfDay),
        status: product.status === 'archived' ? 'archived' : 'active',
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    console.warn('Firestore product sync note:', error);
    return false;
  }
}

export async function deleteProductFromFirestore(productId: string): Promise<void> {
  if (!hasVerifiedSession() || !db || !isValidDocId(productId)) return;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    console.warn('Firestore product delete note:', error);
  }
}

export async function syncOrderToFirestore(order: Order): Promise<void> {
  if (!hasVerifiedSession() || !db || !auth?.currentUser) return;
  if (order.clientId !== auth.currentUser.uid || !isValidDocId(order.id) || !isValidDocId(order.shopId)) return;

  try {
    const shopSnap = await getDoc(doc(db, 'shops', order.shopId));
    if (!shopSnap.exists()) return;

    const itemsSummary = clampStr(
      order.items.map((i) => `${i.qty}x ${i.name} (${i.unitPrice})`).join(' | '),
      1000
    );

    await setDoc(doc(db, 'orders', order.id), {
      id: order.id,
      clientId: auth.currentUser.uid,
      merchantId: order.merchantId,
      shopId: order.shopId,
      totalAmount: Math.max(0, Number(order.totalAmount) || 0),
      deliveryFee: Math.max(0, Number(order.deliveryFee) || 0),
      discountAmount: Math.max(0, Number(order.discountAmount) || 0),
      currency: order.currency === 'EUR' || order.currency === 'USD' ? order.currency : 'XOF',
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      deliveryMode: order.deliveryMode,
      deliveryAddress: clampStr(order.deliveryAddress, 240),
      deliveryCode: clampStr(order.deliveryCode, 16),
      status: 'pending',
      invoiceNumber: clampStr(order.invoiceNumber, 64, order.id),
      itemsSummary,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Firestore order sync note:', error);
  }
}

export async function syncOrderStatusInFirestore(
  orderId: string,
  patch: { status: OrderStatus; paymentStatus?: 'pending' | 'paid' | 'refunded'; driverId?: string }
): Promise<void> {
  if (!hasVerifiedSession() || !db || !isValidDocId(orderId)) return;
  try {
    const orderRef = doc(db, 'orders', orderId);
    const snap = await getDoc(orderRef);
    if (!snap.exists()) return;
    const updatePayload: Record<string, unknown> = {
      status: patch.status,
      updatedAt: serverTimestamp(),
    };
    if (patch.paymentStatus) updatePayload.paymentStatus = patch.paymentStatus;
    if (patch.driverId && isValidDocId(patch.driverId)) updatePayload.driverId = patch.driverId;
    await updateDoc(orderRef, updatePayload);
  } catch (error) {
    console.warn('Firestore order status sync note:', error);
  }
}

export async function syncReviewToFirestore(review: Review): Promise<void> {
  if (!hasVerifiedSession() || !db || !auth?.currentUser) return;
  if (review.clientId !== auth.currentUser.uid || !isValidDocId(review.id) || !isValidDocId(review.productId)) {
    return;
  }
  try {
    const prodSnap = await getDoc(doc(db, 'products', review.productId));
    if (!prodSnap.exists()) return;
    await setDoc(doc(db, 'reviews', review.id), {
      id: review.id,
      productId: review.productId,
      shopId: review.shopId,
      clientId: auth.currentUser.uid,
      authorName: clampStr(review.authorName, 80, 'Client'),
      rating: Math.min(5, Math.max(1, Math.round(review.rating))),
      comment: clampStr(review.comment, 800),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Firestore review sync note:', error);
  }
}

export async function syncPromoToFirestore(promo: PromoCode): Promise<void> {
  if (!hasVerifiedSession() || !db || !auth?.currentUser) return;
  if (promo.ownerId !== auth.currentUser.uid || !isValidDocId(promo.id)) return;
  try {
    const payload: Record<string, unknown> = {
      id: promo.id,
      code: clampStr(promo.code, 32),
      ownerId: auth.currentUser.uid,
      discountPercent: Math.min(90, Math.max(1, Math.round(promo.discountPercent))),
      active: Boolean(promo.active),
      createdAt: serverTimestamp(),
    };
    if (promo.shopId && isValidDocId(promo.shopId)) {
      payload.shopId = promo.shopId;
    }
    await setDoc(doc(db, 'promos', promo.id), payload);
  } catch (error) {
    console.warn('Firestore promo sync note:', error);
  }
}

export async function markNotificationReadInFirestore(notifId: string): Promise<void> {
  if (!hasVerifiedSession() || !db || !isValidDocId(notifId)) return;
  try {
    const ref = doc(db, 'notifications', notifId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, { read: true });
  } catch (error) {
    console.warn('Firestore notification sync note:', error);
  }
}

export async function syncReportToFirestore(report: ReportItem): Promise<void> {
  if (!hasVerifiedSession() || !db || !auth?.currentUser) return;
  if (report.reporterId !== auth.currentUser.uid || !isValidDocId(report.id) || !isValidDocId(report.targetId)) {
    return;
  }
  try {
    await setDoc(doc(db, 'reports', report.id), {
      id: report.id,
      reporterId: auth.currentUser.uid,
      targetId: report.targetId,
      targetType: report.targetType,
      reason: clampStr(report.reason, 500, 'Signalement'),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Firestore report sync note:', error);
  }
}

export async function syncReturnToFirestore(ret: ReturnRequest): Promise<void> {
  if (!hasVerifiedSession() || !db || !auth?.currentUser) return;
  if (ret.clientId !== auth.currentUser.uid || !isValidDocId(ret.id) || !isValidDocId(ret.orderId)) return;
  try {
    const orderSnap = await getDoc(doc(db, 'orders', ret.orderId));
    if (!orderSnap.exists()) return;
    await setDoc(doc(db, 'returns', ret.id), {
      id: ret.id,
      orderId: ret.orderId,
      clientId: auth.currentUser.uid,
      merchantId: ret.merchantId,
      reason: clampStr(ret.reason, 500, 'Retour produit'),
      status: 'requested',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Firestore return sync note:', error);
  }
}

export async function syncReturnStatusInFirestore(
  retId: string,
  status: 'approved' | 'refunded' | 'rejected'
): Promise<void> {
  if (!hasVerifiedSession() || !db || !isValidDocId(retId)) return;
  try {
    const ref = doc(db, 'returns', retId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Firestore return status sync note:', error);
  }
}

export function subscribeToPublicMarketplace(handlers: {
  onShops: (shops: Shop[]) => void;
  onProducts: (products: Product[]) => void;
  onReviews: (reviews: Review[]) => void;
  onPromos: (promos: PromoCode[]) => void;
}): () => void {
  if (!db) return () => {};

  const unsubs: (() => void)[] = [];

  const shopsQuery = query(collection(db, 'shops'), where('status', '==', 'active'), limit(50));
  unsubs.push(
    onSnapshot(
      shopsQuery,
      (snap) => {
        const list: Shop[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            ownerId: String(data.ownerId || ''),
            name: String(data.name || ''),
            category: String(data.category || 'alimentation'),
            description: String(data.description || ''),
            logoUrl: String(data.logoUrl || ''),
            bannerUrl: String(data.bannerUrl || ''),
            city: String(data.city || 'Dakar'),
            address: String(data.address || ''),
            lat: typeof data.lat === 'number' ? data.lat : 14.7167,
            lng: typeof data.lng === 'number' ? data.lng : -17.4677,
            isVerified: Boolean(data.isVerified),
            isSponsored: Boolean(data.isSponsored),
            salesMode: data.salesMode === 'wholesale' || data.salesMode === 'both' ? data.salesMode : 'retail',
            rating: typeof data.rating === 'number' ? data.rating : 5,
            reviewCount: typeof data.reviewCount === 'number' ? data.reviewCount : 0,
            status: data.status === 'suspended' ? 'suspended' : 'active',
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        });
        handlers.onShops(list);
      },
      (err) => {
        console.warn('Firestore shops listener note:', err.message);
      }
    )
  );

  const productsQuery = query(collection(db, 'products'), where('status', '==', 'active'), limit(100));
  unsubs.push(
    onSnapshot(
      productsQuery,
      (snap) => {
        const list: Product[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            shopId: String(data.shopId || ''),
            ownerId: String(data.ownerId || ''),
            name: String(data.name || ''),
            description: String(data.description || ''),
            category: String(data.category || 'alimentation'),
            price: typeof data.price === 'number' ? data.price : 0,
            promoPrice: typeof data.promoPrice === 'number' ? data.promoPrice : undefined,
            wholesalePrice: typeof data.wholesalePrice === 'number' ? data.wholesalePrice : undefined,
            wholesaleMinQty: typeof data.wholesaleMinQty === 'number' ? data.wholesaleMinQty : undefined,
            currency: (data.currency === 'EUR' || data.currency === 'USD' ? data.currency : 'XOF') as Currency,
            stock: typeof data.stock === 'number' ? data.stock : 0,
            imageUrl: String(data.imageUrl || ''),
            videoUrl: typeof data.videoUrl === 'string' ? data.videoUrl : '',
            negotiable: Boolean(data.negotiable),
            isDealOfDay: Boolean(data.isDealOfDay),
            salesCount: typeof data.salesCount === 'number' ? data.salesCount : 0,
            rating: typeof data.rating === 'number' ? data.rating : 5,
            reviewCount: typeof data.reviewCount === 'number' ? data.reviewCount : 0,
            status: data.status === 'archived' ? 'archived' : 'active',
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
        });
        handlers.onProducts(list);
      },
      (err) => {
        console.warn('Firestore products listener note:', err.message);
      }
    )
  );

  const reviewsQuery = query(collection(db, 'reviews'), where('rating', '>=', 1), limit(100));
  unsubs.push(
    onSnapshot(
      reviewsQuery,
      (snap) => {
        const list: Review[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            productId: String(data.productId || ''),
            shopId: String(data.shopId || ''),
            clientId: String(data.clientId || ''),
            authorName: String(data.authorName || 'Client'),
            rating: typeof data.rating === 'number' ? data.rating : 5,
            comment: String(data.comment || ''),
            createdAt: tsToIso(data.createdAt),
          };
        });
        handlers.onReviews(list);
      },
      (err) => {
        console.warn('Firestore reviews listener note:', err.message);
      }
    )
  );

  const promosQuery = query(collection(db, 'promos'), where('active', '==', true), limit(50));
  unsubs.push(
    onSnapshot(
      promosQuery,
      (snap) => {
        const list: PromoCode[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            code: String(data.code || ''),
            ownerId: String(data.ownerId || ''),
            shopId: typeof data.shopId === 'string' ? data.shopId : undefined,
            discountPercent: typeof data.discountPercent === 'number' ? data.discountPercent : 10,
            active: Boolean(data.active),
            createdAt: tsToIso(data.createdAt),
          };
        });
        handlers.onPromos(list);
      },
      (err) => {
        console.warn('Firestore promos listener note:', err.message);
      }
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

function mapFirestoreOrder(d: { id: string; data: () => Record<string, any> }): Order {
  const data = d.data();
  const summary = typeof data.itemsSummary === 'string' ? data.itemsSummary : '';
  const parsedItems = summary
    ? summary.split('|').map((part, idx) => {
        const clean = part.trim();
        const match = clean.match(/^(\d+)x\s+(.+?)\s*\((\d+(?:\.\d+)?)\)$/);
        return {
          productId: `fs_${d.id}_${idx}`,
          name: match ? match[2] : clean,
          qty: match ? Number(match[1]) : 1,
          unitPrice: match ? Number(match[3]) : Number(data.totalAmount || 0),
          isWholesale: false,
          imageUrl: './src/assets/images/product_featured_bundle_1797006196556.jpg',
        };
      })
    : [];

  return {
    id: String(data.id || d.id),
    clientId: String(data.clientId || ''),
    clientName: 'Client',
    clientPhone: '',
    merchantId: String(data.merchantId || ''),
    shopId: String(data.shopId || ''),
    shopName: 'Boutique',
    driverId: typeof data.driverId === 'string' ? data.driverId : undefined,
    items: parsedItems,
    subtotal: Math.max(0, Number(data.totalAmount || 0) - Number(data.deliveryFee || 0)),
    deliveryFee: Number(data.deliveryFee || 0),
    discountAmount: Number(data.discountAmount || 0),
    totalAmount: Number(data.totalAmount || 0),
    currency: (data.currency === 'EUR' || data.currency === 'USD' ? data.currency : 'XOF') as Currency,
    paymentMethod: (data.paymentMethod || 'wave') as PaymentMethod,
    paymentStatus: (data.paymentStatus || 'pending') as Order['paymentStatus'],
    deliveryMode: (data.deliveryMode || 'home') as DeliveryMode,
    deliveryAddress: String(data.deliveryAddress || ''),
    deliveryCity: 'Dakar',
    deliveryCode: String(data.deliveryCode || ''),
    status: (data.status || 'pending') as OrderStatus,
    invoiceNumber: String(data.invoiceNumber || d.id),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function subscribeToUserFirestoreData(
  uid: string,
  handlers: {
    onOrders: (orders: Order[]) => void;
    onNotifications: (notifs: NotificationItem[]) => void;
    onReturns: (returns: ReturnRequest[]) => void;
  }
): () => void {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== uid) return () => {};
  const firestore = db;

  const unsubs: (() => void)[] = [];
  const orderBuckets: Record<'client' | 'merchant' | 'driver' | 'ready', Order[]> = {
    client: [],
    merchant: [],
    driver: [],
    ready: [],
  };

  const emitOrders = () => {
    const merged = new Map<string, Order>();
    [...orderBuckets.client, ...orderBuckets.merchant, ...orderBuckets.driver, ...orderBuckets.ready].forEach(
      (o) => merged.set(o.id, o)
    );
    handlers.onOrders(Array.from(merged.values()));
  };

  const attachOrderQuery = (key: keyof typeof orderBuckets, q: ReturnType<typeof query>) => {
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          orderBuckets[key] = snap.docs.map((d) => mapFirestoreOrder(d as { id: string; data: () => Record<string, any> }));
          emitOrders();
        },
        (err) => {
          console.warn(`Firestore orders (${key}) listener note:`, err.message);
        }
      )
    );
  };

  attachOrderQuery('client', query(collection(db, 'orders'), where('clientId', '==', uid), limit(50)));
  attachOrderQuery('merchant', query(collection(db, 'orders'), where('merchantId', '==', uid), limit(50)));
  attachOrderQuery('driver', query(collection(db, 'orders'), where('driverId', '==', uid), limit(50)));
  attachOrderQuery(
    'ready',
    query(
      collection(db, 'orders'),
      where('deliveryMode', '==', 'home'),
      where('status', '==', 'ready_for_delivery'),
      limit(30)
    )
  );

  const notifsQuery = query(collection(db, 'notifications'), where('userId', '==', uid), limit(50));
  unsubs.push(
    onSnapshot(
      notifsQuery,
      (snap) => {
        handlers.onNotifications(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              userId: String(data.userId || uid),
              title: String(data.title || ''),
              body: String(data.body || ''),
              read: Boolean(data.read),
              createdAt: tsToIso(data.createdAt),
            };
          })
        );
      },
      (err) => {
        console.warn('Firestore notifications listener note:', err.message);
      }
    )
  );

  const retBuckets: Record<'client' | 'merchant', ReturnRequest[]> = { client: [], merchant: [] };
  const emitReturns = () => {
    const merged = new Map<string, ReturnRequest>();
    [...retBuckets.client, ...retBuckets.merchant].forEach((r) => merged.set(r.id, r));
    handlers.onReturns(Array.from(merged.values()));
  };

  (['client', 'merchant'] as const).forEach((roleKey) => {
    const field = roleKey === 'client' ? 'clientId' : 'merchantId';
    const rq = query(collection(firestore, 'returns'), where(field, '==', uid), limit(50));
    unsubs.push(
      onSnapshot(
        rq,
        (snap) => {
          retBuckets[roleKey] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              orderId: String(data.orderId || ''),
              invoiceNumber: String(data.orderId || ''),
              clientId: String(data.clientId || ''),
              merchantId: String(data.merchantId || ''),
              reason: String(data.reason || ''),
              status: (data.status || 'requested') as ReturnRequest['status'],
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            };
          });
          emitReturns();
        },
        (err) => {
          console.warn(`Firestore returns (${roleKey}) listener note:`, err.message);
        }
      )
    );
  });

  return () => {
    unsubs.forEach((u) => u());
  };
}
