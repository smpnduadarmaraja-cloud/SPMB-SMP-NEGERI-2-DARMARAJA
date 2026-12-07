# Security Specification — Portal PPDB Online

## 1. Data Invariants

1. **PII Isolation (Split Collection)**: Student NIK, KK number, parent names/incomes, addresses, and phone numbers reside strictly inside `/registrations/{regId}`. Public visitors can only read `/public_config/school`, `/public_stats/summary`, and `/announcements/{regNumber}` (where `published == true`), none of which store raw NIK, address, phone, email, or parent income.
2. **Ownership Integrity**: Every `/registrations/{regId}` document created by a non-admin applicant MUST set `ownerUid == request.auth.uid`, initial `status == 'menunggu'`, `selectionScore == 0`, `selectionRank == 0`, `assignedClass == ''`, and `verifiedBy == ''`.
3. **Master Gate on Subcollections**: Every access to `/registrations/{regId}/documents/{docId}` checks the parent document `/registrations/{regId}` via `get()` to verify live ownership or admin status.
4. **Terminal State Locking**: Once a registration's status becomes `diterima` or `ditolak`, non-admin owners can no longer edit the registration or modify/delete its uploaded documents. Only committee admins retain override access.
5. **No Self-Assigned Privileges**: Users cannot write `/admins/{uid}` unless they are already verified admins (bootstrapped admin email `smpnduadarmaraja@gmail.com` with `email_verified == true` or existing `/admins/{request.auth.uid}`). User profiles under `/users/{uid}` contain zero role/admin fields.
6. **Verified Identity & Strict Timestamps**: All writes require `request.auth != null && request.auth.token.email_verified == true`. All `createdAt` and `updatedAt` timestamps must match `request.time` (server timestamp).
7. **Sequential Counter Monotonicity**: Non-admin updates to `/counters/registration` may only increment `lastNumber` by exactly `1`.
8. **Immutable Audit Trails**: `/audit_logs/{logId}` documents cannot be updated or deleted once created.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)

1. **Identity Spoofing on Registration Create**: Non-admin `uid_A` creates `/registrations/reg_1` with `{ ownerUid: "uid_B", ... }`.
2. **Self-Acceptance State Shortcutting**: Non-admin `uid_A` creates `/registrations/reg_1` with `{ ownerUid: "uid_A", status: "diterima", selectionScore: 99.9 }`.
3. **Shadow Field Injection (Ghost Field)**: Non-admin `uid_A` creates or updates `/registrations/reg_1` including extra field `{ isAdminApproved: true }`.
4. **Privilege Escalation to Admin**: Non-admin `uid_A` writes `/admins/uid_A` with `{ uid: "uid_A", email: "attacker@gmail.com", ... }`.
5. **Email Spoofing (Unverified Email)**: Caller with `email: "smpnduadarmaraja@gmail.com"` and `email_verified: false` tries to read `/registrations` or update `/public_config/school`.
6. **PII Blanket Read / Cross-User Get**: Non-admin `uid_B` performs `get(/registrations/reg_of_A)` or unbounded `list(/registrations)`.
7. **Terminal State Tampering**: Owner `uid_A` attempts to update `reportAvgScore` on `/registrations/reg_1` after status became `diterima`.
8. **Score / Class Hijack on Revision Update**: Owner `uid_A` while status is `perlu_perbaikan` updates `{ selectionScore: 100, assignedClass: "VII-A" }`.
9. **Orphan / Oversized ID Poisoning**: Caller attempts to create `/registrations/bad id with spaces and $$$` or an ID > 128 chars.
10. **Value Poisoning / Oversized Blob**: Owner `uid_A` uploads a document to `/registrations/reg_1/documents/d1` with `fileData` length `> 280000` or `status: "valid"`.
11. **Backdated Client Timestamp**: Owner `uid_A` creates `/registrations/reg_1` with client-forged `createdAt` instead of `request.time`.
12. **Counter Manipulation / Reset**: Non-admin `uid_A` updates `/counters/registration` setting `lastNumber` from `42` back to `0` (or skipping to `9999`).
