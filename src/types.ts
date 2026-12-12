export type UserRole = 'client' | 'merchant' | 'driver' | 'admin';
export type Language = 'fr' | 'en' | 'wo';
export type Currency = 'XOF' | 'EUR' | 'USD';
export type PaymentMethod = 'wave' | 'orange_money' | 'free_money' | 'card' | 'cash_on_delivery';
export type DeliveryMode = 'home' | 'pickup';
export type OrderStatus =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'ready_for_delivery'
  | 'in_transit'
  | 'delivered'
  | 'cancelled';

export interface BusinessCategory {
  id: string;
  labelFr: string;
  labelEn: string;
  labelWo: string;
}

export const BUSINESS_CATEGORIES: BusinessCategory[] = [
  { id: 'alimentation', labelFr: 'Alimentation et supermarchés', labelEn: 'Food & Supermarkets', labelWo: 'Ndam ak Marxe' },
  { id: 'vetements', labelFr: 'Vêtements et chaussures', labelEn: 'Clothing & Footwear', labelWo: 'Yéré ak Dall' },
  { id: 'telephones', labelFr: 'Téléphones et accessoires', labelEn: 'Phones & Accessories', labelWo: 'Telefon ak Jumtukaay' },
  { id: 'electronique', labelFr: 'Électronique et informatique', labelEn: 'Electronics & Computing', labelWo: 'Ordinatër ak Elektronig' },
  { id: 'restaurants', labelFr: 'Restaurants et fast-foods', labelEn: 'Restaurants & Fast-Food', labelWo: 'Restoraa ak Lekk' },
  { id: 'pharmacies', labelFr: 'Pharmacies', labelEn: 'Pharmacies', labelWo: 'Farmasi' },
  { id: 'cosmetiques', labelFr: 'Cosmétiques et parfumerie', labelEn: 'Cosmetics & Perfumery', labelWo: 'Kosemetik ak Latkoloñ' },
  { id: 'meubles', labelFr: 'Meubles et décoration', labelEn: 'Furniture & Decor', labelWo: 'Mëbël ak Dekor' },
  { id: 'materiaux', labelFr: 'Matériaux de construction', labelEn: 'Construction Materials', labelWo: 'Jumtukaayu Tabax' },
  { id: 'librairies', labelFr: 'Librairies et fournitures scolaires', labelEn: 'Bookstores & School Supplies', labelWo: 'Téere ak Kayit' },
  { id: 'pieces_auto', labelFr: 'Pièces automobiles', labelEn: 'Auto Parts', labelWo: 'Piyesu Oto' },
  { id: 'agricole', labelFr: 'Produits agricoles', labelEn: 'Agricultural Products', labelWo: 'Mbay mi' },
  { id: 'grossistes', labelFr: 'Grossistes et détaillants', labelEn: 'Wholesalers & Retailers', labelWo: 'Jënd ak Jaay yu Mag' },
  { id: 'autres', labelFr: 'Autres commerces', labelEn: 'Other Businesses', labelWo: 'Yeneen Jëfandikoo' }
];

export interface UserProfile {
  uid: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  role: UserRole;
  photoUrl: string;
  loyaltyPoints: number;
  status: 'active' | 'suspended';
  onboardingCompleted: boolean;
  driverVehicle?: string;
  driverZone?: string;
  preferredLanguage: Language;
  preferredCurrency: Currency;
  createdAt: string;
  updatedAt: string;
}

export interface Shop {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  description: string;
  logoUrl: string;
  bannerUrl: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  isVerified: boolean;
  isSponsored: boolean;
  salesMode: 'retail' | 'wholesale' | 'both';
  rating: number;
  reviewCount: number;
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  shopId: string;
  ownerId: string;
  name: string;
  description: string;
  category: string;
  price: number;
  promoPrice?: number;
  wholesalePrice?: number;
  wholesaleMinQty?: number;
  currency: Currency;
  stock: number;
  imageUrl: string;
  galleryUrls?: string[];
  videoUrl?: string;
  negotiable: boolean;
  isDealOfDay: boolean;
  salesCount: number;
  rating: number;
  reviewCount: number;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  qty: number;
  unitPrice: number;
  isWholesale: boolean;
  imageUrl: string;
}

export interface Order {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  merchantId: string;
  shopId: string;
  shopName: string;
  driverId?: string;
  driverName?: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  totalAmount: number;
  currency: Currency;
  paymentMethod: PaymentMethod;
  paymentStatus: 'pending' | 'paid' | 'refunded';
  deliveryMode: DeliveryMode;
  deliveryAddress: string;
  deliveryCity: string;
  deliveryLat?: number;
  deliveryLng?: number;
  deliveryCode: string;
  status: OrderStatus;
  invoiceNumber: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  text: string;
  imageUrl?: string;
  offerPrice?: number;
  offerProductId?: string;
  offerProductName?: string;
  offerStatus: 'none' | 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface Conversation {
  id: string;
  clientId: string;
  clientName: string;
  merchantId: string;
  shopId: string;
  shopName: string;
  lastMessage: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface Review {
  id: string;
  productId: string;
  shopId: string;
  clientId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface PromoCode {
  id: string;
  code: string;
  ownerId: string;
  shopId?: string;
  discountPercent: number;
  active: boolean;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  reporterName: string;
  targetId: string;
  targetName: string;
  targetType: 'shop' | 'product' | 'user';
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface ReturnRequest {
  id: string;
  orderId: string;
  invoiceNumber: string;
  clientId: string;
  merchantId: string;
  reason: string;
  status: 'requested' | 'approved' | 'refunded' | 'rejected';
  createdAt: string;
  updatedAt: string;
}
