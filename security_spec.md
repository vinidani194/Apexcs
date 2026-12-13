# Security Specification (Firestore Rules TDD)

## 1. Data Invariants
1. A `ManagerAccount` document at `/managers/{userId}` can only be read, created, or updated by `request.auth.uid == userId`.
2. Manager `uid` and `teamId` are immutable after creation; `createdAt` is immutable and equals `request.time` on creation.
3. PII (`email`) is strictly isolated in `/managers/{userId}/private/info` and is never readable or listable by any other user.
4. A `ClubSnapshot` document at `/clubs/{clubId}` can only be read, created, or updated by its `ownerUid == request.auth.uid`.
5. No blanket `allow list` without `resource.data` ownership enforcement.
6. Every string field enforces strict `.size()` bounds and IDs match `^[a-zA-Z0-9_\-]+$`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/managers/user1`.
2. Cross-user read on `/managers/user2` while signed in as `user1`.
3. Cross-user write on `/managers/user2` while signed in as `user1`.
4. Shadow field injection on `/managers/user1` (`{ ..., isAdmin: true }`).
5. Identity spoofing on `/managers/user1` (`{ uid: "user2", ... }`).
6. Oversized `managerName` (> 40 chars) or 1MB payload on `/managers/user1`.
7. Client-forged `createdAt` timestamp on `/managers/user1` creation (`createdAt != request.time`).
8. Mutating immutable `teamId` or `uid` on `/managers/user1` update.
9. Blanket `list` query on `/managers` or `/clubs` without `ownerUid == request.auth.uid`.
10. Cross-user read on `/managers/user2/private/info` (PII leak attempt).
11. Invalid `teamTag` (`"lowercase"` or > 5 chars) on `/clubs/club1`.
12. Path ID poisoning (`/clubs/bad$id!with*chars`).
