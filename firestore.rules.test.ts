/**
 * Security Rules Verification Suite (Dirty Dozen Invariants)
 * Validates that every adversarial payload violates the Eight Pillars and is rejected.
 */

export interface DirtyDozenCheck {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCheck[] = [
  {
    id: 1,
    name: 'Self-Assigned Admin Role on User Create',
    collection: '/users/{userId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedByRule: "incoming().role in ['client', 'merchant', 'driver'] && incoming().status == 'active'"
  },
  {
    id: 2,
    name: 'Privilege & Loyalty Points Escalation on User Update',
    collection: '/users/{userId}',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    enforcedByRule: "affectedKeys().hasOnly(['firstName', 'lastName', 'phone', 'address', 'city', 'lat', 'lng', 'photoUrl', 'onboardingCompleted', 'preferredLanguage', 'preferredCurrency', 'role', 'updatedAt']) && incoming().role != 'admin'"
  },
  {
    id: 3,
    name: 'Cross-User PII Read on /users/{userId}',
    collection: '/users/{userId}',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isOwner(userId) || isAdmin()'
  },
  {
    id: 4,
    name: 'Shadow Field Injection on Shop Create',
    collection: '/shops/{shopId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidShop(incoming()) && incoming().isVerified == false && incoming().isSponsored == false'
  },
  {
    id: 5,
    name: 'Orphaned Product Creation on Unowned Shop',
    collection: '/products/{productId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedByRule: "exists(/databases/$(database)/documents/shops/$(incoming().shopId)) && get(/databases/$(database)/documents/shops/$(incoming().shopId)).data.ownerId == request.auth.uid"
  },
  {
    id: 6,
    name: 'Spoofed Owner ID on Shop Create',
    collection: '/shops/{shopId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().ownerId == request.auth.uid'
  },
  {
    id: 7,
    name: 'Unverified Email Write on Review Create',
    collection: '/reviews/{reviewId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedUser()'
  },
  {
    id: 8,
    name: 'Path Variable ID Poisoning',
    collection: '/products/{productId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidId(productId)'
  },
  {
    id: 9,
    name: 'Terminal Order State Tampering',
    collection: '/orders/{orderId}',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    enforcedByRule: "!(existing().status in ['delivered', 'cancelled', 'rejected'])"
  },
  {
    id: 10,
    name: 'Unscoped Order List Scraping',
    collection: '/orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    enforcedByRule: "resource.data.clientId == request.auth.uid || resource.data.merchantId == request.auth.uid || resource.data.driverId == request.auth.uid || (resource.data.deliveryMode == 'home' && resource.data.status == 'ready_for_delivery') || isAdmin()"
  },
  {
    id: 11,
    name: 'Outsider Message Injection in Conversation Subcollection',
    collection: '/conversations/{convId}/messages/{messageId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isConversationMember(convId)'
  },
  {
    id: 12,
    name: 'Client Timestamp Forgery on Order Create',
    collection: '/orders/{orderId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().createdAt == request.time && incoming().updatedAt == request.time'
  }
];
