# Security Specification — Verifica -> Google Moduli Firestore Rules

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`/private/profile`, `/quizzes/{quizDocId}`, `/settings/topicGroups`) MUST belong strictly to the authenticated, email-verified user whose `request.auth.uid == userId` and `data.ownerUid == request.auth.uid`.
2. Every subcollection document creation, update, or deletion MUST verify via `exists()` + `get()` (Master Gate) that `/users/{userId}` exists and `ownerUid == request.auth.uid`.
3. `list` queries on `/users/{userId}/quizzes` MUST validate `resource.data.ownerUid == request.auth.uid` without using `get()`/`exists()` inside the `allow list` rule, and `/users` root listing MUST be denied.
4. Every string field has strict `.size()` bounds; every array has `.size() <= MAX`; document IDs match `^[a-zA-Z0-9_\-]+$` with length <= 128.
5. `createdAt` and `updatedAt` MUST equal `request.time` on creation, and updates MUST preserve `ownerUid` and `createdAt` immutability while setting `updatedAt == request.time`.
6. PII (`email`) is isolated to `/users/{userId}/private/profile` with owner-only read/write access.

## 2. The "Dirty Dozen" Payloads (All Must Result in PERMISSION_DENIED)
1. **Unauthenticated read/write** (`request.auth == null`) on `/users/{uid}/quizzes/{quizDocId}`.
2. **Unverified email spoof** (`request.auth.token.email_verified == false`) writing to `/users/{uid}/quizzes/{quizDocId}`.
3. **Cross-tenant UID hijack**: User A writes to `/users/{userB}/quizzes/{quizDocId}` or sets `ownerUid: userB`.
4. **Shadow / Ghost field injection**: Create or update payload includes unexpected key `isAdmin: true` or `role: 'admin'`.
5. **ID Poisoning**: Document ID contains `/` or `.` or exceeds 128 chars (e.g., `'a'.repeat(300)`).
6. **Orphaned subcollection write**: Creating `/users/{uid}/quizzes/{quizDocId}` before `/users/{uid}` exists.
7. **Timestamp forgery on create**: Client supplies custom `createdAt` instead of `request.time`.
8. **Immutable `createdAt` tampering on update**: Client alters `createdAt` or `ownerUid` during `update`.
9. **Oversized quiz payload / resource exhaustion**: `questions` list exceeds 50 items or `title` exceeds 300 chars.
10. **Type poisoning on update**: Updating `quiz` with a string instead of a map or `entryKind` with an invalid enum `'admin'`.
11. **Root `/users` collection scraping**: `list` operation attempted on `/users`.
12. **Arbitrary `settings` or `private` doc ID injection**: Writing `/users/{uid}/settings/evilDoc` instead of `topicGroups`, or `/users/{uid}/private/evil` instead of `profile`.
