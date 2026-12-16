# Mahigo Dynami OS — Firestore Security Specification

## 1. Data Invariants
1. **Strict User Isolation (PII & Workspace)**: Every document under `/users/{userId}` and its subcollections (`osState`, `files`, `scripts`) belongs exclusively to `userId` and can only be read, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **No Cross-User Listing**: Collection group or root `/users` listing is explicitly denied (`allow list: if false` on `/users`). Subcollection listing requires `isOwner(userId)` AND `resource.data.ownerId == request.auth.uid`.
3. **Identity Integrity**: `uid` (on `UserProfile`) and `ownerId` (on `OsState`, `FileEntry`, `DynamicScript`) must equal `request.auth.uid` on create and remain immutable on update.
4. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time` on create; `createdAt` is immutable on update and `updatedAt == request.time` on update.
5. **Bounded Payloads & Validated Enums**: Every string field has strict `.size()` bounds; themes, color modes, folders, cursor styles, and script kinds are validated against explicit allowlists.
6. **Parent Gate**: Subcollections (`osState`, `files`, `scripts`) verify the parent `/users/{userId}` document exists (or use `existsAfter` during atomic onboarding).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /users/alice` with `auth == null`.
2. **Cross-User PII Read**: `GET /users/alice` authenticated as `bob`.
3. **Root User Collection Enumeration**: `LIST /users` authenticated as `bob`.
4. **Identity Spoofing on Profile Create**: `CREATE /users/bob` with `{ uid: "alice", ... }`.
5. **Shadow Field Injection on Profile**: `CREATE /users/bob` with `{ uid: "bob", ..., isAdmin: true }`.
6. **Unverified Email Write**: `CREATE /users/bob` with `auth.token.email_verified == false`.
7. **ID Poisoning**: `CREATE /users/bob/files/../../etc/passwd` or 200-char ID.
8. **Invalid Theme Enum**: `CREATE /users/bob/osState/workspace` with `theme: "neon-hack"`.
9. **Timestamp Backdating**: `CREATE /users/bob/files/f1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
10. **Immutable Owner Mutation**: `UPDATE /users/bob/files/f1` changing `ownerId` from `"bob"` to `"alice"`.
11. **Oversized Content Exhaustion**: `CREATE /users/bob/scripts/s1` with 200KB `code` field.
12. **Folder Traversal / Invalid Folder Enum**: `CREATE /users/bob/files/f2` with `folder: "../../../root"`.
