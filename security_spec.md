# Security Specification & Payload-First Verification

## Data Invariants
1. Only verified administrators (`email_verified == true` matching the project admin email or listed in `/admins/{uid}`) may create, update, delete, or list historical `/game_updates/{updateId}` documents.
2. Public game clients may read individual `/game_updates/{updateId}` documents (specifically `latest`) so live patches apply without requiring player login, and zero PII (emails, names, tokens) is stored in `/game_updates`.
3. Every `/game_updates/{updateId}` write enforces strict key allowlists (`hasAll` + `hasOnly`), string length bounds, bounded `files` list (`size() <= 16`), valid `authorUid == request.auth.uid`, and server timestamps (`request.time`).
4. `/admins/{adminUid}` prevents self-assigned admin escalation by restricting creation/updates to existing verified admins.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated write to `/game_updates/latest` -> `PERMISSION_DENIED`.
2. Non-admin signed-in user write to `/game_updates/latest` -> `PERMISSION_DENIED`.
3. Spoofed admin email with `email_verified: false` -> `PERMISSION_DENIED`.
4. Shadow field injection (`isAdmin: true` or `extraField: 1`) on `/game_updates/latest` -> `PERMISSION_DENIED`.
5. Identity spoofing (`authorUid` != `request.auth.uid`) -> `PERMISSION_DENIED`.
6. Client-forged `createdAt` or `updatedAt` timestamp != `request.time` -> `PERMISSION_DENIED`.
7. Oversized `notes` (> 2000 chars) or `version` (> 32 chars) -> `PERMISSION_DENIED`.
8. Unbounded `files` array (> 16 entries) -> `PERMISSION_DENIED`.
9. Path variable poisoning (`updateId` with spaces/slashes or > 128 chars) -> `PERMISSION_DENIED`.
10. Non-admin `list` scraping of `/game_updates` -> `PERMISSION_DENIED`.
11. Self-promotion write to `/admins/{request.auth.uid}` by non-admin -> `PERMISSION_DENIED`.
12. Modifying `authorUid` or `createdAt` during an update on an existing historical doc -> `PERMISSION_DENIED`.
