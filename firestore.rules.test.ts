/**
 * Firestore Security Rules Verification Spec for Spark 3 Enterprises ERP
 * Covers all 12 adversarial payloads ("Dirty Dozen") defined in security_spec.md.
 *
 * To execute against the local Firestore emulator:
 *   npm i -D @firebase/rules-unit-testing vitest
 *   firebase emulators:exec --only firestore "npx vitest run firestore.rules.test.ts"
 */

export const DIRTY_DOZEN_CASES = [
  {
    id: 1,
    name: 'Cross-Tenant Read/Write',
    path: '/users/victim_uid/products/p1',
    auth: { uid: 'attacker_uid', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Email Bypass',
    path: '/users/u1/products/p1',
    auth: { uid: 'u1', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity Spoofing on Create',
    path: '/users/u1/products/p1',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u2', id: 'p1', name: 'Zinc Primer' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Field Injection (Create)',
    path: '/users/u1/products/p1',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u1', id: 'p1', name: 'Zinc Primer', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Field Injection (Update)',
    path: '/users/u1/products/p1',
    auth: { uid: 'u1', email_verified: true },
    payload: { discountOverride: 99 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Owner or CreatedAt Mutation',
    path: '/users/u1/documents/d1',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'other_uid', createdAt: '2025-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Fake Client Timestamp',
    path: '/users/u1/accounting/a1',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u1', id: 'a1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'ID Poisoning Attack',
    path: `/users/u1/products/${'a'.repeat(200)}`,
    auth: { uid: 'u1', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Value Poisoning / Oversized String',
    path: '/users/u1/products/p1',
    auth: { uid: 'u1', email_verified: true },
    payload: { name: 'X'.repeat(10000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Unbounded Array / Base64 Logo Injection',
    path: '/users/u1/profile/company',
    auth: { uid: 'u1', email_verified: true },
    payload: { logoUrl: 'data:image/png;base64,' + 'A'.repeat(200000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Invalid Enum / Negative Stock',
    path: '/users/u1/products/p1',
    auth: { uid: 'u1', email_verified: true },
    payload: { category: 'Unknown', stockLtrs: -50 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Wrong Profile Document ID',
    path: '/users/u1/profile/arbitrary_id',
    auth: { uid: 'u1', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
] as const;
