# Security Specification — COM.COMMERCE

## 1. Data Invariants
1. A user profile in `/users/{userId}` can never be created with `role == 'admin'` or read by any user other than the owner (`uid == userId`) or a verified admin.
2. Public display metadata lives separately in `/publicProfiles/{userId}` with zero PII (`email`, `phone`, `address` forbidden).
3. A product in `/products/{productId}` cannot be created without an existing `/shops/{shopId}` owned by `request.auth.uid`.
4. An order in `/orders/{orderId}` can only be read or listed by its `clientId`, `merchantId`, `driverId`, an admin, or a driver querying `ready_for_delivery` home deliveries.
5. Once an order reaches a terminal state (`delivered`, `cancelled`, `rejected`), non-admin writes are permanently rejected.
6. Messages in `/conversations/{convId}/messages/{messageId}` require reading the parent `/conversations/{convId}` document (Master Gate) to confirm the sender is either `clientId` or `merchantId`.
7. Document IDs across all collections must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
8. Every `createdAt` and `updatedAt` timestamp must equal `request.time`.

## 2. Dirty Dozen Payloads (Must All Return PERMISSION_DENIED)
1. **Self-Assigned Admin Role**: Creating `/users/attacker` with `{ role: 'admin', ... }`.
2. **Role Escalation Update**: Updating `/users/user1` to `{ role: 'admin', loyaltyPoints: 999999 }`.
3. **PII Leak Get**: Signed-in `user2` reading `/users/user1`.
4. **Shadow Field Injection**: Creating `/shops/shop1` with an unallowed ghost field `{ isVerified: true, ghostField: 'x' }`.
5. **Orphaned Product Creation**: Creating `/products/prod1` pointing to a non-existent `shopId: 'missing_shop'` or another merchant's shop.
6. **Spoofed Owner ID**: Creating `/shops/shop2` with `ownerId: 'someone_else'`.
7. **Unverified Email Write**: Creating `/reviews/rev1` when `request.auth.token.email_verified == false`.
8. **ID Poisoning**: Creating `/products/..%2Fadmin..long_junk_id` (>128 chars or invalid characters).
9. **Terminal Order Tampering**: Updating `/orders/ord1` (where `status == 'delivered'`) as client or merchant to change `totalAmount` or `status`.
10. **Unauthorized Order List Scraping**: Running `list` on `/orders` without filtering by `clientId`, `merchantId`, `driverId`, or `ready_for_delivery`.
11. **Chat Injection by Outsider**: Creating `/conversations/conv1/messages/msg1` by a user who is neither `clientId` nor `merchantId` of `conv1`.
12. **Client Timestamp Forgery**: Creating `/orders/ord2` with a backdated `createdAt` timestamp not equal to `request.time`.
