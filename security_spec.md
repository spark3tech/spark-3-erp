# Spark 3 Enterprises ERP — Security Specification

## 1. Data Invariants
1. **Strict Single-Tenant Ownership**: Every document under `/users/{userId}/...` belongs exclusively to `userId`. Only an authenticated user with `request.auth.uid == userId` AND `request.auth.token.email_verified == true` may read, list, create, update, or delete their data.
2. **Identity Integrity**: Every stored document's `ownerId` MUST match both the path wildcard `userId` and `request.auth.uid`. `ownerId` and `createdAt` are immutable after creation.
3. **PII Isolation**: Business GSTIN, email, phone, bank account details, and customer party addresses/GSTINs live exclusively under `/users/{userId}/...` with zero cross-user read permissions.
4. **No Shadow Fields**: Create operations require exact `hasAll` and `hasOnly` key allowlists. Update operations enforce `isValid[Entity]` plus `incoming().diff(existing()).affectedKeys().hasOnly(...)` allowlists.
5. **Temporal Integrity**: `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
6. **ID & Size Hardening**: Every document ID path variable must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters. Every string field and array field has explicit `.size()` bounds. Base64 images (`logoUrl`, `signatureUrl`) are excluded from Firestore.
7. **Numeric Integrity**: Stock quantities, prices, and accounting amounts must be valid numbers (`is number`) within sane non-negative bounds (except `roundOff`, bounded between `-1000` and `1000`).
8. **Secure List Queries**: Every `allow list` verifies `isOwner(userId) && isVerifiedUser() && resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant Read/Write**: User `attacker_uid` attempts `get`/`list`/`create` on `/users/victim_uid/products/p1`. Must return `PERMISSION_DENIED`.
2. **Unverified Email Bypass**: Authenticated user with `email_verified: false` attempts to write to `/users/{uid}/products/p1`. Must return `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: User `u1` creates `/users/u1/products/p1` with `ownerId: "u2"`. Must return `PERMISSION_DENIED`.
4. **Shadow Field Injection (Create)**: User `u1` creates `/users/u1/products/p1` with extra field `isAdmin: true`. Must return `PERMISSION_DENIED`.
5. **Shadow Field Injection (Update)**: User `u1` updates `/users/u1/products/p1` adding `discountOverride: 99`. Must return `PERMISSION_DENIED`.
6. **Owner / CreatedAt Mutation**: User `u1` updates `/users/u1/documents/d1` changing `ownerId` or `createdAt`. Must return `PERMISSION_DENIED`.
7. **Fake Client Timestamp**: User `u1` creates `/users/u1/accounting/a1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`. Must return `PERMISSION_DENIED`.
8. **ID Poisoning Attack**: User `u1` writes to `/users/u1/products/` with a 200-char ID or ID containing spaces/`$`. Must return `PERMISSION_DENIED`.
9. **Value Poisoning / Oversized String**: User `u1` writes a 10,000-character string into `product.name` or `company.termsDefault`. Must return `PERMISSION_DENIED`.
10. **Unbounded Array / Base64 Injection**: User `u1` creates a `Product` with 50 items in `packagingSizes`, or an `InvoiceDocument` with 250 `items`, or injects `logoUrl` base64 into `/users/u1/profile/company`. Must return `PERMISSION_DENIED`.
11. **Invalid Enum / Negative Stock**: User `u1` creates an `AccountingEntry` with `type: "HACK"`, or a `Product` with `stockLtrs: -50` or `category: "Unknown"`. Must return `PERMISSION_DENIED`.
12. **Wrong Profile Document ID**: User `u1` writes to `/users/u1/profile/arbitrary_id` instead of `/users/u1/profile/company`. Must return `PERMISSION_DENIED`.
