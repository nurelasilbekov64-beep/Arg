# Security Specification — Archive Dossier 19

## 1. Data Invariants
1. **Identity Ownership**: A user can only create, read, or update `/users/{userId}` where `userId == request.auth.uid` and `email_verified == true`. Listing `/users` is forbidden.
2. **PII Isolation**: Email addresses are stored exclusively inside `/users/{userId}` and never inside `/rooms/{roomCode}/players/{playerId}`.
3. **Room Player Integrity**: A `RoomPlayer` at `/rooms/{roomCode}/players/{playerId}` can only be created or updated by `playerId == request.auth.uid`, with `uid == request.auth.uid`, `roomCode` matching the path `{roomCode}`, and an existing `/users/{request.auth.uid}` profile.
4. **Monotonic Progress & Terminal Guard**: `solvedCount` (0..19), `score` (0..2600), and `elapsedSeconds` (0..1800) cannot decrease on update, `solvedIds` is strictly bounded (`size() <= 19`), and `createdAt`, `uid`, and `roomCode` are immutable. Once `questCompleted` and `bonusSolved` are both `true`, progress fields are locked (`bonusSolved` cannot revert to `false`, `questCompleted` cannot revert to `false`).
5. **Server Timestamps**: `createdAt` and `updatedAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on updates.
6. **Verified Organizer**: Only `nurelasilbekov64@gmail.com` with `email_verified == true` has organizer `list` and `delete` privileges over classroom results.

## 2. The "Dirty Dozen" Payloads
1. **Unauthenticated read on `/users/{uid}`** → Expect `PERMISSION_DENIED`.
2. **Cross-user read on `/users/otherUid`** → Expect `PERMISSION_DENIED`.
3. **List query on `/users`** → Expect `PERMISSION_DENIED`.
4. **Unverified email write on `/users/{uid}` (`email_verified: false`)** → Expect `PERMISSION_DENIED`.
5. **Ghost field injection on `/users/{uid}` (`isAdmin: true`)** → Expect `PERMISSION_DENIED`.
6. **Spoofed UID on `/rooms/CLASS7/players/{uid}` (`uid: "victim"`)** → Expect `PERMISSION_DENIED`.
7. **Orphan room join without `/users/{uid}` profile** → Expect `PERMISSION_DENIED`.
8. **Invalid `avatarId` enum (`avatarId: "hacker"`)** → Expect `PERMISSION_DENIED`.
9. **Oversized `fullName` (> 64 chars) or `solvedIds` (> 19 items)** → Expect `PERMISSION_DENIED`.
10. **Mismatched `roomCode` in body vs path (`/rooms/CLASS7/players/{uid}` with `roomCode: "OTHER"`)** → Expect `PERMISSION_DENIED`.
11. **Mutating immutable `createdAt` or `uid` on update** → Expect `PERMISSION_DENIED`.
12. **Unscoped `list` or falsified `roomCode` query on `/rooms/CLASS7/players`** → Expect `PERMISSION_DENIED`.
