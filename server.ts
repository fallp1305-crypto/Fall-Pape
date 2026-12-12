import express from 'express';
import http from 'http';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  BUSINESS_CATEGORIES,
  type BusinessCategory,
  type ChatMessage,
  type Conversation,
  type NotificationItem,
  type Order,
  type OrderStatus,
  type Product,
  type PromoCode,
  type ReportItem,
  type ReturnRequest,
  type Review,
  type Shop,
  type UserProfile,
  type UserRole
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const ADMIN_EMAIL = 'papef4261@gmail.com';

interface AuthAccount {
  uid: string;
  email: string;
  phone: string;
  passwordHash: string;
  salt: string;
}

interface ResetToken {
  uid: string;
  code: string;
  expiresAt: number;
}

const nowIso = () => new Date().toISOString();

// In-memory server-authoritative marketplace store (synced with clients via REST + WebSocket)
const accounts = new Map<string, AuthAccount>();
const resetTokens = new Map<string, ResetToken>();
const users = new Map<string, UserProfile>();
const shops = new Map<string, Shop>();
const products = new Map<string, Product>();
const orders = new Map<string, Order>();
const conversations = new Map<string, Conversation>();
const reviews: Review[] = [];
const promos = new Map<string, PromoCode>();
const notifications: NotificationItem[] = [];
const reports = new Map<string, ReportItem>();
const returns = new Map<string, ReturnRequest>();
const categories: BusinessCategory[] = [...BUSINESS_CATEGORIES];

function seedInitialData() {
  const seedUsers: UserProfile[] = [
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
      createdAt: nowIso(),
      updatedAt: nowIso()
    },
    {
      uid: 'merchant_teranga',
      firstName: 'Aminata',
      lastName: 'Diallo',
      email: 'aminata@terangamarket.sn',
      phone: '+221775401122',
      address: 'Almadies, Route des Ngor',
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
      createdAt: nowIso(),
      updatedAt: nowIso()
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
      createdAt: nowIso(),
      updatedAt: nowIso()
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
      createdAt: nowIso(),
      updatedAt: nowIso()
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
      createdAt: nowIso(),
      updatedAt: nowIso()
    }
  ];

  for (const u of seedUsers) {
    users.set(u.uid, u);
  }

  const seedShops: Shop[] = [
    {
      id: 'shop_teranga_market',
      ownerId: 'merchant_teranga',
      name: 'Teranga Marché Frais',
      category: 'alimentation',
      description: 'Produits bio locaux, huiles artisanales, fruits tropicaux et épicerie fine en gros et au détail.',
      logoUrl: '/src/assets/images/shop_food_market_1797006196230.jpg',
      bannerUrl: '/src/assets/images/shop_food_market_1797006196230.jpg',
      city: 'Dakar',
      address: 'Almadies, Route de Ngor',
      lat: 14.7458,
      lng: -17.5122,
      isVerified: true,
      isSponsored: true,
      salesMode: 'both',
      rating: 4.9,
      reviewCount: 48,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso()
    },
    {
      id: 'shop_aurum_mode',
      ownerId: 'merchant_aurum',
      name: 'Atelier Aurum Dakar',
      category: 'vetements',
      description: 'Prêt-à-porter contemporain en lin, hoodies premium et chaussures en cuir cousues main.',
      logoUrl: '/src/assets/images/shop_fashion_atelier_1797006196051.jpg',
      bannerUrl: '/src/assets/images/shop_fashion_atelier_1797006196051.jpg',
      city: 'Dakar',
      address: 'Mermoz Sacré-Cœur, Rue 14',
      lat: 14.7069,
      lng: -17.4721,
      isVerified: true,
      isSponsored: true,
      salesMode: 'retail',
      rating: 4.8,
      reviewCount: 31,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso()
    },
    {
      id: 'shop_dakar_tech',
      ownerId: 'merchant_tech',
      name: 'Dakar Tech Hub',
      category: 'electronique',
      description: 'Smartphones neufs garantis, ordinateurs portables professionnels et audio haute fidélité.',
      logoUrl: '/src/assets/images/shop_tech_electronics_1797006198158.jpg',
      bannerUrl: '/src/assets/images/shop_tech_electronics_1797006198158.jpg',
      city: 'Dakar',
      address: 'Point E, Boulevard de l’Est',
      lat: 14.6962,
      lng: -17.4567,
      isVerified: true,
      isSponsored: false,
      salesMode: 'both',
      rating: 4.7,
      reviewCount: 64,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso()
    },
    {
      id: 'shop_karite_apothecaire',
      ownerId: 'merchant_teranga',
      name: 'Karité & Botanique',
      category: 'cosmetiques',
      description: 'Sérums botaniques, beurre de karité pur, huiles essentielles et parfums naturels.',
      logoUrl: '/src/assets/images/shop_cosmetics_pharmacy_1797006196588.jpg',
      bannerUrl: '/src/assets/images/shop_cosmetics_pharmacy_1797006196588.jpg',
      city: 'Thiès',
      address: 'Quartier Escale, Avenue Caen',
      lat: 14.7910,
      lng: -16.9359,
      isVerified: true,
      isSponsored: false,
      salesMode: 'both',
      rating: 4.9,
      reviewCount: 27,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso()
    }
  ];

  for (const s of seedShops) {
    shops.set(s.id, s);
  }

  const seedProducts: Product[] = [
    {
      id: 'prod_panier_bio',
      shopId: 'shop_teranga_market',
      ownerId: 'merchant_teranga',
      name: 'Panier Tropical Bio & Huile Vierge',
      description: 'Assortiment de mangues Kent, papayes fraîches, pain au levain artisanal et huile d’olive pressée à froid.',
      category: 'alimentation',
      price: 18500,
      promoPrice: 15900,
      wholesalePrice: 13500,
      wholesaleMinQty: 5,
      currency: 'XOF',
      stock: 42,
      imageUrl: '/src/assets/images/shop_food_market_1797006196230.jpg',
      negotiable: true,
      isDealOfDay: true,
      salesCount: 128,
      rating: 4.9,
      reviewCount: 19,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso()
    },
    {
      id: 'prod_veste_lin',
      shopId: 'shop_aurum_mode',
      ownerId: 'merchant_aurum',
      name: 'Veste Tailleur Lin Naturel',
      description: 'Coupe structurée en lin respirant tissé, idéale pour climat chaud et tenue professionnelle.',
      category: 'vetements',
      price: 45000,
      promoPrice: 39000,
      currency: 'XOF',
      stock: 16,
      imageUrl: '/src/assets/images/shop_fashion_atelier_1797006196051.jpg',
      negotiable: true,
      isDealOfDay: false,
      salesCount: 67,
      rating: 4.8,
      reviewCount: 12,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso()
    },
    {
      id: 'prod_pack_pro_tech',
      shopId: 'shop_dakar_tech',
      ownerId: 'merchant_tech',
      name: 'Ultrabook Pro 14" & Casque ANC',
      description: 'Ordinateur aluminium ultra-fin 16 Go RAM / 512 Go SSD accompagné d’un casque Bluetooth réduction de bruit.',
      category: 'electronique',
      price: 540000,
      promoPrice: 495000,
      wholesalePrice: 460000,
      wholesaleMinQty: 3,
      currency: 'XOF',
      stock: 9,
      imageUrl: '/src/assets/images/shop_tech_electronics_1797006198158.jpg',
      videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
      negotiable: true,
      isDealOfDay: true,
      salesCount: 41,
      rating: 4.9,
      reviewCount: 22,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso()
    },
    {
      id: 'prod_smartphone_flagship',
      shopId: 'shop_dakar_tech',
      ownerId: 'merchant_tech',
      name: 'Smartphone Studio 5G 256 Go',
      description: 'Écran OLED 120Hz, triple capteur photo 50MP, batterie longue durée avec charge rapide 65W.',
      category: 'telephones',
      price: 315000,
      wholesalePrice: 285000,
      wholesaleMinQty: 4,
      currency: 'XOF',
      stock: 18,
      imageUrl: '/src/assets/images/shop_tech_electronics_1797006198158.jpg',
      negotiable: true,
      isDealOfDay: false,
      salesCount: 95,
      rating: 4.7,
      reviewCount: 15,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso()
    },
    {
      id: 'prod_elixir_botanique',
      shopId: 'shop_karite_apothecaire',
      ownerId: 'merchant_teranga',
      name: 'Coffret Sérum Botanique & Karité Pur',
      description: 'Huile faciale bio géranium & jojoba + pot 120g de karité fouetté artisanal.',
      category: 'cosmetiques',
      price: 24000,
      promoPrice: 19500,
      wholesalePrice: 16000,
      wholesaleMinQty: 10,
      currency: 'XOF',
      stock: 60,
      imageUrl: '/src/assets/images/shop_cosmetics_pharmacy_1797006196588.jpg',
      negotiable: false,
      isDealOfDay: true,
      salesCount: 154,
      rating: 4.9,
      reviewCount: 33,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso()
    },
    {
      id: 'prod_coffret_cafe_audio',
      shopId: 'shop_teranga_market',
      ownerId: 'merchant_teranga',
      name: 'Coffret Café Touba & Écouteurs Sans Fil',
      description: 'Café torréfié en petits lots, tasse céramique artisanale, écouteurs TWS et porte-cartes cuir.',
      category: 'grossistes',
      price: 36000,
      wholesalePrice: 29000,
      wholesaleMinQty: 6,
      currency: 'XOF',
      stock: 28,
      imageUrl: '/src/assets/images/product_featured_bundle_1797006196556.jpg',
      negotiable: true,
      isDealOfDay: false,
      salesCount: 73,
      rating: 4.8,
      reviewCount: 14,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso()
    },
    {
      id: 'prod_ciment_acier_lot',
      shopId: 'shop_teranga_market',
      ownerId: 'merchant_teranga',
      name: 'Lot Ciment CEM II 42.5 & Fer à Béton (10 Sacs)',
      description: 'Matériaux de construction certifiés pour chantiers résidentiels et professionnels avec livraison camion.',
      category: 'materiaux',
      price: 48000,
      wholesalePrice: 44000,
      wholesaleMinQty: 5,
      currency: 'XOF',
      stock: 120,
      imageUrl: '',
      negotiable: true,
      isDealOfDay: false,
      salesCount: 52,
      rating: 4.6,
      reviewCount: 9,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso()
    },
    {
      id: 'prod_kit_scolaire',
      shopId: 'shop_aurum_mode',
      ownerId: 'merchant_aurum',
      name: 'Pack Rentrée Scolaire Complet & Calculatrice',
      description: 'Cahiers grand format, stylos, trousse renforcée et manuels essentiels pour lycée et collège.',
      category: 'librairies',
      price: 22500,
      promoPrice: 18900,
      wholesalePrice: 15500,
      wholesaleMinQty: 10,
      currency: 'XOF',
      stock: 85,
      imageUrl: '',
      negotiable: false,
      isDealOfDay: false,
      salesCount: 89,
      rating: 4.8,
      reviewCount: 11,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso()
    }
  ];

  for (const p of seedProducts) {
    products.set(p.id, p);
  }

  const seedPromos: PromoCode[] = [
    {
      id: 'promo_bienvenue15',
      code: 'TERANGA15',
      ownerId: 'admin_root',
      discountPercent: 15,
      active: true,
      createdAt: nowIso()
    },
    {
      id: 'promo_gros10',
      code: 'GROS10',
      ownerId: 'merchant_teranga',
      shopId: 'shop_teranga_market',
      discountPercent: 10,
      active: true,
      createdAt: nowIso()
    }
  ];

  for (const pr of seedPromos) {
    promos.set(pr.id, pr);
  }

  reviews.push(
    {
      id: 'rev_1',
      productId: 'prod_panier_bio',
      shopId: 'shop_teranga_market',
      clientId: 'driver_modou',
      authorName: 'Fatou B.',
      rating: 5,
      comment: 'Produits très frais livrés en moins de 45 minutes aux Almadies.',
      createdAt: nowIso()
    },
    {
      id: 'rev_2',
      productId: 'prod_pack_pro_tech',
      shopId: 'shop_dakar_tech',
      clientId: 'merchant_aurum',
      authorName: 'Ibrahima S.',
      rating: 5,
      comment: 'Facture conforme et garantie vérifiée. Paiement Wave instantané.',
      createdAt: nowIso()
    }
  );

  // Sample active order ready for delivery so Drivers immediately have a live mission to test
  const sampleOrder: Order = {
    id: 'ord_demo_1042',
    clientId: 'admin_root',
    clientName: 'Pape Fall',
    clientPhone: '+221771000001',
    merchantId: 'merchant_teranga',
    shopId: 'shop_teranga_market',
    shopName: 'Teranga Marché Frais',
    items: [
      {
        productId: 'prod_panier_bio',
        name: 'Panier Tropical Bio & Huile Vierge',
        qty: 2,
        unitPrice: 15900,
        isWholesale: false,
        imageUrl: '/src/assets/images/shop_food_market_1797006196230.jpg'
      }
    ],
    subtotal: 31800,
    deliveryFee: 1500,
    discountAmount: 0,
    totalAmount: 33300,
    currency: 'XOF',
    paymentMethod: 'wave',
    paymentStatus: 'paid',
    deliveryMode: 'home',
    deliveryAddress: 'Plateau, Avenue Léopold Sédar Senghor',
    deliveryCity: 'Dakar',
    deliveryLat: 14.6696,
    deliveryLng: -17.4381,
    deliveryCode: '4829',
    status: 'ready_for_delivery',
    invoiceNumber: 'FAC-2026-1042',
    createdAt: nowIso(),
    updatedAt: nowIso()
  };
  orders.set(sampleOrder.id, sampleOrder);
}

seedInitialData();

function signSessionToken(uid: string): string {
  const payload = Buffer.from(JSON.stringify({ uid, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { uid?: string };
    return typeof parsed.uid === 'string' ? parsed.uid : null;
  } catch {
    return null;
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function cleanMediaUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  const limit = trimmed.startsWith('data:image/') ? 600_000 : 1024;
  return trimmed.slice(0, limit);
}

function isSafeHttpOrAssetUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/src/assets/') || url.startsWith('./src/assets/') || url.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const wsClients = new Set<{ ws: WebSocket; uid?: string }>();

  wss.on('connection', (ws) => {
    const clientEntry: { ws: WebSocket; uid?: string } = { ws };
    wsClients.add(clientEntry);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; uid?: string };
        if (msg.type === 'auth' && typeof msg.uid === 'string') {
          clientEntry.uid = msg.uid;
        }
      } catch {
        // Ignore malformed ws frame
      }
    });

    ws.on('close', () => {
      wsClients.delete(clientEntry);
    });
  });

  function broadcastEvent(type: string, payload: unknown, targetUids?: string[]) {
    const frame = JSON.stringify({ type, payload });
    for (const client of wsClients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;
      if (targetUids && targetUids.length > 0 && (!client.uid || !targetUids.includes(client.uid))) {
        continue;
      }
      client.ws.send(frame);
    }
  }

  function pushNotification(userId: string, title: string, body: string) {
    const notif: NotificationItem = {
      id: `notif_${crypto.randomBytes(6).toString('hex')}`,
      userId,
      title,
      body,
      read: false,
      createdAt: nowIso()
    };
    notifications.unshift(notif);
    broadcastEvent('notification:new', notif, [userId]);
  }

  function getAuthUser(req: express.Request): UserProfile | null {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    const uid = verifySessionToken(token);
    if (!uid) return null;
    return users.get(uid) || null;
  }

  // Auth routes
  app.post('/api/auth/register', (req, res) => {
    const firstName = cleanStr(req.body?.firstName, 80);
    const lastName = cleanStr(req.body?.lastName, 80);
    const email = cleanStr(req.body?.email, 160).toLowerCase();
    const phone = cleanStr(req.body?.phone, 32);
    const address = cleanStr(req.body?.address, 240);
    const city = cleanStr(req.body?.city, 80) || 'Dakar';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const requestedRole = req.body?.role as UserRole;
    const role: UserRole =
      requestedRole === 'merchant' || requestedRole === 'driver' || requestedRole === 'client'
        ? requestedRole
        : 'client';

    if (!firstName || !lastName || (!email && !phone) || password.length < 6) {
      res.status(400).json({ error: 'Veuillez renseigner nom, prénom, contact (e-mail ou téléphone) et mot de passe (6+ car.).' });
      return;
    }

    for (const acc of accounts.values()) {
      if ((email && acc.email === email) || (phone && acc.phone === phone)) {
        res.status(409).json({ error: 'Un compte existe déjà avec cet e-mail ou ce numéro de téléphone.' });
        return;
      }
    }

    const uid = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);

    accounts.set(uid, { uid, email, phone, passwordHash, salt });

    const finalRole: UserRole = email === ADMIN_EMAIL ? 'admin' : role;
    const profile: UserProfile = {
      uid,
      firstName,
      lastName,
      email,
      phone,
      address,
      city,
      lat: typeof req.body?.lat === 'number' ? req.body.lat : 14.7167,
      lng: typeof req.body?.lng === 'number' ? req.body.lng : -17.4677,
      role: finalRole,
      photoUrl: '',
      loyaltyPoints: 50,
      status: 'active',
      onboardingCompleted: Boolean(req.body?.onboardingCompleted),
      driverVehicle: cleanStr(req.body?.driverVehicle, 80),
      driverZone: cleanStr(req.body?.driverZone, 80),
      preferredLanguage: 'fr',
      preferredCurrency: 'XOF',
      createdAt: nowIso(),
      updatedAt: nowIso()
    };

    users.set(uid, profile);
    const token = signSessionToken(uid);
    res.json({ token, user: profile });
  });

  app.post('/api/auth/login', (req, res) => {
    const identifier = cleanStr(req.body?.identifier, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!identifier || !password) {
      res.status(400).json({ error: 'Identifiant et mot de passe requis.' });
      return;
    }

    let matchedAccount: AuthAccount | undefined;
    for (const acc of accounts.values()) {
      if (acc.email === identifier || acc.phone === identifier) {
        matchedAccount = acc;
        break;
      }
    }

    if (!matchedAccount) {
      res.status(401).json({ error: 'Identifiants invalides.' });
      return;
    }

    const candidateHash = hashPassword(password, matchedAccount.salt);
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(matchedAccount.passwordHash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Identifiants invalides.' });
      return;
    }

    const profile = users.get(matchedAccount.uid);
    if (!profile) {
      res.status(404).json({ error: 'Profil introuvable.' });
      return;
    }
    if (profile.status === 'suspended') {
      res.status(403).json({ error: 'Ce compte a été suspendu par l’administration.' });
      return;
    }

    const token = signSessionToken(profile.uid);
    res.json({ token, user: profile });
  });

  app.post('/api/auth/forgot-password', (req, res) => {
    const identifier = cleanStr(req.body?.identifier, 160).toLowerCase();
    let matched: AuthAccount | undefined;
    for (const acc of accounts.values()) {
      if (acc.email === identifier || acc.phone === identifier) {
        matched = acc;
        break;
      }
    }
    if (!matched) {
      res.status(404).json({ error: 'Aucun compte local trouvé pour cet identifiant.' });
      return;
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    resetTokens.set(identifier, {
      uid: matched.uid,
      code,
      expiresAt: Date.now() + 10 * 60 * 1000
    });
    res.json({ ok: true, verificationCodePreview: code });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const identifier = cleanStr(req.body?.identifier, 160).toLowerCase();
    const code = cleanStr(req.body?.code, 12);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const entry = resetTokens.get(identifier);
    if (!entry || entry.code !== code || entry.expiresAt < Date.now()) {
      res.status(400).json({ error: 'Code de réinitialisation invalide ou expiré.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' });
      return;
    }
    const acc = accounts.get(entry.uid);
    if (!acc) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    acc.salt = salt;
    acc.passwordHash = hashPassword(newPassword, salt);
    resetTokens.delete(identifier);
    res.json({ ok: true });
  });

  app.post('/api/auth/sync-firebase', (req, res) => {
    const uid = cleanStr(req.body?.uid, 128);
    if (!uid || !/^[a-zA-Z0-9_\-]+$/.test(uid)) {
      res.status(400).json({ error: 'UID invalide.' });
      return;
    }
    const email = cleanStr(req.body?.email, 160).toLowerCase();
    const existingUser = users.get(uid);
    const requestedRole = req.body?.role as UserRole;
    const safeRole: UserRole =
      email === ADMIN_EMAIL
        ? 'admin'
        : requestedRole === 'merchant' || requestedRole === 'driver' || requestedRole === 'client'
        ? requestedRole
        : existingUser?.role || 'client';

    const profile: UserProfile = {
      uid,
      firstName: cleanStr(req.body?.firstName, 80) || existingUser?.firstName || 'Utilisateur',
      lastName: cleanStr(req.body?.lastName, 80) || existingUser?.lastName || 'COM',
      email: email || existingUser?.email || '',
      phone: cleanStr(req.body?.phone, 32) || existingUser?.phone || '',
      address: cleanStr(req.body?.address, 240) || existingUser?.address || '',
      city: cleanStr(req.body?.city, 80) || existingUser?.city || 'Dakar',
      lat: typeof req.body?.lat === 'number' ? req.body.lat : existingUser?.lat || 14.7167,
      lng: typeof req.body?.lng === 'number' ? req.body.lng : existingUser?.lng || -17.4677,
      role: safeRole,
      photoUrl: isSafeHttpOrAssetUrl(cleanStr(req.body?.photoUrl, 512))
        ? cleanStr(req.body?.photoUrl, 512)
        : existingUser?.photoUrl || '',
      loyaltyPoints: existingUser?.loyaltyPoints ?? 50,
      status: existingUser?.status || 'active',
      onboardingCompleted:
        typeof req.body?.onboardingCompleted === 'boolean'
          ? req.body.onboardingCompleted
          : existingUser?.onboardingCompleted ?? false,
      driverVehicle: cleanStr(req.body?.driverVehicle, 80) || existingUser?.driverVehicle,
      driverZone: cleanStr(req.body?.driverZone, 80) || existingUser?.driverZone,
      preferredLanguage: existingUser?.preferredLanguage || 'fr',
      preferredCurrency: existingUser?.preferredCurrency || 'XOF',
      createdAt: existingUser?.createdAt || nowIso(),
      updatedAt: nowIso()
    };

    if (profile.status === 'suspended') {
      res.status(403).json({ error: 'Compte suspendu.' });
      return;
    }

    users.set(uid, profile);
    const token = signSessionToken(uid);
    res.json({ token, user: profile });
  });

  app.patch('/api/users/me', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const requestedRole = req.body?.role as UserRole | undefined;
    if (requestedRole && ['client', 'merchant', 'driver'].includes(requestedRole) && authUser.role !== 'admin') {
      authUser.role = requestedRole;
    }
    if (typeof req.body?.firstName === 'string' && req.body.firstName.trim()) {
      authUser.firstName = cleanStr(req.body.firstName, 80);
    }
    if (typeof req.body?.lastName === 'string' && req.body.lastName.trim()) {
      authUser.lastName = cleanStr(req.body.lastName, 80);
    }
    if (typeof req.body?.phone === 'string') authUser.phone = cleanStr(req.body.phone, 32);
    if (typeof req.body?.address === 'string') authUser.address = cleanStr(req.body.address, 240);
    if (typeof req.body?.city === 'string' && req.body.city.trim()) authUser.city = cleanStr(req.body.city, 80);
    if (typeof req.body?.lat === 'number') authUser.lat = req.body.lat;
    if (typeof req.body?.lng === 'number') authUser.lng = req.body.lng;
    if (typeof req.body?.photoUrl === 'string' && isSafeHttpOrAssetUrl(req.body.photoUrl)) {
      authUser.photoUrl = cleanStr(req.body.photoUrl, 512);
    }
    if (typeof req.body?.onboardingCompleted === 'boolean') {
      authUser.onboardingCompleted = req.body.onboardingCompleted;
    }
    if (typeof req.body?.driverVehicle === 'string') authUser.driverVehicle = cleanStr(req.body.driverVehicle, 80);
    if (typeof req.body?.driverZone === 'string') authUser.driverZone = cleanStr(req.body.driverZone, 80);
    authUser.updatedAt = nowIso();
    users.set(authUser.uid, authUser);
    res.json({ user: authUser });
  });

  // Marketplace Bootstrap
  app.get('/api/marketplace', (req, res) => {
    const hasAuthHeader = Boolean(req.headers.authorization?.startsWith('Bearer '));
    const authUser = getAuthUser(req);
    const activeShops = Array.from(shops.values()).filter(
      (s) => s.status === 'active' || (authUser && (s.ownerId === authUser.uid || authUser.role === 'admin'))
    );
    const activeProducts = Array.from(products.values()).filter(
      (p) => p.status === 'active' || (authUser && (p.ownerId === authUser.uid || authUser.role === 'admin'))
    );
    const activePromos = Array.from(promos.values()).filter(
      (pr) => pr.active || (authUser && (pr.ownerId === authUser.uid || authUser.role === 'admin'))
    );
    const userOrders = authUser
      ? Array.from(orders.values()).filter(
          (o) =>
            o.clientId === authUser.uid ||
            o.merchantId === authUser.uid ||
            o.driverId === authUser.uid ||
            (authUser.role === 'driver' && o.deliveryMode === 'home' && o.status === 'ready_for_delivery') ||
            authUser.role === 'admin'
        )
      : [];
    const userConversations = authUser
      ? Array.from(conversations.values()).filter(
          (c) => c.clientId === authUser.uid || c.merchantId === authUser.uid || authUser.role === 'admin'
        )
      : [];
    const userNotifications = authUser
      ? notifications.filter((n) => n.userId === authUser.uid).slice(0, 30)
      : [];
    const userReturns = authUser
      ? Array.from(returns.values()).filter(
          (r) => r.clientId === authUser.uid || r.merchantId === authUser.uid || authUser.role === 'admin'
        )
      : [];

    res.json({
      ...(hasAuthHeader ? { sessionValid: Boolean(authUser) } : {}),
      categories,
      shops: activeShops,
      products: activeProducts,
      promos: activePromos,
      reviews,
      orders: userOrders,
      conversations: userConversations,
      notifications: userNotifications,
      returns: userReturns
    });
  });

  // Shops CRUD
  app.post('/api/shops', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const name = cleanStr(req.body?.name, 120);
    const category = cleanStr(req.body?.category, 80);
    const city = cleanStr(req.body?.city, 80) || 'Dakar';
    if (name.length < 2 || !category) {
      res.status(400).json({ error: 'Nom de boutique et type de commerce requis.' });
      return;
    }
    const logoUrl = cleanMediaUrl(req.body?.logoUrl);
    const bannerUrl = cleanMediaUrl(req.body?.bannerUrl);

    const shop: Shop = {
      id: `shop_${crypto.randomBytes(6).toString('hex')}`,
      ownerId: authUser.uid,
      name,
      category,
      description: cleanStr(req.body?.description, 1000),
      logoUrl: isSafeHttpOrAssetUrl(logoUrl) ? logoUrl : '',
      bannerUrl: isSafeHttpOrAssetUrl(bannerUrl) ? bannerUrl : '',
      city,
      address: cleanStr(req.body?.address, 240) || authUser.address,
      lat: typeof req.body?.lat === 'number' ? req.body.lat : authUser.lat,
      lng: typeof req.body?.lng === 'number' ? req.body.lng : authUser.lng,
      isVerified: false,
      isSponsored: false,
      salesMode:
        req.body?.salesMode === 'wholesale' || req.body?.salesMode === 'both' ? req.body.salesMode : 'retail',
      rating: 5.0,
      reviewCount: 0,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso()
    };

    shops.set(shop.id, shop);
    if (authUser.role === 'client') {
      authUser.role = 'merchant';
      users.set(authUser.uid, authUser);
    }
    broadcastEvent('catalog:updated', { shop });
    res.status(201).json({ shop });
  });

  app.patch('/api/shops/:id', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const shop = shops.get(req.params.id);
    if (!shop) {
      res.status(404).json({ error: 'Boutique introuvable.' });
      return;
    }
    if (shop.ownerId !== authUser.uid && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) shop.name = cleanStr(req.body.name, 120);
    if (typeof req.body?.category === 'string' && req.body.category.trim()) shop.category = cleanStr(req.body.category, 80);
    if (typeof req.body?.description === 'string') shop.description = cleanStr(req.body.description, 1000);
    if (typeof req.body?.city === 'string' && req.body.city.trim()) shop.city = cleanStr(req.body.city, 80);
    if (typeof req.body?.address === 'string') shop.address = cleanStr(req.body.address, 240);
    if (typeof req.body?.logoUrl === 'string' && isSafeHttpOrAssetUrl(req.body.logoUrl)) {
      shop.logoUrl = cleanMediaUrl(req.body.logoUrl);
    }
    if (typeof req.body?.bannerUrl === 'string' && isSafeHttpOrAssetUrl(req.body.bannerUrl)) {
      shop.bannerUrl = cleanMediaUrl(req.body.bannerUrl);
    }
    if (typeof req.body?.isSponsored === 'boolean') shop.isSponsored = req.body.isSponsored;
    if (req.body?.salesMode === 'retail' || req.body?.salesMode === 'wholesale' || req.body?.salesMode === 'both') {
      shop.salesMode = req.body.salesMode;
    }
    shop.updatedAt = nowIso();
    shops.set(shop.id, shop);
    broadcastEvent('catalog:updated', { shop });
    res.json({ shop });
  });

  // Products CRUD
  app.post('/api/products', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const shopId = cleanStr(req.body?.shopId, 128);
    const shop = shops.get(shopId);
    if (!shop) {
      res.status(404).json({ error: 'Boutique introuvable.' });
      return;
    }
    if (shop.ownerId !== authUser.uid && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Vous ne possédez pas cette boutique.' });
      return;
    }
    const name = cleanStr(req.body?.name, 140);
    const price = Number(req.body?.price);
    const stock = Number(req.body?.stock ?? 10);
    if (name.length < 2 || !Number.isFinite(price) || price < 0 || !Number.isFinite(stock) || stock < 0) {
      res.status(400).json({ error: 'Nom, prix valide et stock requis.' });
      return;
    }
    const imageUrl = cleanMediaUrl(req.body?.imageUrl);
    const videoUrl = cleanStr(req.body?.videoUrl, 1024);

    const product: Product = {
      id: `prod_${crypto.randomBytes(6).toString('hex')}`,
      shopId: shop.id,
      ownerId: shop.ownerId,
      name,
      description: cleanStr(req.body?.description, 1500),
      category: cleanStr(req.body?.category, 80) || shop.category,
      price,
      promoPrice: Number.isFinite(Number(req.body?.promoPrice)) && Number(req.body?.promoPrice) > 0 ? Number(req.body.promoPrice) : undefined,
      wholesalePrice:
        Number.isFinite(Number(req.body?.wholesalePrice)) && Number(req.body?.wholesalePrice) > 0
          ? Number(req.body.wholesalePrice)
          : undefined,
      wholesaleMinQty:
        Number.isFinite(Number(req.body?.wholesaleMinQty)) && Number(req.body?.wholesaleMinQty) > 1
          ? Number(req.body.wholesaleMinQty)
          : undefined,
      currency: req.body?.currency === 'EUR' || req.body?.currency === 'USD' ? req.body.currency : 'XOF',
      stock: Math.floor(stock),
      imageUrl: isSafeHttpOrAssetUrl(imageUrl) ? imageUrl : '',
      videoUrl: isSafeHttpOrAssetUrl(videoUrl) ? videoUrl : '',
      negotiable: Boolean(req.body?.negotiable),
      isDealOfDay: Boolean(req.body?.isDealOfDay),
      salesCount: 0,
      rating: 5.0,
      reviewCount: 0,
      status: 'active',
      createdAt: nowIso(),
      updatedAt: nowIso()
    };

    products.set(product.id, product);
    broadcastEvent('catalog:updated', { product });
    res.status(201).json({ product });
  });

  app.patch('/api/products/:id', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const product = products.get(req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    if (product.ownerId !== authUser.uid && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) product.name = cleanStr(req.body.name, 140);
    if (typeof req.body?.description === 'string') product.description = cleanStr(req.body.description, 1500);
    if (Number.isFinite(Number(req.body?.price)) && Number(req.body.price) >= 0) product.price = Number(req.body.price);
    if (req.body?.promoPrice !== undefined) {
      const pp = Number(req.body.promoPrice);
      product.promoPrice = Number.isFinite(pp) && pp > 0 ? pp : undefined;
    }
    if (req.body?.wholesalePrice !== undefined) {
      const wp = Number(req.body.wholesalePrice);
      product.wholesalePrice = Number.isFinite(wp) && wp > 0 ? wp : undefined;
    }
    if (req.body?.wholesaleMinQty !== undefined) {
      const wq = Number(req.body.wholesaleMinQty);
      if (Number.isFinite(wq) && wq >= 1) product.wholesaleMinQty = Math.floor(wq);
    }
    if (Number.isFinite(Number(req.body?.stock)) && Number(req.body.stock) >= 0) {
      product.stock = Math.floor(Number(req.body.stock));
    }
    if (typeof req.body?.negotiable === 'boolean') product.negotiable = req.body.negotiable;
    if (typeof req.body?.isDealOfDay === 'boolean') product.isDealOfDay = req.body.isDealOfDay;
    if (typeof req.body?.imageUrl === 'string' && isSafeHttpOrAssetUrl(req.body.imageUrl)) {
      product.imageUrl = cleanMediaUrl(req.body.imageUrl);
    }
    if (typeof req.body?.videoUrl === 'string' && isSafeHttpOrAssetUrl(req.body.videoUrl)) {
      product.videoUrl = cleanStr(req.body.videoUrl, 1024);
    }
    product.updatedAt = nowIso();
    products.set(product.id, product);
    broadcastEvent('catalog:updated', { product });
    res.json({ product });
  });

  app.delete('/api/products/:id', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const product = products.get(req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    if (product.ownerId !== authUser.uid && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    products.delete(product.id);
    broadcastEvent('catalog:updated', { deletedProductId: product.id });
    res.json({ ok: true });
  });

  // Orders & Checkout
  app.post('/api/orders', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Connectez-vous pour commander.' });
      return;
    }

    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Le panier est vide.' });
      return;
    }

    // Group items by shop so each merchant receives their order cleanly
    const groupedByShop = new Map<string, { shop: Shop; items: Order['items']; subtotal: number }>();

    for (const raw of rawItems) {
      const prod = products.get(cleanStr(raw?.productId, 128));
      const qty = Math.max(1, Math.floor(Number(raw?.qty || 1)));
      if (!prod) continue;
      if (prod.stock < qty) {
        res.status(400).json({ error: `Stock insuffisant pour ${prod.name}.` });
        return;
      }
      const shop = shops.get(prod.shopId);
      if (!shop) continue;

      const isWholesale = Boolean(prod.wholesalePrice && prod.wholesaleMinQty && qty >= prod.wholesaleMinQty);
      const negotiatedPrice = Number(raw?.negotiatedPrice);
      let unitPrice = prod.promoPrice && prod.promoPrice < prod.price ? prod.promoPrice : prod.price;
      if (isWholesale && prod.wholesalePrice) unitPrice = prod.wholesalePrice;
      if (Number.isFinite(negotiatedPrice) && negotiatedPrice > 0 && prod.negotiable) {
        unitPrice = negotiatedPrice;
      }

      const bucket = groupedByShop.get(shop.id) || { shop, items: [], subtotal: 0 };
      bucket.items.push({
        productId: prod.id,
        name: prod.name,
        qty,
        unitPrice,
        isWholesale,
        imageUrl: prod.imageUrl
      });
      bucket.subtotal += unitPrice * qty;
      groupedByShop.set(shop.id, bucket);
    }

    if (groupedByShop.size === 0) {
      res.status(400).json({ error: 'Aucun produit valide dans la commande.' });
      return;
    }

    const deliveryMode = req.body?.deliveryMode === 'pickup' ? 'pickup' : 'home';
    const deliveryAddress = cleanStr(req.body?.deliveryAddress, 240) || authUser.address || 'Dakar Centre';
    const deliveryCity = cleanStr(req.body?.deliveryCity, 80) || authUser.city || 'Dakar';
    const deliveryLat = typeof req.body?.deliveryLat === 'number' ? req.body.deliveryLat : authUser.lat;
    const deliveryLng = typeof req.body?.deliveryLng === 'number' ? req.body.deliveryLng : authUser.lng;

    const paymentMethod = ['wave', 'orange_money', 'free_money', 'card', 'cash_on_delivery'].includes(
      req.body?.paymentMethod
    )
      ? req.body.paymentMethod
      : 'cash_on_delivery';

    const promoCodeStr = cleanStr(req.body?.promoCode, 32).toUpperCase();
    let promoDiscountPct = 0;
    if (promoCodeStr) {
      for (const pr of promos.values()) {
        if (pr.active && pr.code.toUpperCase() === promoCodeStr) {
          promoDiscountPct = pr.discountPercent;
          break;
        }
      }
    }

    const useLoyaltyPoints = Boolean(req.body?.useLoyaltyPoints);
    let availablePointsDiscount = useLoyaltyPoints ? Math.min(authUser.loyaltyPoints * 25, 5000) : 0;

    const createdOrders: Order[] = [];

    for (const { shop, items, subtotal } of groupedByShop.values()) {
      const distKm = haversineKm(shop.lat, shop.lng, deliveryLat, deliveryLng);
      const deliveryFee =
        deliveryMode === 'pickup' ? 0 : Math.min(5000, Math.max(1000, Math.round(1000 + distKm * 180)));

      const promoDiscount = Math.round((subtotal * promoDiscountPct) / 100);
      const pointsApplied = Math.min(availablePointsDiscount, Math.max(0, subtotal - promoDiscount));
      availablePointsDiscount -= pointsApplied;
      const discountAmount = promoDiscount + pointsApplied;
      const totalAmount = Math.max(0, subtotal - discountAmount + deliveryFee);

      // Deduct stock
      for (const item of items) {
        const prod = products.get(item.productId);
        if (prod) {
          prod.stock = Math.max(0, prod.stock - item.qty);
          prod.salesCount += item.qty;
          products.set(prod.id, prod);
        }
      }

      const orderId = `ord_${crypto.randomBytes(6).toString('hex')}`;
      const order: Order = {
        id: orderId,
        clientId: authUser.uid,
        clientName: `${authUser.firstName} ${authUser.lastName}`,
        clientPhone: authUser.phone || 'Non renseigné',
        merchantId: shop.ownerId,
        shopId: shop.id,
        shopName: shop.name,
        items,
        subtotal,
        deliveryFee,
        discountAmount,
        totalAmount,
        currency: 'XOF',
        paymentMethod,
        paymentStatus: paymentMethod === 'cash_on_delivery' ? 'pending' : 'paid',
        deliveryMode,
        deliveryAddress,
        deliveryCity,
        deliveryLat,
        deliveryLng,
        deliveryCode: String(Math.floor(1000 + Math.random() * 9000)),
        status: 'pending',
        invoiceNumber: `FAC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`,
        createdAt: nowIso(),
        updatedAt: nowIso()
      };

      orders.set(order.id, order);
      createdOrders.push(order);

      pushNotification(
        shop.ownerId,
        'Nouvelle commande reçue',
        `${order.invoiceNumber} — ${order.totalAmount.toLocaleString()} XOF (${order.items.length} article(s))`
      );
      broadcastEvent('order:updated', order, [authUser.uid, shop.ownerId]);
    }

    // Update loyalty points
    if (useLoyaltyPoints) {
      authUser.loyaltyPoints = Math.max(0, authUser.loyaltyPoints - 100);
    }
    authUser.loyaltyPoints += createdOrders.length * 25;
    users.set(authUser.uid, authUser);

    res.status(201).json({ orders: createdOrders, loyaltyPoints: authUser.loyaltyPoints });
  });

  app.patch('/api/orders/:id/status', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const order = orders.get(req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    const nextStatus = req.body?.status as OrderStatus;
    const validStatuses: OrderStatus[] = [
      'pending',
      'accepted',
      'rejected',
      'ready_for_delivery',
      'in_transit',
      'delivered',
      'cancelled'
    ];
    if (!validStatuses.includes(nextStatus)) {
      res.status(400).json({ error: 'Statut invalide.' });
      return;
    }

    if (['delivered', 'cancelled', 'rejected'].includes(order.status) && authUser.role !== 'admin') {
      res.status(409).json({ error: 'Cette commande est déjà finalisée.' });
      return;
    }

    const isMerchant = order.merchantId === authUser.uid;
    const isClient = order.clientId === authUser.uid;
    const isDriver = authUser.role === 'driver' || order.driverId === authUser.uid;

    if (authUser.role !== 'admin') {
      if (isMerchant && ['accepted', 'rejected', 'ready_for_delivery', 'delivered'].includes(nextStatus)) {
        order.status = nextStatus;
        if (nextStatus === 'delivered' && order.deliveryMode === 'pickup') {
          order.paymentStatus = 'paid';
        }
      } else if (
        isDriver &&
        order.deliveryMode === 'home' &&
        (nextStatus === 'in_transit' || nextStatus === 'delivered')
      ) {
        if (nextStatus === 'delivered') {
          const pin = cleanStr(req.body?.deliveryCode, 10);
          if (pin && pin !== order.deliveryCode) {
            res.status(400).json({ error: 'Code de confirmation client incorrect.' });
            return;
          }
          order.paymentStatus = 'paid';
        }
        order.driverId = authUser.uid;
        order.driverName = `${authUser.firstName} ${authUser.lastName}`;
        order.status = nextStatus;
      } else if (isClient && order.status === 'pending' && nextStatus === 'cancelled') {
        order.status = 'cancelled';
      } else {
        res.status(403).json({ error: 'Transition de statut non autorisée pour votre rôle.' });
        return;
      }
    } else {
      order.status = nextStatus;
    }

    order.updatedAt = nowIso();
    orders.set(order.id, order);

    pushNotification(
      order.clientId,
      `Commande ${order.invoiceNumber}`,
      `Statut mis à jour : ${order.status.replace(/_/g, ' ')}`
    );
    if (order.status === 'ready_for_delivery' && order.deliveryMode === 'home') {
      // Broadcast to all connected drivers
      const driverIds = Array.from(users.values())
        .filter((u) => u.role === 'driver')
        .map((u) => u.uid);
      broadcastEvent('order:updated', order, [...driverIds, order.clientId, order.merchantId]);
    } else {
      broadcastEvent('order:updated', order, [order.clientId, order.merchantId, ...(order.driverId ? [order.driverId] : [])]);
    }

    res.json({ order });
  });

  // Reviews
  app.post('/api/reviews', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const product = products.get(cleanStr(req.body?.productId, 128));
    if (!product) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    const rating = Math.min(5, Math.max(1, Math.round(Number(req.body?.rating || 5))));
    const comment = cleanStr(req.body?.comment, 800);
    if (!comment) {
      res.status(400).json({ error: 'Veuillez écrire un commentaire.' });
      return;
    }
    const review: Review = {
      id: `rev_${crypto.randomBytes(6).toString('hex')}`,
      productId: product.id,
      shopId: product.shopId,
      clientId: authUser.uid,
      authorName: `${authUser.firstName} ${authUser.lastName.charAt(0)}.`,
      rating,
      comment,
      createdAt: nowIso()
    };
    reviews.unshift(review);

    const productReviews = reviews.filter((r) => r.productId === product.id);
    product.reviewCount = productReviews.length;
    product.rating = Number((productReviews.reduce((s, r) => s + r.rating, 0) / productReviews.length).toFixed(1));
    products.set(product.id, product);

    broadcastEvent('catalog:updated', { product, review });
    res.status(201).json({ review });
  });

  // Real-time Messaging & Price Negotiation
  app.post('/api/conversations', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const shop = shops.get(cleanStr(req.body?.shopId, 128));
    if (!shop) {
      res.status(404).json({ error: 'Boutique introuvable.' });
      return;
    }
    const existingConv = Array.from(conversations.values()).find(
      (c) => c.clientId === authUser.uid && c.shopId === shop.id
    );
    if (existingConv) {
      res.json({ conversation: existingConv });
      return;
    }
    const conv: Conversation = {
      id: `conv_${crypto.randomBytes(6).toString('hex')}`,
      clientId: authUser.uid,
      clientName: `${authUser.firstName} ${authUser.lastName}`,
      merchantId: shop.ownerId,
      shopId: shop.id,
      shopName: shop.name,
      lastMessage: '',
      updatedAt: nowIso(),
      messages: []
    };
    conversations.set(conv.id, conv);
    res.status(201).json({ conversation: conv });
  });

  app.post('/api/conversations/:id/messages', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const conv = conversations.get(req.params.id);
    if (!conv) {
      res.status(404).json({ error: 'Conversation introuvable.' });
      return;
    }
    if (conv.clientId !== authUser.uid && conv.merchantId !== authUser.uid && authUser.role !== 'admin') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }

    const text = cleanStr(req.body?.text, 1000);
    const imageUrl = cleanStr(req.body?.imageUrl, 200000); // allow small data URI or URL
    const offerPrice = Number(req.body?.offerPrice);
    const offerProductId = cleanStr(req.body?.offerProductId, 128);
    const offerProduct = offerProductId ? products.get(offerProductId) : undefined;

    if (!text && !imageUrl && !Number.isFinite(offerPrice)) {
      res.status(400).json({ error: 'Message vide.' });
      return;
    }

    const msg: ChatMessage = {
      id: `msg_${crypto.randomBytes(6).toString('hex')}`,
      conversationId: conv.id,
      senderId: authUser.uid,
      senderName: `${authUser.firstName} ${authUser.lastName}`,
      text: text || (offerProduct ? `Offre de négociation pour ${offerProduct.name}` : 'Photo envoyée'),
      imageUrl: isSafeHttpOrAssetUrl(imageUrl) ? imageUrl : undefined,
      offerPrice: Number.isFinite(offerPrice) && offerPrice > 0 ? offerPrice : undefined,
      offerProductId: offerProduct?.id,
      offerProductName: offerProduct?.name,
      offerStatus: Number.isFinite(offerPrice) && offerPrice > 0 ? 'pending' : 'none',
      createdAt: nowIso()
    };

    conv.messages.push(msg);
    conv.lastMessage = msg.text;
    conv.updatedAt = nowIso();
    conversations.set(conv.id, conv);

    const recipientId = authUser.uid === conv.clientId ? conv.merchantId : conv.clientId;
    pushNotification(recipientId, `Message de ${msg.senderName}`, msg.text);
    broadcastEvent('chat:message', { conversation: conv, message: msg }, [conv.clientId, conv.merchantId]);
    res.status(201).json({ message: msg, conversation: conv });
  });

  app.patch('/api/conversations/:id/offers/:msgId', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const conv = conversations.get(req.params.id);
    if (!conv || (conv.merchantId !== authUser.uid && authUser.role !== 'admin')) {
      res.status(403).json({ error: 'Seul le commerçant peut répondre à une négociation.' });
      return;
    }
    const msg = conv.messages.find((m) => m.id === req.params.msgId);
    if (!msg) {
      res.status(404).json({ error: 'Offre introuvable.' });
      return;
    }
    const decision = req.body?.status === 'accepted' ? 'accepted' : 'rejected';
    msg.offerStatus = decision;
    conv.updatedAt = nowIso();
    broadcastEvent('chat:message', { conversation: conv, message: msg }, [conv.clientId, conv.merchantId]);
    pushNotification(
      conv.clientId,
      decision === 'accepted' ? 'Offre de prix acceptée' : 'Offre de prix refusée',
      `${conv.shopName} a ${decision === 'accepted' ? 'accepté' : 'refusé'} votre proposition (${msg.offerPrice?.toLocaleString()} XOF).`
    );
    res.json({ message: msg });
  });

  // Promos, Returns, Reports, Notifications
  app.post('/api/promos', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const code = cleanStr(req.body?.code, 32).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const discountPercent = Math.min(90, Math.max(1, Math.round(Number(req.body?.discountPercent || 10))));
    if (code.length < 3) {
      res.status(400).json({ error: 'Code promo invalide (3 caractères min).' });
      return;
    }
    const promo: PromoCode = {
      id: `promo_${crypto.randomBytes(5).toString('hex')}`,
      code,
      ownerId: authUser.uid,
      shopId: cleanStr(req.body?.shopId, 128) || undefined,
      discountPercent,
      active: true,
      createdAt: nowIso()
    };
    promos.set(promo.id, promo);
    broadcastEvent('catalog:updated', { promo });
    res.status(201).json({ promo });
  });

  app.post('/api/returns', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const order = orders.get(cleanStr(req.body?.orderId, 128));
    if (!order || order.clientId !== authUser.uid) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    const reason = cleanStr(req.body?.reason, 500);
    if (reason.length < 3) {
      res.status(400).json({ error: 'Motif requis.' });
      return;
    }
    const ret: ReturnRequest = {
      id: `ret_${crypto.randomBytes(5).toString('hex')}`,
      orderId: order.id,
      invoiceNumber: order.invoiceNumber,
      clientId: authUser.uid,
      merchantId: order.merchantId,
      reason,
      status: 'requested',
      createdAt: nowIso(),
      updatedAt: nowIso()
    };
    returns.set(ret.id, ret);
    pushNotification(order.merchantId, 'Demande de retour', `${order.invoiceNumber} — ${reason}`);
    res.status(201).json({ returnRequest: ret });
  });

  app.patch('/api/returns/:id', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const ret = returns.get(req.params.id);
    if (!ret || (ret.merchantId !== authUser.uid && authUser.role !== 'admin')) {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const next = req.body?.status;
    if (!['approved', 'refunded', 'rejected'].includes(next)) {
      res.status(400).json({ error: 'Statut invalide.' });
      return;
    }
    ret.status = next;
    ret.updatedAt = nowIso();
    if (next === 'refunded') {
      const ord = orders.get(ret.orderId);
      if (ord) {
        ord.paymentStatus = 'refunded';
        orders.set(ord.id, ord);
      }
    }
    pushNotification(ret.clientId, `Retour ${ret.invoiceNumber}`, `Statut : ${next}`);
    res.json({ returnRequest: ret });
  });

  app.post('/api/reports', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const report: ReportItem = {
      id: `rep_${crypto.randomBytes(5).toString('hex')}`,
      reporterId: authUser.uid,
      reporterName: `${authUser.firstName} ${authUser.lastName}`,
      targetId: cleanStr(req.body?.targetId, 128),
      targetName: cleanStr(req.body?.targetName, 120),
      targetType: ['shop', 'product', 'user'].includes(req.body?.targetType) ? req.body.targetType : 'shop',
      reason: cleanStr(req.body?.reason, 500),
      status: 'open',
      createdAt: nowIso()
    };
    reports.set(report.id, report);
    res.status(201).json({ report });
  });

  app.patch('/api/notifications/:id/read', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const notif = notifications.find((n) => n.id === req.params.id && n.userId === authUser.uid);
    if (notif) notif.read = true;
    res.json({ ok: true });
  });

  // Admin Console Routes
  app.get('/api/admin/overview', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser || authUser.role !== 'admin') {
      res.status(403).json({ error: 'Espace réservé aux administrateurs.' });
      return;
    }
    const allOrders = Array.from(orders.values());
    const totalRevenue = allOrders.filter((o) => o.status !== 'rejected' && o.status !== 'cancelled').reduce((s, o) => s + o.totalAmount, 0);
    res.json({
      users: Array.from(users.values()),
      shops: Array.from(shops.values()),
      orders: allOrders,
      reports: Array.from(reports.values()),
      categories,
      stats: {
        usersCount: users.size,
        shopsCount: shops.size,
        productsCount: products.size,
        ordersCount: orders.size,
        totalRevenue
      }
    });
  });

  app.patch('/api/admin/users/:id', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser || authUser.role !== 'admin') {
      res.status(403).json({ error: 'Accès administrateur requis.' });
      return;
    }
    const target = users.get(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    if (req.body?.status === 'active' || req.body?.status === 'suspended') {
      target.status = req.body.status;
    }
    if (['client', 'merchant', 'driver', 'admin'].includes(req.body?.role)) {
      target.role = req.body.role;
    }
    target.updatedAt = nowIso();
    users.set(target.uid, target);
    res.json({ user: target });
  });

  app.patch('/api/admin/shops/:id', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser || authUser.role !== 'admin') {
      res.status(403).json({ error: 'Accès administrateur requis.' });
      return;
    }
    const shop = shops.get(req.params.id);
    if (!shop) {
      res.status(404).json({ error: 'Boutique introuvable.' });
      return;
    }
    if (typeof req.body?.isVerified === 'boolean') shop.isVerified = req.body.isVerified;
    if (typeof req.body?.isSponsored === 'boolean') shop.isSponsored = req.body.isSponsored;
    if (req.body?.status === 'active' || req.body?.status === 'suspended') shop.status = req.body.status;
    shop.updatedAt = nowIso();
    shops.set(shop.id, shop);
    broadcastEvent('catalog:updated', { shop });
    res.json({ shop });
  });

  app.patch('/api/admin/reports/:id', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser || authUser.role !== 'admin') {
      res.status(403).json({ error: 'Accès administrateur requis.' });
      return;
    }
    const report = reports.get(req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Signalement introuvable.' });
      return;
    }
    if (['open', 'resolved', 'dismissed'].includes(req.body?.status)) {
      report.status = req.body.status;
    }
    res.json({ report });
  });

  app.post('/api/admin/categories', (req, res) => {
    const authUser = getAuthUser(req);
    if (!authUser || authUser.role !== 'admin') {
      res.status(403).json({ error: 'Accès administrateur requis.' });
      return;
    }
    const labelFr = cleanStr(req.body?.labelFr, 80);
    const labelEn = cleanStr(req.body?.labelEn, 80) || labelFr;
    const labelWo = cleanStr(req.body?.labelWo, 80) || labelFr;
    if (labelFr.length < 2) {
      res.status(400).json({ error: 'Nom de catégorie requis.' });
      return;
    }
    const cat: BusinessCategory = {
      id: labelFr.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      labelFr,
      labelEn,
      labelWo
    };
    categories.push(cat);
    res.status(201).json({ category: cat, categories });
  });

  // Vite Dev Middleware or Static Production Build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build introuvable.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`COM.COMMERCE server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
