/**
 * Security Rules Verification Specification (Dirty Dozen Payloads)
 * Intended for execution with @firebase/rules-unit-testing against the Firebase Emulator.
 * Every scenario below asserts PERMISSION_DENIED against firestore.rules.
 */

export interface RulesAttackCase {
  id: number;
  name: string;
  actor: { uid: string | null; email?: string; email_verified?: boolean };
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_CASES: RulesAttackCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Registration Create',
    actor: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    operation: 'create',
    path: 'registrations/PPDB-2026-0001',
    payload: { ownerUid: 'student_b', status: 'menunggu' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().ownerUid == request.auth.uid',
  },
  {
    id: 2,
    name: 'Self-Acceptance State Shortcutting',
    actor: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    operation: 'create',
    path: 'registrations/PPDB-2026-0002',
    payload: { ownerUid: 'student_a', status: 'diterima', selectionScore: 99 },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "incoming().status == 'menunggu' && incoming().selectionScore == 0",
  },
  {
    id: 3,
    name: 'Shadow Field Injection',
    actor: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    operation: 'create',
    path: 'registrations/PPDB-2026-0003',
    payload: { ownerUid: 'student_a', isBypassed: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'data.keys().hasOnly([...]) in isValidRegistration()',
  },
  {
    id: 4,
    name: 'Self-Assigned Admin Escalation',
    actor: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    operation: 'create',
    path: 'admins/student_a',
    payload: { uid: 'student_a', email: 'a@example.com', name: 'Attacker', title: 'Admin' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isAdmin() gate on /admins/{adminUid}',
  },
  {
    id: 5,
    name: 'Unverified Admin Email Spoofing',
    actor: { uid: 'spoof_uid', email: 'smpnduadarmaraja@gmail.com', email_verified: false },
    operation: 'list',
    path: 'registrations',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isVerified() requires request.auth.token.email_verified == true',
  },
  {
    id: 6,
    name: 'Cross-User PII Blanket Read',
    actor: { uid: 'student_b', email: 'b@example.com', email_verified: true },
    operation: 'get',
    path: 'registrations/PPDB-2026-0001',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'existing().ownerUid == request.auth.uid || isAdmin()',
  },
  {
    id: 7,
    name: 'Terminal State Tampering After Acceptance',
    actor: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    operation: 'update',
    path: 'registrations/PPDB-2026-0001',
    payload: { reportAvgScore: 100 },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "existing().status in ['menunggu', 'perlu_perbaikan']",
  },
  {
    id: 8,
    name: 'Selection Score / Class Hijack During Revision',
    actor: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    operation: 'update',
    path: 'registrations/PPDB-2026-0001',
    payload: { selectionScore: 100, assignedClass: 'VII-A' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'affectedKeys().hasOnly(studentEditableFields) excludes selectionScore & assignedClass',
  },
  {
    id: 9,
    name: 'Path ID Poisoning',
    actor: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    operation: 'create',
    path: 'registrations/bad$id with spaces',
    payload: { ownerUid: 'student_a' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "isValidId(regId) regex ^[a-zA-Z0-9_\\-]+$ && size() <= 128",
  },
  {
    id: 10,
    name: 'Document Self-Verification & Oversized Payload',
    actor: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    operation: 'create',
    path: 'registrations/PPDB-2026-0001/documents/kk',
    payload: { ownerUid: 'student_a', status: 'valid', fileData: 'x'.repeat(300000) },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "incoming().status == 'menunggu' && data.fileData.size() <= 280000",
  },
  {
    id: 11,
    name: 'Backdated Client Timestamp Forgery',
    actor: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    operation: 'create',
    path: 'registrations/PPDB-2026-0004',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time',
  },
  {
    id: 12,
    name: 'Registration Counter Reset Manipulation',
    actor: { uid: 'student_a', email: 'a@example.com', email_verified: true },
    operation: 'update',
    path: 'counters/registration',
    payload: { lastNumber: 0 },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().lastNumber == existing().lastNumber + 1',
  },
];
