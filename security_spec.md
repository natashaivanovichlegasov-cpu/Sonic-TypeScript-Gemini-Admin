# Security Specification & Payload-First Verification

## Data Invariants
1. Only verified administrators (`email_verified == true` matching the project admin email or listed in `/admins/{uid}`) may create, update, delete, or list historical `/game_updates/{updateId}` documents and `/game_updates/{updateId}/files/{fileId}` subcollection documents.
2. Public game clients may read individual `/game_updates/{updateId}` documents (specifically `latest`) and referenced `/game_updates/{updateId}/files/{fileId}` subcollection documents so live patches apply without requiring player login, and zero PII is stored in `/game_updates`.
3. Every `/game_updates/{updateId}` and `/game_updates/{updateId}/files/{fileId}` write enforces strict key allowlists (`hasAll` + `hasOnly`), string length bounds (including `<= 950000` chars on subcollection `base64`), bounded `files` list (`size() <= 16`), valid `authorUid == request.auth.uid`, Master Gate `exists(...)` parent check on subcollection writes, and server timestamps (`request.time`).
4. `/admins/{adminUid}` prevents self-assigned admin escalation by restricting creation/updates to existing verified admins.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated write to `/game_updates/latest` or `/game_updates/v_1/files/f_0` -> `PERMISSION_DENIED`.
2. Non-admin signed-in user write to `/game_updates/latest` or subcollection `files` -> `PERMISSION_DENIED`.
3. Spoofed admin email with `email_verified: false` -> `PERMISSION_DENIED`.
4. Shadow field injection (`isAdmin: true` or `extraField: 1`) on `/game_updates/latest` or `files/f_0` -> `PERMISSION_DENIED`.
5. Identity spoofing (`authorUid` != `request.auth.uid`) -> `PERMISSION_DENIED`.
6. Client-forged `createdAt` or `updatedAt` timestamp != `request.time` -> `PERMISSION_DENIED`.
7. Oversized `notes` (> 2000 chars), `version` (> 32 chars), or `base64` (> 950000 chars) -> `PERMISSION_DENIED`.
8. Unbounded `files` array (> 16 entries) -> `PERMISSION_DENIED`.
9. Path variable poisoning (`updateId` or `fileId` with spaces/slashes or > 128 chars) -> `PERMISSION_DENIED`.
10. Orphaned subcollection write to `/game_updates/nonexistent/files/f_0` without parent doc -> `PERMISSION_DENIED`.
11. Non-admin `list` scraping of `/game_updates` or `/game_updates/{updateId}/files` -> `PERMISSION_DENIED`.
12. Modifying `authorUid` or `createdAt` during an update on an existing historical doc or file doc -> `PERMISSION_DENIED`.
