import assert from 'node:assert/strict';

export interface DirtyDozenCase {
  id: number;
  name: string;
  path: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read/write',
    path: '/users/userA/quizzes/custom_1',
    operation: 'create',
    auth: null,
    payload: { ownerUid: 'userA', presetId: 'custom_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email spoof',
    path: '/users/userA/quizzes/custom_1',
    operation: 'create',
    auth: { uid: 'userA', email_verified: false },
    payload: { ownerUid: 'userA', presetId: 'custom_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-tenant UID hijack',
    path: '/users/userB/quizzes/custom_1',
    operation: 'create',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerUid: 'userB', presetId: 'custom_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow / Ghost field injection',
    path: '/users/userA/quizzes/custom_1',
    operation: 'create',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerUid: 'userA', presetId: 'custom_1', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'ID Poisoning (>128 chars or invalid chars)',
    path: `/users/userA/quizzes/${'x'.repeat(200)}`,
    operation: 'create',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerUid: 'userA', presetId: 'custom_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Orphaned subcollection write without parent workspace',
    path: '/users/userNoParent/quizzes/custom_1',
    operation: 'create',
    auth: { uid: 'userNoParent', email_verified: true },
    payload: { ownerUid: 'userNoParent', presetId: 'custom_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Timestamp forgery on create',
    path: '/users/userA/quizzes/custom_1',
    operation: 'create',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerUid: 'userA', presetId: 'custom_1', createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable createdAt tampering on update',
    path: '/users/userA/quizzes/custom_1',
    operation: 'update',
    auth: { uid: 'userA', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Oversized quiz title (>300 chars)',
    path: '/users/userA/quizzes/custom_1',
    operation: 'create',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      ownerUid: 'userA',
      presetId: 'custom_1',
      entryKind: 'preset',
      quiz: { title: 'A'.repeat(400), questions: [] },
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Type poisoning on update',
    path: '/users/userA/quizzes/custom_1',
    operation: 'update',
    auth: { uid: 'userA', email_verified: true },
    payload: { entryKind: 'admin', quiz: 'not-a-map' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Root /users collection scraping',
    path: '/users',
    operation: 'list',
    auth: { uid: 'userA', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Arbitrary settings or private docId injection',
    path: '/users/userA/settings/arbitraryId',
    operation: 'create',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerUid: 'userA' },
    expected: 'PERMISSION_DENIED',
  },
];

assert.equal(DIRTY_DOZEN_CASES.length, 12);
