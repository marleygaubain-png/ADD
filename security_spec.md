# Security Specification: Booked Solid Systems

## 1. Data Invariants

1. **Identity & Role Isolation (`users/{userId}`)**: A user can only read or update their own user profile (`request.auth.uid == userId`), and can never self-assign `role: "admin"`. Only verified admins (`marleygaubain@gmail.com` with `email_verified == true` or documents in `admins/{uid}`) may hold or modify elevated roles.
2. **Engine Ownership (`engines/{userId}`)**: Booking engine pricing, free-mile cutoffs, and mileage fees can only be read or mutated by the matching owner (`userId == request.auth.uid`) or a verified admin.
3. **Job Booking Integrity & Terminal Locking (`bookings/{bookingId}`)**: Every job booking belongs to a single `ownerId == request.auth.uid`. Once a booking reaches a terminal status (`completed` or `declined`), non-admin updates are blocked to preserve financial audit history.
4. **Lead PII Protection (`leads/{leadId}`)**: Preview leads contain business contact information (`contact`). Reading, listing, updating, or deleting leads is restricted strictly to the lead's authenticated `ownerId` or a verified admin. Public unauthenticated lead creation is forbidden from reading back any documents and is strictly bounded by field allowlists, max lengths, and `status == 'new'`.
5. **Subscription & Immutable Invoices (`subscriptions/{userId}`, `invoices/{invoiceId}`)**: Users can only read/manage their own subscription record and view their own billing invoices. Invoices are immutable after creation (non-admins cannot edit or delete historical receipts).
6. **Temporal & Structural Integrity**: Every `createdAt` and `updatedAt` timestamp must match `request.time` (server timestamp). Every string field has strict `.size()` bounds matching `firebase-blueprint.json`, and every document ID matches `^[a-zA-Z0-9_-]{1,128}$`.
7. **Referral Maintenance Coupons (`coupons/{couponId}`)**: Only verified agency admins can create (`issue`) a free-month maintenance coupon (after a referred customer signs up and has their site build accepted). Owning clients (`ownerId == request.auth.uid`) may read their own coupons and perform a single one-time transition from `status == 'available'` to `status == 'redeemed'` with strict `affectedKeys().hasOnly(...)` allowlisting and terminal locking once redeemed.
8. **Client Deliverables Vault (`deliverables/{deliverableId}`)**: Only verified agency admins may create, update, or delete uploaded client product metadata (business card designs, QR codes, social media bundles, logos, flyers). Each client may strictly `get` and `list` only deliverables whose `ownerId == request.auth.uid`, preventing cross-tenant asset leakage.

## 2. The "Dirty Dozen" Payloads (Must All Be Denied)

1. **Role Escalation**: Non-admin user creating `users/{uid}` with `role: "admin"`.
2. **Shadow Field Injection**: Updating `engines/{uid}` with extra ghost field `isVerified: true`.
3. **Owner Spoofing**: Creating a booking in `bookings/{id}` with `ownerId: "victim-uid"`.
4. **PII Blanket Scrape**: Non-admin authenticated user attempting `get` or `list` on another user's `users/{otherId}` or `leads/{otherId}`.
5. **Unverified Admin Email Spoof**: Caller with `email: "marleygaubain@gmail.com"` and `email_verified: false` attempting admin list on `leads`.
6. **ID Poisoning**: Creating a document with a 500-character or slash-injected document ID.
7. **Terminal Booking Mutation**: Non-admin attempting to edit `totalAmount` on a `bookings/{id}` whose `status` is already `"completed"`.
8. **Invoice Tampering**: Non-admin attempting `update` or `delete` on an existing `invoices/{id}` document.
9. **Client Timestamp Forgery**: Creating a booking with a backdated client timestamp instead of `request.time`.
10. **Immutable Field Reassignment**: Updating a booking to change `ownerId` or `createdAt`.
11. **Oversized String Payload (Denial of Wallet)**: Submitting a `businessName` exceeding 120 characters or `ownerNotes` exceeding 400 characters.
12. **Invalid Plan / Coupon Forgery & Replay**: Creating a subscription with an unrecognized `planId: "free_forever"`, or a non-admin creating a `coupons/{id}` document directly or re-redeeming a coupon whose `status` is already `"redeemed"`.
