# Security Spec — IMRAN AI Firestore Rules

## 1. Data Invariants
1. **Strict User Isolation**: Every document in `users`, `chats`, `chats/{chatId}/messages`, `memories`, `projects`, `skills`, `library`, `images`, and `shares` belongs to exactly one `userId` (`request.auth.uid`). No cross-user read, list, update, or delete is permitted (except viewing a single `shares/{shareId}` document by exact unguessable ID with zero PII).
2. **Master Gate for Subcollections**: Creating/reading/deleting `chats/{chatId}/messages/{messageId}` requires the parent `chats/{chatId}` document to belong to `request.auth.uid`.
3. **Immutable Ownership & Timestamps**: `userId` and `createdAt` can never change on update. `createdAt` and `updatedAt` must match `request.time`.
4. **No Shadow Fields or Oversized Payloads**: Every `create` checks `hasAll` and `hasOnly`. Every `update` checks `affectedKeys().hasOnly(...)` inside an action-based pattern wrapped by the entity validation helper. Every string and array enforces strict size limits.
5. **Skill ZIP Safety**: Skills uploaded as `.zip` are inspected for path traversal (`..`), executable extensions, zip-bomb sizes, and risky script patterns before saving text instructions only. No uploaded code is ever executed.
6. **PII Isolation**: User email, `birthDate`, `parentEmail`, and `lockPinHash` live strictly inside `users/{userId}`, readable only by `isOwner(userId)`.

## 2. Adversarial "Dirty Dozen" Payloads (All Rejected with PERMISSION_DENIED)
1. **Identity Spoofing on Chat Create**: `{ userId: "victim-uid", title: "Hack", pinned: false, locked: false, archived: false, messageCount: 0, createdAt: serverTime, updatedAt: serverTime }`
2. **Shadow Field Injection on User Profile**: `{ userId: uid, displayName: "Ali", ..., isAdmin: true }`
3. **Cross-User Memory List Without Filter**: `getDocs(collection(db, "memories"))` without `where("userId", "==", uid)`
4. **Orphan Message Create**: Writing to `/chats/other-users-chat/messages/m1` with caller's `userId`
5. **Client Timestamp Forgery**: `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`
6. **Oversized Document ID Poisoning**: `/projects/` + `"a".repeat(300)`
7. **Ownership Hijack on Project Update**: Updating `userId` on an existing project
8. **Invalid Skill Enum Injection**: `scanStatus: "bypassed"` on `/skills/{id}`
9. **Oversized Array Injection**: `sources: Array(50).fill({...})` exceeding max list limit
10. **PII Snooping on Users Collection**: Reading `/users/other-uid` while signed in
11. **Value Poisoning on Chat Reaction**: Updating `reaction: 12345` or `content: "x".repeat(50000)`
12. **Blanket Share Enumeration**: `getDocs(collection(db, "shares"))` by another user
