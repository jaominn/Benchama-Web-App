# BenchamaID Cross-Device Sync Security Spec

## Architecture Note
BenchamaID uses its own username/password account model (salted SHA-256 credentials stored in `accounts`), rather than Firebase Google Auth. Because `request.auth` is `null` in this client flow, Firestore rules enforce strict schema validation, path/ID hardening, field allowlists (`hasAll` / `hasOnly`), type/size limits, list query limits, and immutability on every collection. Users are advised to migrate to Firebase Auth before broad public deployment if server-enforced per-user authorization is required.

## Data Invariants
1. Every document ID matches `^[a-zA-Z0-9_\-]+$` and is `<= 128` characters.
2. Every collection enforces strict `hasAll` + `hasOnly` keys (zero shadow/ghost fields).
3. Every string, list, and embedded media field enforces explicit `.size()` bounds below Firestore's 1 MB document limit.
4. Immutable identifiers (`id`, `accountId`, `username`, `handle`, `createdByAccountId`, `createdAt`, `dateKey`) cannot be mutated after creation.
5. `allow list` queries require an explicit bounded `limit(...)` (`<= 500`).

## Dirty Dozen Malicious Payloads
1. Ghost field injection (`isAdmin: true`) on `accounts` create.
2. Poisoned 1.5 KB document ID on `tasks/{taskId}`.
3. Invalid attendance status enum (`"skipped"`) on `attendance`.
4. Mutating `createdByAccountId` on `posts` update.
5. Mutating `username` on `accounts` update.
6. Unbounded `list` query without `limit()` on `posts`.
7. Oversized `bio` (`> 200` chars) on `sharedCards`.
8. Invalid `dateKey` (`"2026/99/99"`) on `attendance`.
9. Oversized `quickEmojis` list (`> 4` items) on `reactionPrefs`.
10. Invalid `cardStyle` enum (`"hologram"`) on `accounts.profile`.
11. Deleting an active `accounts` document without `deletedAt` set.
12. Creating a `tasks` doc missing required `title` or `subject`.
