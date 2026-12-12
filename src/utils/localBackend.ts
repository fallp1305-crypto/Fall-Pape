import {
  STATIC_FALLBACK_CATEGORIES,
  STATIC_FALLBACK_PRODUCTS,
  STATIC_FALLBACK_PROMOS,
  STATIC_FALLBACK_SHOPS,
} from '../staticFallback';
import type {
  BusinessCategory,
  ChatMessage,
  Conversation,
  NotificationItem,
  Order,
  OrderItem,
  OrderStatus,
  Product,
  PromoCode,
  ReportItem,
  ReturnRequest,
  Review,
  Shop,
  UserProfile,
  UserRole,
} from '../types';

const STORAGE_KEY = 'com_commerce_static_store_v1';
const ADMIN_EMAIL = 'papef4261@gmail.com';
const nowIso = () => new Date().toISOString();
const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;

interface LocalAccount {
  uid: string;
  email: string;
  phone: string;
  password: string;
}

interface LocalStore {
  accounts: LocalAccount[];
  users: UserProfile[];
  shops: Shop[];
  products: Product[];
  orders: Order[];
  conversations: Conversation[];
  reviews: Review[];
  promos: PromoCode[];
  notifications: NotificationItem[];
  reports: ReportItem[];
  returns: ReturnRequest[];
  categories: BusinessCategory[];
}

function createInitialStore(): LocalStore {
  const ts = nowIso();
  return {
    accounts: [],
    users: [
      {
        uid: 'admin_root',
        firstName: 'Pape',
        lastName: 'Fall',
        email: ADMIN_EMAIL,
        phone: '+221771000001',
        address: 'Plateau, Avenue Léopold Sédar Senghor',
        city: 'Dakar',
        lat: 14.6696,
        lng: -17.4381,
        role: 'admin',
        photoUrl: '',
        loyaltyPoints: 1200,
        status: 'active',
        onboardingCompleted: true,
        preferredLanguage: 'fr',
        preferredCurrency: 'XOF',
        createdAt: ts,
        updatedAt: ts,
      },
      {
        uid: 'merchant_teranga',
        firstName: 'Aminata',
        lastName: 'Diallo',
        email: 'aminata@terangamarket.sn',
        phone: '+221775401122',
        address: 'Almadies, Route de Ngor',
        city: 'Dakar',
        lat: 14.7458,
        lng: -17.5122,
        role: 'merchant',
        photoUrl: '',
        loyaltyPoints: 340,
        status: 'active',
        onboardingCompleted: true,
        preferredLanguage: 'fr',
        preferredCurrency: 'XOF',
        createdAt: ts,
        updatedAt: ts,
      },
      {
        uid: 'merchant_aurum',
        firstName: 'Moussa',
        lastName: 'Ndiaye',
        email: 'moussa@atelieraurum.sn',
        phone: '+221782209944',
        address: 'Mermoz Sacré-Cœur, Rue 14',
        city: 'Dakar',
        lat: 14.7069,
        lng: -17.4721,
        role: 'merchant',
        photoUrl: '',
        loyaltyPoints: 210,
        status: 'active',
        onboardingCompleted: true,
        preferredLanguage: 'fr',
        preferredCurrency: 'XOF',
        createdAt: ts,
        updatedAt: ts,
      },
      {
        uid: 'merchant_tech',
        firstName: 'Cheikh',
        lastName: 'Sarr',
        email: 'cheikh@dakartech.sn',
        phone: '+221773334455',
        address: 'Point E, Boulevard de l’Est',
        city: 'Dakar',
        lat: 14.6962,
        lng: -17.4567,
        role: 'merchant',
        photoUrl: '',
        loyaltyPoints: 490,
        status: 'active',
        onboardingCompleted: true,
        preferredLanguage: 'fr',
        preferredCurrency: 'XOF',
        createdAt: ts,
        updatedAt: ts,
      },
      {
        uid: 'driver_modou',
        firstName: 'Modou',
        lastName: 'Gueye',
        email: 'modou.livreur@comcommerce.sn',
        phone: '+221764445566',
        address: 'Parcelles Assainies U12',
        city: 'Dakar',
        lat: 14.7565,
        lng: -17.4453,
        role: 'driver',
        driverVehicle: 'Moto Express 150cc',
        driverZone: 'Dakar & Banlieue',
        photoUrl: '',
        loyaltyPoints: 180,
        status: 'active',
        onboardingCompleted: true,
        preferredLanguage: 'fr',
        preferredCurrency: 'XOF',
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    shops: [...STATIC_FALLBACK_SHOPS],
    products: [...STATIC_FALLBACK_PRODUCTS],
    orders: [],
    conversations: [],
    reviews: [],
    promos: [...STATIC_FALLBACK_PROMOS],
    notifications: [],
    reports: [],
    returns: [],
    categories: [...STATIC_FALLBACK_CATEGORIES],
  };
}

let memoryStore: LocalStore | null = null;

function loadStore(): LocalStore {
  if (memoryStore) return memoryStore;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      memoryStore = JSON.parse(raw) as LocalStore;
      return memoryStore;
    }
  } catch {
    // Ignore restricted localStorage
  }
  memoryStore = createInitialStore();
  return memoryStore;
}

function saveStore(store: LocalStore) {
  memoryStore = store;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota / privacy mode
  }
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'X-Static-Fallback': '1',
    },
  });
}

function getAuthUser(store: LocalStore, headers?: HeadersInit): UserProfile | null {
  let authHeader = '';
  if (headers instanceof Headers) {
    authHeader = headers.get('Authorization') || headers.get('authorization') || '';
  } else if (Array.isArray(headers)) {
    const pair = headers.find(([k]) => k.toLowerCase() === 'authorization');
    authHeader = pair ? pair[1] : '';
  } else if (headers) {
    authHeader = (headers as Record<string, string>).Authorization || (headers as Record<string, string>).authorization || '';
  }
  if (!authHeader.startsWith('Bearer ')) return null;
  const tok = authHeader.slice(7).trim();
  const userId = tok.startsWith('static_tok_') ? tok.slice('static_tok_'.length) : tok;
  return store.users.find((u) => u.uid === userId) || null;
}

function parseBody(init?: RequestInit): Record<string, any> {
  if (!init?.body || typeof init.body !== 'string') return {};
  try {
    return JSON.parse(init.body) as Record<string, any>;
  } catch {
    return {};
  }
}

export async function handleLocalApi(input: string, init?: RequestInit): Promise<Response> {
  const store = loadStore();
  const method = (init?.method || 'GET').toUpperCase();
  const pathname = input.split('?')[0];
  const body = parseBody(init);
  const authUser = getAuthUser(store, init?.headers);

  // GET /api/marketplace
  if (method === 'GET' && pathname === '/api/marketplace') {
    const activeShops = store.shops.filter((s) => s.status === 'active');
    const activeProducts = store.products.filter((p) => p.status === 'active');
    const userOrders = authUser
      ? store.orders.filter(
          (o) =>
            authUser.role === 'admin' ||
            o.clientId === authUser.uid ||
            o.merchantId === authUser.uid ||
            o.driverId === authUser.uid ||
            (authUser.role === 'driver' && o.deliveryMode === 'home' && o.status === 'ready_for_delivery')
        )
      : [];
    const userConvs = authUser
      ? store.conversations.filter((c) => c.clientId === authUser.uid || c.merchantId === authUser.uid)
      : [];
    const userNotifs = authUser ? store.notifications.filter((n) => n.userId === authUser.uid) : [];
    const userReturns = authUser
      ? store.returns.filter((r) => authUser.role === 'admin' || r.clientId === authUser.uid || r.merchantId === authUser.uid)
      : [];

    return jsonResponse({
      ...(authUser || init?.headers ? { sessionValid: Boolean(authUser) } : {}),
      categories: store.categories,
      shops: activeShops,
      products: activeProducts,
      promos: store.promos.filter((pr) => pr.active),
      reviews: store.reviews,
      orders: userOrders,
      conversations: userConvs,
      notifications: userNotifs,
      returns: userReturns,
    });
  }

  // POST /api/auth/register
  if (method === 'POST' && pathname === '/api/auth/register') {
    const firstName = String(body.firstName || '').trim();
    const lastName = String(body.lastName || '').trim();
    const phone = String(body.phone || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!firstName || !lastName || (!phone && !email) || password.length < 6) {
      return jsonResponse({ error: 'Veuillez renseigner prénom, nom, téléphone ou e-mail et mot de passe (6+ car.).' }, 400);
    }
    const duplicate = store.users.find(
      (u) => (email && u.email.toLowerCase() === email) || (phone && u.phone === phone)
    );
    if (duplicate) {
      return jsonResponse({ error: 'Un compte existe déjà avec cet e-mail ou numéro de téléphone.' }, 409);
    }
    const newUid = uid('user');
    const role: UserRole =
      email === ADMIN_EMAIL ? 'admin' : ['client', 'merchant', 'driver'].includes(body.role) ? body.role : 'client';
    const user: UserProfile = {
      uid: newUid,
      firstName,
      lastName,
      email,
      phone,
      address: String(body.address || ''),
      city: String(body.city || 'Dakar'),
      lat: Number(body.lat) || 14.7167,
      lng: Number(body.lng) || -17.4677,
      role,
      photoUrl: '',
      loyaltyPoints: 100,
      status: 'active',
      onboardingCompleted: Boolean(body.onboardingCompleted),
      driverVehicle: body.driverVehicle ? String(body.driverVehicle) : undefined,
      driverZone: body.driverZone ? String(body.driverZone) : undefined,
      preferredLanguage: 'fr',
      preferredCurrency: 'XOF',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    store.users.push(user);
    store.accounts.push({ uid: newUid, email, phone, password });
    saveStore(store);
    return jsonResponse({ token: `static_tok_${newUid}`, user }, 201);
  }

  // POST /api/auth/login
  if (method === 'POST' && pathname === '/api/auth/login') {
    const identifier = String(body.identifier || '').trim().toLowerCase();
    const password = String(body.password || '');
    const acc = store.accounts.find(
      (a) => a.email.toLowerCase() === identifier || a.phone.toLowerCase() === identifier
    );
    if (!acc || acc.password !== password) {
      return jsonResponse({ error: 'Identifiant ou mot de passe incorrect.' }, 401);
    }
    const user = store.users.find((u) => u.uid === acc.uid);
    if (!user) return jsonResponse({ error: 'Compte introuvable.' }, 404);
    if (user.status === 'suspended') return jsonResponse({ error: 'Compte suspendu.' }, 403);
    return jsonResponse({ token: `static_tok_${user.uid}`, user });
  }

  // POST /api/auth/sync-firebase
  if (method === 'POST' && pathname === '/api/auth/sync-firebase') {
    const fbUid = String(body.uid || uid('google'));
    const email = String(body.email || '').trim().toLowerCase();
    let user = store.users.find((u) => u.uid === fbUid || (email && u.email.toLowerCase() === email));
    if (!user) {
      const role: UserRole =
        email === ADMIN_EMAIL ? 'admin' : ['client', 'merchant', 'driver'].includes(body.role) ? body.role : 'client';
      user = {
        uid: fbUid,
        firstName: String(body.firstName || 'Utilisateur'),
        lastName: String(body.lastName || 'COM'),
        email,
        phone: String(body.phone || ''),
        address: String(body.address || ''),
        city: String(body.city || 'Dakar'),
        lat: Number(body.lat) || 14.7167,
        lng: Number(body.lng) || -17.4677,
        role,
        photoUrl: String(body.photoUrl || ''),
        loyaltyPoints: 100,
        status: 'active',
        onboardingCompleted: Boolean(body.onboardingCompleted),
        driverVehicle: body.driverVehicle ? String(body.driverVehicle) : undefined,
        driverZone: body.driverZone ? String(body.driverZone) : undefined,
        preferredLanguage: 'fr',
        preferredCurrency: 'XOF',
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      store.users.push(user);
    } else {
      if (body.phone) user.phone = String(body.phone);
      if (body.address) user.address = String(body.address);
      if (body.city) user.city = String(body.city);
      if (body.photoUrl) user.photoUrl = String(body.photoUrl);
      if (email === ADMIN_EMAIL) user.role = 'admin';
      user.updatedAt = nowIso();
    }
    saveStore(store);
    return jsonResponse({ token: `static_tok_${user.uid}`, user });
  }

  // POST /api/auth/forgot-password
  if (method === 'POST' && pathname === '/api/auth/forgot-password') {
    const identifier = String(body.identifier || '').trim().toLowerCase();
    const acc = store.accounts.find(
      (a) => a.email.toLowerCase() === identifier || a.phone.toLowerCase() === identifier
    );
    if (!acc) return jsonResponse({ error: 'Aucun compte associé à cet identifiant.' }, 404);
    return jsonResponse({ verificationCodePreview: '482910' });
  }

  // POST /api/auth/reset-password
  if (method === 'POST' && pathname === '/api/auth/reset-password') {
    const identifier = String(body.identifier || '').trim().toLowerCase();
    const acc = store.accounts.find(
      (a) => a.email.toLowerCase() === identifier || a.phone.toLowerCase() === identifier
    );
    if (!acc || String(body.newPassword || '').length < 6) {
      return jsonResponse({ error: 'Paramètres de réinitialisation invalides.' }, 400);
    }
    acc.password = String(body.newPassword);
    saveStore(store);
    return jsonResponse({ ok: true });
  }

  if (!authUser) {
    return jsonResponse({ error: 'Authentification requise.' }, 401);
  }

  // PATCH /api/users/me
  if (method === 'PATCH' && pathname === '/api/users/me') {
    if (body.firstName) authUser.firstName = String(body.firstName);
    if (body.lastName) authUser.lastName = String(body.lastName);
    if (typeof body.phone === 'string') authUser.phone = body.phone;
    if (typeof body.address === 'string') authUser.address = body.address;
    if (typeof body.city === 'string') authUser.city = body.city;
    if (typeof body.photoUrl === 'string') authUser.photoUrl = body.photoUrl;
    if (typeof body.onboardingCompleted === 'boolean') authUser.onboardingCompleted = body.onboardingCompleted;
    if (body.driverVehicle) authUser.driverVehicle = String(body.driverVehicle);
    if (body.driverZone) authUser.driverZone = String(body.driverZone);
    if (['client', 'merchant', 'driver'].includes(body.role) && authUser.role !== 'admin') authUser.role = body.role;
    authUser.updatedAt = nowIso();
    saveStore(store);
    return jsonResponse({ user: authUser });
  }

  // POST /api/shops
  if (method === 'POST' && pathname === '/api/shops') {
    const shop: Shop = {
      id: uid('shop'),
      ownerId: authUser.uid,
      name: String(body.name || 'Ma Boutique'),
      category: String(body.category || 'alimentation'),
      description: String(body.description || ''),
      logoUrl: String(body.logoUrl || './src/assets/images/shop_food_market_1797006196230.jpg'),
      bannerUrl: String(body.bannerUrl || './src/assets/images/hero_marketplace_showcase_1797006195270.jpg'),
      city: String(body.city || authUser.city || 'Dakar'),
      address: String(body.address || authUser.address || ''),
      lat: Number(body.lat) || authUser.lat || 14.7167,
      lng: Number(body.lng) || authUser.lng || -17.4677,
      isVerified: false,
      isSponsored: false,
      salesMode: body.salesMode || 'both',
      rating: 5,
      reviewCount: 0,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    if (authUser.role === 'client') authUser.role = 'merchant';
    store.shops.unshift(shop);
    saveStore(store);
    return jsonResponse({ shop }, 201);
  }

  // PATCH /api/shops/:id
  if (method === 'PATCH' && pathname.startsWith('/api/shops/')) {
    const id = pathname.split('/')[3];
    const shop = store.shops.find((s) => s.id === id);
    if (!shop || (shop.ownerId !== authUser.uid && authUser.role !== 'admin')) {
      return jsonResponse({ error: 'Boutique introuvable.' }, 404);
    }
    Object.assign(shop, {
      ...(body.name ? { name: String(body.name) } : {}),
      ...(body.category ? { category: String(body.category) } : {}),
      ...(typeof body.description === 'string' ? { description: body.description } : {}),
      ...(body.city ? { city: String(body.city) } : {}),
      ...(typeof body.address === 'string' ? { address: body.address } : {}),
      ...(body.logoUrl ? { logoUrl: String(body.logoUrl) } : {}),
      ...(body.bannerUrl ? { bannerUrl: String(body.bannerUrl) } : {}),
      ...(body.salesMode ? { salesMode: body.salesMode } : {}),
      ...(typeof body.isSponsored === 'boolean' ? { isSponsored: body.isSponsored } : {}),
      updatedAt: nowIso(),
    });
    saveStore(store);
    return jsonResponse({ shop });
  }

  // POST /api/products
  if (method === 'POST' && pathname === '/api/products') {
    const shop = store.shops.find((s) => s.id === body.shopId && (s.ownerId === authUser.uid || authUser.role === 'admin'));
    if (!shop) return jsonResponse({ error: 'Boutique introuvable.' }, 404);
    const prod: Product = {
      id: uid('prod'),
      shopId: shop.id,
      ownerId: authUser.uid,
      name: String(body.name || 'Produit'),
      description: String(body.description || ''),
      category: String(body.category || shop.category),
      price: Math.max(0, Number(body.price) || 0),
      promoPrice: Number(body.promoPrice) > 0 ? Number(body.promoPrice) : undefined,
      wholesalePrice: Number(body.wholesalePrice) > 0 ? Number(body.wholesalePrice) : undefined,
      wholesaleMinQty: Number(body.wholesaleMinQty) || 5,
      currency: 'XOF',
      stock: Math.max(0, Number(body.stock) || 0),
      imageUrl: String(body.imageUrl || './src/assets/images/product_featured_bundle_1797006196556.jpg'),
      videoUrl: body.videoUrl ? String(body.videoUrl) : undefined,
      negotiable: Boolean(body.negotiable),
      isDealOfDay: Boolean(body.isDealOfDay),
      salesCount: 0,
      rating: 5,
      reviewCount: 0,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    store.products.unshift(prod);
    saveStore(store);
    return jsonResponse({ product: prod }, 201);
  }

  // PATCH/DELETE /api/products/:id
  if (pathname.startsWith('/api/products/')) {
    const id = pathname.split('/')[3];
    const prod = store.products.find((p) => p.id === id);
    if (!prod || (prod.ownerId !== authUser.uid && authUser.role !== 'admin')) {
      return jsonResponse({ error: 'Produit introuvable.' }, 404);
    }
    if (method === 'DELETE') {
      store.products = store.products.filter((p) => p.id !== id);
      saveStore(store);
      return jsonResponse({ ok: true });
    }
    if (method === 'PATCH') {
      Object.assign(prod, {
        ...(body.name ? { name: String(body.name) } : {}),
        ...(typeof body.description === 'string' ? { description: body.description } : {}),
        ...(body.price !== undefined ? { price: Number(body.price) } : {}),
        ...(body.promoPrice !== undefined ? { promoPrice: Number(body.promoPrice) > 0 ? Number(body.promoPrice) : undefined } : {}),
        ...(body.wholesalePrice !== undefined ? { wholesalePrice: Number(body.wholesalePrice) > 0 ? Number(body.wholesalePrice) : undefined } : {}),
        ...(body.wholesaleMinQty !== undefined ? { wholesaleMinQty: Math.max(1, Number(body.wholesaleMinQty) || 5) } : {}),
        ...(body.stock !== undefined ? { stock: Number(body.stock) } : {}),
        ...(body.imageUrl ? { imageUrl: String(body.imageUrl) } : {}),
        ...(typeof body.videoUrl === 'string' ? { videoUrl: body.videoUrl || undefined } : {}),
        ...(typeof body.negotiable === 'boolean' ? { negotiable: body.negotiable } : {}),
        ...(typeof body.isDealOfDay === 'boolean' ? { isDealOfDay: body.isDealOfDay } : {}),
        updatedAt: nowIso(),
      });
      saveStore(store);
      return jsonResponse({ product: prod });
    }
  }

  // POST /api/orders
  if (method === 'POST' && pathname === '/api/orders') {
    const reqItems = Array.isArray(body.items) ? body.items : [];
    const byShop = new Map<string, OrderItem[]>();
    for (const raw of reqItems) {
      const prod = store.products.find((p) => p.id === raw.productId);
      if (!prod) continue;
      const qty = Math.max(1, Number(raw.qty) || 1);
      const isWhole = Boolean(prod.wholesalePrice && prod.wholesaleMinQty && qty >= prod.wholesaleMinQty);
      const unitPrice =
        Number(raw.negotiatedPrice) > 0
          ? Number(raw.negotiatedPrice)
          : isWhole && prod.wholesalePrice
          ? prod.wholesalePrice
          : prod.promoPrice || prod.price;
      prod.stock = Math.max(0, prod.stock - qty);
      prod.salesCount += qty;
      const list = byShop.get(prod.shopId) || [];
      list.push({ productId: prod.id, name: prod.name, qty, unitPrice, isWholesale: isWhole, imageUrl: prod.imageUrl });
      byShop.set(prod.shopId, list);
    }
    const createdOrders: Order[] = [];
    for (const [shopId, items] of byShop.entries()) {
      const shop = store.shops.find((s) => s.id === shopId);
      if (!shop) continue;
      const subtotal = items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
      const deliveryFee = body.deliveryMode === 'pickup' ? 0 : 1500;
      const ord: Order = {
        id: uid('ord'),
        clientId: authUser.uid,
        clientName: `${authUser.firstName} ${authUser.lastName}`,
        clientPhone: authUser.phone || '+221770000000',
        merchantId: shop.ownerId,
        shopId: shop.id,
        shopName: shop.name,
        items,
        subtotal,
        deliveryFee,
        discountAmount: 0,
        totalAmount: subtotal + deliveryFee,
        currency: 'XOF',
        paymentMethod: body.paymentMethod || 'wave',
        paymentStatus: body.paymentMethod === 'cash_on_delivery' ? 'pending' : 'paid',
        deliveryMode: body.deliveryMode || 'home',
        deliveryAddress: String(body.deliveryAddress || authUser.address || 'Dakar'),
        deliveryCity: String(body.deliveryCity || authUser.city || 'Dakar'),
        deliveryCode: String(Math.floor(1000 + Math.random() * 9000)),
        status: 'pending',
        invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      store.orders.unshift(ord);
      createdOrders.push(ord);
    }
    authUser.loyaltyPoints += 25;
    saveStore(store);
    return jsonResponse({ orders: createdOrders, loyaltyPoints: authUser.loyaltyPoints }, 201);
  }

  // PATCH /api/orders/:id/status
  if (method === 'PATCH' && pathname.startsWith('/api/orders/') && pathname.endsWith('/status')) {
    const id = pathname.split('/')[3];
    const ord = store.orders.find((o) => o.id === id);
    if (!ord) return jsonResponse({ error: 'Commande introuvable.' }, 404);
    const nextStatus = body.status as OrderStatus;
    if (nextStatus === 'in_transit') {
      ord.driverId = authUser.uid;
      ord.driverName = `${authUser.firstName} ${authUser.lastName}`;
    }
    ord.status = nextStatus;
    if (nextStatus === 'delivered') ord.paymentStatus = 'paid';
    ord.updatedAt = nowIso();
    saveStore(store);
    return jsonResponse({ order: ord });
  }

  // POST /api/conversations
  if (method === 'POST' && pathname === '/api/conversations') {
    const shop = store.shops.find((s) => s.id === body.shopId);
    if (!shop) return jsonResponse({ error: 'Boutique introuvable.' }, 404);
    let conv = store.conversations.find((c) => c.clientId === authUser.uid && c.shopId === shop.id);
    if (!conv) {
      conv = {
        id: uid('conv'),
        clientId: authUser.uid,
        clientName: `${authUser.firstName} ${authUser.lastName}`,
        merchantId: shop.ownerId,
        shopId: shop.id,
        shopName: shop.name,
        lastMessage: '',
        updatedAt: nowIso(),
        messages: [],
      };
      store.conversations.unshift(conv);
      saveStore(store);
    }
    return jsonResponse({ conversation: conv });
  }

  // POST /api/conversations/:id/messages
  if (method === 'POST' && pathname.startsWith('/api/conversations/') && pathname.endsWith('/messages')) {
    const convId = pathname.split('/')[3];
    const conv = store.conversations.find((c) => c.id === convId);
    if (!conv) return jsonResponse({ error: 'Conversation introuvable.' }, 404);
    const prod = body.offerProductId ? store.products.find((p) => p.id === body.offerProductId) : undefined;
    const msg: ChatMessage = {
      id: uid('msg'),
      conversationId: conv.id,
      senderId: authUser.uid,
      senderName: `${authUser.firstName} ${authUser.lastName}`,
      text: String(body.text || (body.offerPrice ? 'Proposition de prix' : '')),
      imageUrl: body.imageUrl ? String(body.imageUrl) : undefined,
      offerPrice: body.offerPrice ? Number(body.offerPrice) : undefined,
      offerProductId: prod?.id,
      offerProductName: prod?.name,
      offerStatus: body.offerPrice ? 'pending' : 'none',
      createdAt: nowIso(),
    };
    conv.messages.push(msg);
    conv.lastMessage = msg.text;
    conv.updatedAt = nowIso();
    saveStore(store);
    return jsonResponse({ message: msg }, 201);
  }

  // PATCH /api/conversations/:id/offers/:msgId
  if (method === 'PATCH' && pathname.includes('/offers/')) {
    const parts = pathname.split('/');
    const conv = store.conversations.find((c) => c.id === parts[3]);
    const msg = conv?.messages.find((m) => m.id === parts[5]);
    if (!msg) return jsonResponse({ error: 'Offre introuvable.' }, 404);
    msg.offerStatus = body.status === 'accepted' ? 'accepted' : 'rejected';
    saveStore(store);
    return jsonResponse({ message: msg });
  }

  // POST /api/reviews
  if (method === 'POST' && pathname === '/api/reviews') {
    const prod = store.products.find((p) => p.id === body.productId);
    if (!prod) return jsonResponse({ error: 'Produit introuvable.' }, 404);
    const rev: Review = {
      id: uid('rev'),
      productId: prod.id,
      shopId: prod.shopId,
      clientId: authUser.uid,
      authorName: `${authUser.firstName} ${authUser.lastName}`,
      rating: Math.min(5, Math.max(1, Number(body.rating) || 5)),
      comment: String(body.comment || ''),
      createdAt: nowIso(),
    };
    store.reviews.unshift(rev);
    prod.reviewCount += 1;
    saveStore(store);
    return jsonResponse({ review: rev }, 201);
  }

  // POST /api/promos
  if (method === 'POST' && pathname === '/api/promos') {
    const promo: PromoCode = {
      id: uid('promo'),
      code: String(body.code || 'PROMO10').toUpperCase(),
      ownerId: authUser.uid,
      shopId: body.shopId ? String(body.shopId) : undefined,
      discountPercent: Math.min(90, Math.max(1, Number(body.discountPercent) || 10)),
      active: true,
      createdAt: nowIso(),
    };
    store.promos.unshift(promo);
    saveStore(store);
    return jsonResponse({ promo }, 201);
  }

  // POST /api/returns & PATCH /api/returns/:id
  if (method === 'POST' && pathname === '/api/returns') {
    const ord = store.orders.find((o) => o.id === body.orderId);
    if (!ord) return jsonResponse({ error: 'Commande introuvable.' }, 404);
    const ret: ReturnRequest = {
      id: uid('ret'),
      orderId: ord.id,
      invoiceNumber: ord.invoiceNumber,
      clientId: authUser.uid,
      merchantId: ord.merchantId,
      reason: String(body.reason || ''),
      status: 'requested',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    store.returns.unshift(ret);
    saveStore(store);
    return jsonResponse({ returnRequest: ret }, 201);
  }

  if (method === 'PATCH' && pathname.startsWith('/api/returns/')) {
    const id = pathname.split('/')[3];
    const ret = store.returns.find((r) => r.id === id);
    if (!ret) return jsonResponse({ error: 'Demande introuvable.' }, 404);
    ret.status = body.status || 'refunded';
    ret.updatedAt = nowIso();
    saveStore(store);
    return jsonResponse({ returnRequest: ret });
  }

  // POST /api/reports
  if (method === 'POST' && pathname === '/api/reports') {
    const rep: ReportItem = {
      id: uid('rep'),
      reporterId: authUser.uid,
      reporterName: `${authUser.firstName} ${authUser.lastName}`,
      targetId: String(body.targetId || ''),
      targetName: String(body.targetName || ''),
      targetType: body.targetType || 'product',
      reason: String(body.reason || ''),
      status: 'open',
      createdAt: nowIso(),
    };
    store.reports.unshift(rep);
    saveStore(store);
    return jsonResponse({ report: rep }, 201);
  }

  // PATCH /api/notifications/:id/read
  if (method === 'PATCH' && pathname.startsWith('/api/notifications/') && pathname.endsWith('/read')) {
    const id = pathname.split('/')[3];
    const notif = store.notifications.find((n) => n.id === id);
    if (notif) notif.read = true;
    saveStore(store);
    return jsonResponse({ ok: true });
  }

  // Admin routes
  if (pathname.startsWith('/api/admin/') && authUser.role === 'admin') {
    if (method === 'GET' && pathname === '/api/admin/overview') {
      return jsonResponse({
        users: store.users,
        shops: store.shops,
        orders: store.orders,
        reports: store.reports,
        categories: store.categories,
        stats: {
          usersCount: store.users.length,
          shopsCount: store.shops.length,
          productsCount: store.products.length,
          ordersCount: store.orders.length,
          totalRevenue: store.orders.reduce((s, o) => s + o.totalAmount, 0),
        },
      });
    }
    if (method === 'PATCH' && pathname.startsWith('/api/admin/users/')) {
      const id = pathname.split('/')[4];
      const u = store.users.find((x) => x.uid === id);
      if (u && (body.status === 'active' || body.status === 'suspended')) u.status = body.status;
      saveStore(store);
      return jsonResponse({ user: u });
    }
    if (method === 'PATCH' && pathname.startsWith('/api/admin/shops/')) {
      const id = pathname.split('/')[4];
      const s = store.shops.find((x) => x.id === id);
      if (s) {
        if (typeof body.isVerified === 'boolean') s.isVerified = body.isVerified;
        if (typeof body.isSponsored === 'boolean') s.isSponsored = body.isSponsored;
        if (body.status === 'active' || body.status === 'suspended') s.status = body.status;
      }
      saveStore(store);
      return jsonResponse({ shop: s });
    }
    if (method === 'PATCH' && pathname.startsWith('/api/admin/reports/')) {
      const id = pathname.split('/')[4];
      const r = store.reports.find((x) => x.id === id);
      if (r) r.status = body.status || 'resolved';
      saveStore(store);
      return jsonResponse({ report: r });
    }
    if (method === 'POST' && pathname === '/api/admin/categories') {
      const labelFr = String(body.labelFr || '').trim();
      const cat: BusinessCategory = {
        id: labelFr.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        labelFr,
        labelEn: labelFr,
        labelWo: labelFr,
      };
      store.categories.push(cat);
      saveStore(store);
      return jsonResponse({ category: cat, categories: store.categories }, 201);
    }
  }

  return jsonResponse({ error: 'Opération non disponible.' }, 404);
}
