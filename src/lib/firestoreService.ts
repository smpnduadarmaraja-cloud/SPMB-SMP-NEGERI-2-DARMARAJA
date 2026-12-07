import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  type AdminMember,
  type AnnouncementRecord,
  type AuditLog,
  type BackupRecord,
  type DocumentStatus,
  type FullBackupPayload,
  type PendingDocumentUpload,
  type PublicStats,
  type Registration,
  type RegistrationDocument,
  type RegistrationFormValues,
  type RegistrationStatus,
  type SchoolConfig,
  type ScoringWeights,
} from '../types/ppdb';
import { buildDemoApplicants, DEFAULT_PUBLIC_STATS, DEFAULT_SCHOOL_CONFIG } from './defaults';
import { db, handleFirestoreError, OperationType } from './firebase';
import { calculateSelectionScore, generateSafeId, maskNisn } from './utils';

function clip(val: unknown, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

function clampNum(val: unknown, min: number, max: number, roundInt = false): number {
  const n = Number(val);
  const safe = Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
  return roundInt ? Math.round(safe) : Math.round(safe * 100) / 100;
}

function sanitizeSchoolConfigPayload(config: SchoolConfig) {
  const prefix = clip(config.regPrefix || 'PPDB-2026', 20)
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');

  return {
    schoolName: clip(config.schoolName || DEFAULT_SCHOOL_CONFIG.schoolName, 140),
    npsn: clip(config.npsn || '00000000', 20),
    educationLevel: (['SD', 'MI', 'SMP', 'MTs', 'SMA', 'MA', 'SMK'].includes(config.educationLevel)
      ? config.educationLevel
      : 'SMP') as SchoolConfig['educationLevel'],
    accreditation: clip(config.accreditation, 30),
    tagline: clip(config.tagline, 220),
    description: clip(config.description, 1200),
    address: clip(config.address, 300),
    city: clip(config.city, 100),
    province: clip(config.province, 100),
    postalCode: clip(config.postalCode, 15),
    website: clip(config.website, 200),
    email: clip(config.email, 150),
    phone: clip(config.phone, 40),
    whatsapp: clip(config.whatsapp, 40),
    serviceHours: clip(config.serviceHours, 120),
    principalName: clip(config.principalName, 120),
    principalNip: clip(config.principalNip, 40),
    committeeChairName: clip(config.committeeChairName, 120),
    committeeChairNip: clip(config.committeeChairNip, 40),
    logoData: typeof config.logoData === 'string' ? config.logoData.slice(0, 199000) : '',
    primaryColor: /^#[0-9a-fA-F]{6}$/.test(config.primaryColor) ? config.primaryColor : '#1E3A8A',
    accentColor: /^#[0-9a-fA-F]{6}$/.test(config.accentColor) ? config.accentColor : '#B45309',
    academicYear: clip(config.academicYear || '2026/2027', 20),
    regPrefix: prefix.length >= 2 ? prefix : 'PPDB-2026',
    registrationOpen: Boolean(config.registrationOpen),
    announcementPublished: Boolean(config.announcementPublished),
    announcementMessage: clip(config.announcementMessage, 800),
    totalQuota: clampNum(config.totalQuota, 1, 5000, true),
    pathways: (config.pathways || []).slice(0, 10).map((p) => ({
      id: clip(p.id || generateSafeId('jalur'), 40),
      name: clip(p.name, 80),
      quotaPercent: clampNum(p.quotaPercent, 0, 100, true),
      quotaSeats: clampNum(p.quotaSeats, 0, 5000, true),
      description: clip(p.description, 400),
      criteria: clip(p.criteria, 300),
    })),
    classes: (config.classes || []).slice(0, 30).map((c) => ({
      id: clip(c.id || generateSafeId('cls'), 40),
      name: clip(c.name, 40),
      capacity: clampNum(c.capacity, 1, 120, true),
      program: clip(c.program, 60),
    })),
    schedules: (config.schedules || []).slice(0, 20).map((s, idx) => ({
      id: clip(s.id || generateSafeId('sch'), 40),
      phase: clip(s.phase || String(idx + 1).padStart(2, '0'), 10),
      title: clip(s.title, 120),
      startDate: clip(s.startDate, 20),
      endDate: clip(s.endDate, 20),
      description: clip(s.description, 400),
    })),
    requirements: (config.requirements || []).slice(0, 25).map((r) => ({
      id: clip(r.id || generateSafeId('req'), 40),
      category: r.category === 'khusus' ? 'khusus' : 'umum',
      title: clip(r.title, 140),
      description: clip(r.description, 400),
      mandatory: Boolean(r.mandatory),
    })),
    documentTypes: (config.documentTypes || []).slice(0, 15).map((d) => ({
      id: clip(d.id || generateSafeId('doc'), 40),
      name: clip(d.name, 120),
      description: clip(d.description, 300),
      mandatory: Boolean(d.mandatory),
      pathways: Array.isArray(d.pathways) ? d.pathways.slice(0, 10).map((x) => clip(x, 40)) : [],
    })),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeRegistrationFields(values: RegistrationFormValues) {
  return {
    academicYear: clip(values.academicYear || '2026/2027', 20),
    pathwayId: clip(values.pathwayId || 'zonasi', 40),
    pathwayName: clip(values.pathwayName || 'Zonasi / Domisili', 80),
    preferredClass: clip(values.preferredClass, 40),
    fullName: clip(values.fullName, 140),
    nisn: clip(values.nisn, 10).replace(/\D/g, ''),
    nik: clip(values.nik, 16).replace(/\D/g, ''),
    kkNumber: clip(values.kkNumber, 20).replace(/\D/g, ''),
    gender: (values.gender === 'P' ? 'P' : 'L') as 'L' | 'P',
    birthPlace: clip(values.birthPlace, 80),
    birthDate: clip(values.birthDate, 10),
    religion: clip(values.religion || 'Islam', 40),
    childOrder: clampNum(values.childOrder || 1, 1, 20, true),
    siblingsCount: clampNum(values.siblingsCount ?? 1, 0, 20, true),
    studentPhone: clip(values.studentPhone, 25),
    studentEmail: clip(values.studentEmail, 150),
    address: clip(values.address, 300),
    rtRw: clip(values.rtRw, 20),
    village: clip(values.village, 80),
    district: clip(values.district, 80),
    city: clip(values.city, 80),
    postalCode: clip(values.postalCode, 10),
    distanceKm: clampNum(values.distanceKm, 0, 500, false),
    originSchool: clip(values.originSchool, 140),
    originSchoolNpsn: clip(values.originSchoolNpsn, 20),
    graduationYear: clip(values.graduationYear, 10),
    reportAvgScore: clampNum(values.reportAvgScore, 0, 100, false),
    achievementDesc: clip(values.achievementDesc, 300),
    achievementScore: clampNum(values.achievementScore, 0, 100, false),
    fatherName: clip(values.fatherName, 120),
    fatherNik: clip(values.fatherNik, 20).replace(/\D/g, ''),
    fatherJob: clip(values.fatherJob, 80),
    fatherIncome: clip(values.fatherIncome, 60),
    fatherPhone: clip(values.fatherPhone, 25),
    motherName: clip(values.motherName, 120),
    motherNik: clip(values.motherNik, 20).replace(/\D/g, ''),
    motherJob: clip(values.motherJob, 80),
    motherIncome: clip(values.motherIncome, 60),
    motherPhone: clip(values.motherPhone, 25),
    guardianName: clip(values.guardianName, 120),
    guardianJob: clip(values.guardianJob, 80),
    guardianPhone: clip(values.guardianPhone, 25),
    kipNumber: clip(values.kipNumber, 40),
  };
}

// ---------------------------------------------------------------------------
// Public Config & Stats
// ---------------------------------------------------------------------------
export async function fetchSchoolConfig(): Promise<{ config: SchoolConfig; existsInDb: boolean }> {
  const path = 'public_config/school';
  try {
    const snap = await getDoc(doc(db, 'public_config', 'school'));
    if (!snap.exists()) {
      return { config: DEFAULT_SCHOOL_CONFIG, existsInDb: false };
    }
    const data = snap.data() as Partial<SchoolConfig>;
    return {
      config: {
        ...DEFAULT_SCHOOL_CONFIG,
        ...data,
        pathways: Array.isArray(data.pathways) && data.pathways.length ? data.pathways : DEFAULT_SCHOOL_CONFIG.pathways,
        classes: Array.isArray(data.classes) && data.classes.length ? data.classes : DEFAULT_SCHOOL_CONFIG.classes,
        schedules: Array.isArray(data.schedules) && data.schedules.length ? data.schedules : DEFAULT_SCHOOL_CONFIG.schedules,
        requirements: Array.isArray(data.requirements) && data.requirements.length ? data.requirements : DEFAULT_SCHOOL_CONFIG.requirements,
        documentTypes: Array.isArray(data.documentTypes) && data.documentTypes.length ? data.documentTypes : DEFAULT_SCHOOL_CONFIG.documentTypes,
      },
      existsInDb: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveSchoolConfig(config: SchoolConfig, actor: User): Promise<void> {
  const path = 'public_config/school';
  try {
    const payload = sanitizeSchoolConfigPayload(config);
    await setDoc(doc(db, 'public_config', 'school'), payload);
    await writeAuditLog(
      actor,
      'UPDATE_CONFIG',
      'school',
      `Memperbarui pengaturan sekolah (${payload.schoolName}, TA ${payload.academicYear}).`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPublicStats(): Promise<PublicStats> {
  const path = 'public_stats/summary';
  try {
    const snap = await getDoc(doc(db, 'public_stats', 'summary'));
    if (!snap.exists()) return DEFAULT_PUBLIC_STATS;
    const d = snap.data() as PublicStats;
    return {
      total: Number(d.total) || 0,
      menunggu: Number(d.menunggu) || 0,
      diterima: Number(d.diterima) || 0,
      perlu_perbaikan: Number(d.perlu_perbaikan) || 0,
      ditolak: Number(d.ditolak) || 0,
      updatedAt: d.updatedAt ?? null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function recalculatePublicStats(registrations: Registration[]): Promise<PublicStats> {
  const path = 'public_stats/summary';
  const summary: PublicStats = {
    total: registrations.length,
    menunggu: registrations.filter((r) => r.status === 'menunggu').length,
    diterima: registrations.filter((r) => r.status === 'diterima').length,
    perlu_perbaikan: registrations.filter((r) => r.status === 'perlu_perbaikan').length,
    ditolak: registrations.filter((r) => r.status === 'ditolak').length,
  };
  try {
    await setDoc(doc(db, 'public_stats', 'summary'), {
      ...summary,
      updatedAt: serverTimestamp(),
    });
    return summary;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Users & Admins
// ---------------------------------------------------------------------------
export async function syncUserProfile(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: clip(user.displayName || user.email?.split('@')[0] || 'Pengguna', 120),
        email: clip(user.email || '', 160),
        photoURL: clip(user.photoURL || '', 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: clip(user.displayName || snap.data().displayName || 'Pengguna', 120),
        email: clip(user.email || snap.data().email || '', 160),
        photoURL: clip(user.photoURL || '', 500),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.warn('Could not sync user profile:', error);
  }
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function listAdmins(): Promise<AdminMember[]> {
  const path = 'admins';
  try {
    const q = query(collection(db, 'admins'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AdminMember);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAdminMember(
  actor: User,
  member: { uid: string; email: string; name: string; title: string }
): Promise<void> {
  const safeUid = member.uid.trim();
  const path = `admins/${safeUid}`;
  try {
    await setDoc(doc(db, 'admins', safeUid), {
      uid: safeUid,
      email: clip(member.email, 160),
      name: clip(member.name, 120),
      title: clip(member.title || 'Panitia PPDB', 80),
      addedBy: actor.uid,
      createdAt: serverTimestamp(),
    });
    await writeAuditLog(actor, 'ADD_ADMIN', safeUid, `Menambahkan admin panitia: ${member.name} (${member.email}).`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAdminMember(actor: User, uid: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'admins', uid));
    await writeAuditLog(actor, 'REMOVE_ADMIN', uid, `Menghapus akses admin panitia untuk UID ${uid}.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Registrations CRUD & Atomic Number Generator
// ---------------------------------------------------------------------------
export async function createRegistration(
  user: User,
  values: RegistrationFormValues,
  config: SchoolConfig,
  pendingDocs: PendingDocumentUpload[],
  options?: { isAdminCreate?: boolean; status?: RegistrationStatus; assignedClass?: string; adminNote?: string }
): Promise<Registration> {
  const prefix = (config.regPrefix || 'PPDB-2026').toUpperCase().replace(/[^A-Z0-9-]/g, '') || 'PPDB-2026';
  const counterRef = doc(db, 'counters', 'registration');
  const statsRef = doc(db, 'public_stats', 'summary');
  const cleanFields = sanitizeRegistrationFields(values);
  const initialStatus: RegistrationStatus = options?.isAdminCreate && options.status ? options.status : 'menunggu';

  let regNumber = '';
  try {
    regNumber = await runTransaction(db, async (tx) => {
      const counterSnap = await tx.get(counterRef);
      const statsSnap = await tx.get(statsRef);
      const nextNum = counterSnap.exists() ? Number(counterSnap.data().lastNumber || 0) + 1 : 1;
      const generated = `${prefix}-${String(nextNum).padStart(4, '0')}`;
      const regRef = doc(db, 'registrations', generated);

      if (counterSnap.exists()) {
        tx.update(counterRef, { lastNumber: nextNum, updatedAt: serverTimestamp() });
      } else {
        tx.set(counterRef, { lastNumber: nextNum, updatedAt: serverTimestamp() });
      }

      tx.set(regRef, {
        regNumber: generated,
        ownerUid: user.uid,
        ...cleanFields,
        assignedClass: options?.isAdminCreate ? clip(options.assignedClass || '', 40) : '',
        status: initialStatus,
        adminNote: options?.isAdminCreate ? clip(options.adminNote || '', 1000) : '',
        verifiedBy: options?.isAdminCreate && initialStatus !== 'menunggu' ? clip(user.email || '', 120) : '',
        selectionScore: 0,
        selectionRank: 0,
        docCount: 0,
        docValidCount: 0,
        docRevisionCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (!statsSnap.exists()) {
        tx.set(statsRef, {
          total: 1,
          menunggu: initialStatus === 'menunggu' ? 1 : 0,
          diterima: initialStatus === 'diterima' ? 1 : 0,
          perlu_perbaikan: initialStatus === 'perlu_perbaikan' ? 1 : 0,
          ditolak: initialStatus === 'ditolak' ? 1 : 0,
          updatedAt: serverTimestamp(),
        });
      } else {
        const cur = statsSnap.data() as PublicStats;
        if (options?.isAdminCreate) {
          tx.set(statsRef, {
            total: (Number(cur.total) || 0) + 1,
            menunggu: (Number(cur.menunggu) || 0) + (initialStatus === 'menunggu' ? 1 : 0),
            diterima: (Number(cur.diterima) || 0) + (initialStatus === 'diterima' ? 1 : 0),
            perlu_perbaikan: (Number(cur.perlu_perbaikan) || 0) + (initialStatus === 'perlu_perbaikan' ? 1 : 0),
            ditolak: (Number(cur.ditolak) || 0) + (initialStatus === 'ditolak' ? 1 : 0),
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(statsRef, {
            total: (Number(cur.total) || 0) + 1,
            menunggu: (Number(cur.menunggu) || 0) + 1,
            updatedAt: serverTimestamp(),
          });
        }
      }

      return generated;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `registrations/${regNumber || 'new'}`);
  }

  // Upload attached documents sequentially after parent registration exists (Master Gate satisfied)
  let uploadedCount = 0;
  for (const d of pendingDocs) {
    const docId = clip(d.docTypeId, 50).replace(/[^a-zA-Z0-9_-]/g, '') || generateSafeId('doc');
    await setDoc(doc(db, 'registrations', regNumber, 'documents', docId), {
      ownerUid: user.uid,
      docTypeId: clip(d.docTypeId, 50),
      docTypeName: clip(d.docTypeName, 120),
      fileName: clip(d.fileName, 180),
      mimeType: clip(d.mimeType, 80),
      sizeBytes: clampNum(d.sizeBytes, 0, 5000000, true),
      fileData: d.fileData.slice(0, 279000),
      externalUrl: clip(d.externalUrl, 500),
      status: 'menunggu',
      note: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    uploadedCount += 1;
  }

  if (uploadedCount > 0) {
    try {
      await updateDoc(doc(db, 'registrations', regNumber), {
        docCount: uploadedCount,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `registrations/${regNumber}`);
    }
  }

  if (options?.isAdminCreate) {
    await writeAuditLog(
      user,
      'CREATE_REGISTRATION',
      regNumber,
      `Panitia menambahkan pendaftaran baru: ${cleanFields.fullName} (${regNumber}).`
    );
  }

  const createdSnap = await getDoc(doc(db, 'registrations', regNumber));
  return createdSnap.data() as Registration;
}

export async function updateRegistrationByStudent(
  regNumber: string,
  prevStatus: RegistrationStatus,
  values: RegistrationFormValues
): Promise<void> {
  const path = `registrations/${regNumber}`;
  const clean = sanitizeRegistrationFields(values);
  try {
    const { academicYear: _ignoreYear, ...editable } = clean;
    await updateDoc(doc(db, 'registrations', regNumber), {
      ...editable,
      status: 'menunggu',
      updatedAt: serverTimestamp(),
    });

    if (prevStatus === 'perlu_perbaikan') {
      const statsRef = doc(db, 'public_stats', 'summary');
      await runTransaction(db, async (tx) => {
        const s = await tx.get(statsRef);
        if (!s.exists()) return;
        const cur = s.data() as PublicStats;
        if ((cur.perlu_perbaikan || 0) >= 1) {
          tx.update(statsRef, {
            menunggu: (Number(cur.menunggu) || 0) + 1,
            perlu_perbaikan: (Number(cur.perlu_perbaikan) || 0) - 1,
            updatedAt: serverTimestamp(),
          });
        }
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateRegistrationByAdmin(
  actor: User,
  reg: Registration,
  patch: Partial<Registration>,
  config: SchoolConfig,
  auditSummary?: string
): Promise<void> {
  const path = `registrations/${reg.regNumber}`;
  try {
    const merged: Registration = { ...reg, ...patch };
    const clean = sanitizeRegistrationFields(merged);
    await updateDoc(doc(db, 'registrations', reg.regNumber), {
      ...clean,
      assignedClass: clip(merged.assignedClass, 40),
      status: merged.status,
      adminNote: clip(merged.adminNote, 1000),
      verifiedBy: clip(merged.verifiedBy || actor.email || '', 120),
      selectionScore: clampNum(merged.selectionScore, 0, 200, false),
      selectionRank: clampNum(merged.selectionRank, 0, 100000, true),
      docCount: clampNum(merged.docCount, 0, 30, true),
      docValidCount: clampNum(merged.docValidCount, 0, 30, true),
      docRevisionCount: clampNum(merged.docRevisionCount, 0, 30, true),
      updatedAt: serverTimestamp(),
    });

    // Keep sanitized announcement record synchronized
    await upsertAnnouncementFromRegistration(merged, config.announcementPublished);

    await writeAuditLog(
      actor,
      'UPDATE_REGISTRATION',
      reg.regNumber,
      auditSummary || `Memperbarui data ${merged.fullName} (${reg.regNumber}) · Status: ${merged.status}.`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRegistrationByAdmin(
  actor: User,
  regNumber: string,
  studentName: string
): Promise<void> {
  const path = `registrations/${regNumber}`;
  try {
    // Remove documents in subcollection first
    const docsSnap = await getDocs(collection(db, 'registrations', regNumber, 'documents'));
    const batch = writeBatch(db);
    docsSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'registrations', regNumber));
    batch.delete(doc(db, 'announcements', regNumber));
    await batch.commit();

    await writeAuditLog(
      actor,
      'DELETE_REGISTRATION',
      regNumber,
      `Menghapus data pendaftaran ${studentName} (${regNumber}).`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listMyRegistrations(uid: string): Promise<Registration[]> {
  const path = 'registrations';
  try {
    const q = query(collection(db, 'registrations'), where('ownerUid', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Registration)
      .sort((a, b) => b.regNumber.localeCompare(a.regNumber));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllRegistrations(): Promise<Registration[]> {
  const path = 'registrations';
  try {
    const q = query(collection(db, 'registrations'), orderBy('createdAt', 'desc'), limit(400));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Registration);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------------------------
// Documents Subcollection
// ---------------------------------------------------------------------------
export async function listRegistrationDocuments(regNumber: string): Promise<RegistrationDocument[]> {
  const path = `registrations/${regNumber}/documents`;
  try {
    const q = query(collection(db, 'registrations', regNumber, 'documents'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RegistrationDocument, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function uploadRegistrationDocument(
  regNumber: string,
  ownerUid: string,
  payload: PendingDocumentUpload,
  isExisting: boolean,
  newTotalCount: number
): Promise<void> {
  const docId = clip(payload.docTypeId, 50).replace(/[^a-zA-Z0-9_-]/g, '') || generateSafeId('doc');
  const path = `registrations/${regNumber}/documents/${docId}`;
  try {
    const ref = doc(db, 'registrations', regNumber, 'documents', docId);
    if (isExisting) {
      await updateDoc(ref, {
        fileName: clip(payload.fileName, 180),
        mimeType: clip(payload.mimeType, 80),
        sizeBytes: clampNum(payload.sizeBytes, 0, 5000000, true),
        fileData: payload.fileData.slice(0, 279000),
        externalUrl: clip(payload.externalUrl, 500),
        status: 'menunggu',
        note: '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerUid,
        docTypeId: clip(payload.docTypeId, 50),
        docTypeName: clip(payload.docTypeName, 120),
        fileName: clip(payload.fileName, 180),
        mimeType: clip(payload.mimeType, 80),
        sizeBytes: clampNum(payload.sizeBytes, 0, 5000000, true),
        fileData: payload.fileData.slice(0, 279000),
        externalUrl: clip(payload.externalUrl, 500),
        status: 'menunggu',
        note: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await updateDoc(doc(db, 'registrations', regNumber), {
      docCount: clampNum(newTotalCount, 0, 30, true),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function verifyDocumentByAdmin(
  actor: User,
  regNumber: string,
  docId: string,
  status: DocumentStatus,
  note: string,
  allDocs: RegistrationDocument[]
): Promise<{ docCount: number; docValidCount: number; docRevisionCount: number }> {
  const path = `registrations/${regNumber}/documents/${docId}`;
  try {
    await updateDoc(doc(db, 'registrations', regNumber, 'documents', docId), {
      status,
      note: clip(note, 400),
      updatedAt: serverTimestamp(),
    });

    const updated = allDocs.map((d) => (d.id === docId ? { ...d, status, note } : d));
    const counts = {
      docCount: updated.length,
      docValidCount: updated.filter((d) => d.status === 'valid').length,
      docRevisionCount: updated.filter((d) => d.status === 'perlu_perbaikan').length,
    };

    await updateDoc(doc(db, 'registrations', regNumber), {
      ...counts,
      verifiedBy: clip(actor.email || '', 120),
      updatedAt: serverTimestamp(),
    });

    await writeAuditLog(
      actor,
      'VERIFY_DOCUMENT',
      `${regNumber}/${docId}`,
      `Memverifikasi dokumen ${docId} untuk ${regNumber} menjadi "${status}".`
    );

    return counts;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRegistrationDocument(
  regNumber: string,
  docId: string,
  remainingCount: number,
  isAdminAction = false,
  countsOverride?: { docValidCount: number; docRevisionCount: number }
): Promise<void> {
  const path = `registrations/${regNumber}/documents/${docId}`;
  try {
    await deleteDoc(doc(db, 'registrations', regNumber, 'documents', docId));
    if (isAdminAction && countsOverride) {
      await updateDoc(doc(db, 'registrations', regNumber), {
        docCount: clampNum(remainingCount, 0, 30, true),
        docValidCount: clampNum(countsOverride.docValidCount, 0, 30, true),
        docRevisionCount: clampNum(countsOverride.docRevisionCount, 0, 30, true),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'registrations', regNumber), {
        docCount: clampNum(remainingCount, 0, 30, true),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Public Sanitized Announcements & Selection Batch Engine
// ---------------------------------------------------------------------------
export async function upsertAnnouncementFromRegistration(
  reg: Registration,
  published: boolean
): Promise<void> {
  const path = `announcements/${reg.regNumber}`;
  try {
    await setDoc(doc(db, 'announcements', reg.regNumber), {
      regNumber: reg.regNumber,
      maskedNisn: maskNisn(reg.nisn),
      fullName: clip(reg.fullName, 140),
      originSchool: clip(reg.originSchool, 140),
      pathwayId: clip(reg.pathwayId, 40),
      pathwayName: clip(reg.pathwayName, 80),
      assignedClass: clip(reg.assignedClass, 40),
      status: reg.status,
      selectionScore: clampNum(reg.selectionScore, 0, 200, false),
      selectionRank: clampNum(reg.selectionRank, 0, 100000, true),
      academicYear: clip(reg.academicYear, 20),
      note: clip(reg.status === 'diterima' ? 'Dinyatakan Diterima. Silakan lakukan daftar ulang sesuai jadwal.' : reg.adminNote, 400),
      published: Boolean(published),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncAllAnnouncements(
  actor: User,
  registrations: Registration[],
  published: boolean,
  config: SchoolConfig
): Promise<void> {
  try {
    // Save updated toggle on public_config/school
    await setDoc(
      doc(db, 'public_config', 'school'),
      sanitizeSchoolConfigPayload({ ...config, announcementPublished: published })
    );

    // Chunk batch writes at 400 max per Firestore batch
    const chunkSize = 350;
    for (let i = 0; i < registrations.length; i += chunkSize) {
      const chunk = registrations.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const reg of chunk) {
        batch.set(doc(db, 'announcements', reg.regNumber), {
          regNumber: reg.regNumber,
          maskedNisn: maskNisn(reg.nisn),
          fullName: clip(reg.fullName, 140),
          originSchool: clip(reg.originSchool, 140),
          pathwayId: clip(reg.pathwayId, 40),
          pathwayName: clip(reg.pathwayName, 80),
          assignedClass: clip(reg.assignedClass, 40),
          status: reg.status,
          selectionScore: clampNum(reg.selectionScore, 0, 200, false),
          selectionRank: clampNum(reg.selectionRank, 0, 100000, true),
          academicYear: clip(reg.academicYear, 20),
          note: clip(
            reg.status === 'diterima'
              ? 'Selamat! Dinyatakan diterima. Silakan cetak bukti dan daftar ulang sesuai jadwal.'
              : reg.adminNote,
            400
          ),
          published,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    await writeAuditLog(
      actor,
      published ? 'PUBLISH_ANNOUNCEMENT' : 'UNPUBLISH_ANNOUNCEMENT',
      'announcements',
      published
        ? `Mempublikasikan pengumuman hasil seleksi untuk ${registrations.length} pendaftar.`
        : `Menarik sementara publikasi pengumuman hasil seleksi.`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'announcements');
  }
}

export async function batchApplySelection(
  actor: User,
  registrations: Registration[],
  config: SchoolConfig,
  weights: ScoringWeights,
  autoAssignClasses: boolean,
  autoAcceptByQuota: boolean
): Promise<Registration[]> {
  // Compute composite scores
  const scored = registrations.map((r) => ({
    ...r,
    selectionScore: calculateSelectionScore(r, weights),
  }));

  // Rank within each pathway
  const updatedMap = new Map<string, Registration>();
  for (const pw of config.pathways) {
    const group = scored
      .filter((r) => r.pathwayId === pw.id)
      .sort((a, b) => {
        if (b.selectionScore !== a.selectionScore) return b.selectionScore - a.selectionScore;
        if (pw.id === 'zonasi' && a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
        return b.reportAvgScore - a.reportAvgScore;
      });

    group.forEach((item, idx) => {
      const rank = idx + 1;
      let status = item.status;
      if (autoAcceptByQuota && item.status !== 'perlu_perbaikan') {
        status = rank <= pw.quotaSeats ? 'diterima' : 'ditolak';
      }
      updatedMap.set(item.regNumber, { ...item, selectionRank: rank, status });
    });
  }

  // Handle any registrations whose pathwayId was removed/renamed
  scored.forEach((item) => {
    if (!updatedMap.has(item.regNumber)) {
      updatedMap.set(item.regNumber, { ...item, selectionRank: 1 });
    }
  });

  const resultList = Array.from(updatedMap.values());

  // Optionally round-robin distribute accepted students evenly across active classes
  if (autoAssignClasses && config.classes.length > 0) {
    const accepted = resultList
      .filter((r) => r.status === 'diterima')
      .sort((a, b) => b.selectionScore - a.selectionScore);
    const counters = config.classes.map((c) => ({ name: c.name, cap: c.capacity, used: 0 }));

    let cursor = 0;
    for (const st of accepted) {
      let assigned = '';
      for (let attempt = 0; attempt < counters.length; attempt++) {
        const slot = counters[(cursor + attempt) % counters.length];
        if (slot.used < slot.cap) {
          slot.used += 1;
          assigned = slot.name;
          cursor = (cursor + attempt + 1) % counters.length;
          break;
        }
      }
      st.assignedClass = assigned;
    }
  }

  // Persist updates in batches
  try {
    const chunkSize = 200;
    for (let i = 0; i < resultList.length; i += chunkSize) {
      const chunk = resultList.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const r of chunk) {
        batch.update(doc(db, 'registrations', r.regNumber), {
          selectionScore: clampNum(r.selectionScore, 0, 200, false),
          selectionRank: clampNum(r.selectionRank, 0, 100000, true),
          status: r.status,
          assignedClass: clip(r.assignedClass, 40),
          verifiedBy: clip(actor.email || r.verifiedBy, 120),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'announcements', r.regNumber), {
          regNumber: r.regNumber,
          maskedNisn: maskNisn(r.nisn),
          fullName: clip(r.fullName, 140),
          originSchool: clip(r.originSchool, 140),
          pathwayId: clip(r.pathwayId, 40),
          pathwayName: clip(r.pathwayName, 80),
          assignedClass: clip(r.assignedClass, 40),
          status: r.status,
          selectionScore: clampNum(r.selectionScore, 0, 200, false),
          selectionRank: clampNum(r.selectionRank, 0, 100000, true),
          academicYear: clip(r.academicYear, 20),
          note: clip(
            r.status === 'diterima'
              ? 'Selamat! Dinyatakan diterima. Silakan cetak bukti dan daftar ulang sesuai jadwal.'
              : r.adminNote,
            400
          ),
          published: config.announcementPublished,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    await recalculatePublicStats(resultList);
    await writeAuditLog(
      actor,
      'RUN_SELECTION',
      'batch',
      `Menjalankan pemeringkatan seleksi (${resultList.length} pendaftar${autoAcceptByQuota ? ', penetapan kuota otomatis' : ''}${autoAssignClasses ? ', bagi kelas otomatis' : ''}).`
    );
    return resultList;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'registrations');
  }
}

export async function lookupAnnouncementByRegNumber(regNumber: string): Promise<AnnouncementRecord | null> {
  const cleanId = regNumber.trim().toUpperCase();
  if (!/^[A-Z0-9-]{4,40}$/.test(cleanId)) return null;
  try {
    const snap = await getDoc(doc(db, 'announcements', cleanId));
    if (!snap.exists()) return null;
    return snap.data() as AnnouncementRecord;
  } catch {
    // Non-published or non-existent docs return permission-denied by design
    return null;
  }
}

export async function listPublishedAnnouncements(): Promise<AnnouncementRecord[]> {
  const path = 'announcements';
  try {
    const q = query(collection(db, 'announcements'), where('published', '==', true), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AnnouncementRecord)
      .sort((a, b) => {
        if (a.status === 'diterima' && b.status !== 'diterima') return -1;
        if (b.status === 'diterima' && a.status !== 'diterima') return 1;
        return b.selectionScore - a.selectionScore;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------------------------
// Audit Logs, Backups, Restore & Explicit Demo Seeding
// ---------------------------------------------------------------------------
export async function writeAuditLog(
  actor: User,
  action: string,
  targetId: string,
  summary: string
): Promise<void> {
  const id = generateSafeId('log');
  try {
    await setDoc(doc(db, 'audit_logs', id), {
      actorUid: actor.uid,
      actorEmail: clip(actor.email || 'admin', 160),
      action: clip(action, 80),
      targetId: clip(targetId, 80),
      summary: clip(summary, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

export async function listAuditLogs(): Promise<AuditLog[]> {
  const path = 'audit_logs';
  try {
    const q = query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listBackups(): Promise<BackupRecord[]> {
  const path = 'backups';
  try {
    const q = query(collection(db, 'backups'), orderBy('createdAt', 'desc'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BackupRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createBackupRecord(
  actor: User,
  label: string,
  registrationsCount: number,
  announcementsCount: number,
  academicYear: string
): Promise<void> {
  const id = generateSafeId('bkp');
  const path = `backups/${id}`;
  try {
    await setDoc(doc(db, 'backups', id), {
      label: clip(label, 140),
      createdByEmail: clip(actor.email || '', 160),
      registrationsCount: clampNum(registrationsCount, 0, 100000, true),
      announcementsCount: clampNum(announcementsCount, 0, 100000, true),
      academicYear: clip(academicYear, 20),
      createdAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'EXPORT_BACKUP',
      id,
      `Membuat backup data "${label}" (${registrationsCount} pendaftar).`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteBackupRecord(actor: User, id: string): Promise<void> {
  const path = `backups/${id}`;
  try {
    await deleteDoc(doc(db, 'backups', id));
    await writeAuditLog(actor, 'DELETE_BACKUP_LOG', id, `Menghapus catatan riwayat backup ${id}.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function restoreFromBackupPayload(
  actor: User,
  payload: FullBackupPayload
): Promise<{ restoredCount: number }> {
  try {
    // 1. Restore school config
    if (payload.schoolConfig) {
      await setDoc(doc(db, 'public_config', 'school'), sanitizeSchoolConfigPayload(payload.schoolConfig));
    }

    // 2. Restore registrations & announcements in chunks
    const regs = Array.isArray(payload.registrations) ? payload.registrations : [];
    const chunkSize = 150;
    let maxSeq = 0;

    for (let i = 0; i < regs.length; i += chunkSize) {
      const chunk = regs.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const r of chunk) {
        const regId = clip(r.regNumber, 40).toUpperCase().replace(/[^A-Z0-9-]/g, '');
        if (regId.length < 5) continue;
        const seqMatch = regId.match(/(\d+)$/);
        if (seqMatch) maxSeq = Math.max(maxSeq, Number(seqMatch[1]));

        const clean = sanitizeRegistrationFields(r as RegistrationFormValues);
        const status: RegistrationStatus = ['menunggu', 'diterima', 'perlu_perbaikan', 'ditolak'].includes(r.status)
          ? r.status
          : 'menunggu';

        batch.set(doc(db, 'registrations', regId), {
          regNumber: regId,
          ownerUid: clip(r.ownerUid || actor.uid, 128),
          ...clean,
          assignedClass: clip(r.assignedClass, 40),
          status,
          adminNote: clip(r.adminNote, 1000),
          verifiedBy: clip(r.verifiedBy, 120),
          selectionScore: clampNum(r.selectionScore, 0, 200, false),
          selectionRank: clampNum(r.selectionRank, 0, 100000, true),
          docCount: clampNum(r.docCount, 0, 30, true),
          docValidCount: clampNum(r.docValidCount, 0, 30, true),
          docRevisionCount: clampNum(r.docRevisionCount, 0, 30, true),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'announcements', regId), {
          regNumber: regId,
          maskedNisn: maskNisn(clean.nisn),
          fullName: clean.fullName,
          originSchool: clean.originSchool,
          pathwayId: clean.pathwayId,
          pathwayName: clean.pathwayName,
          assignedClass: clip(r.assignedClass, 40),
          status,
          selectionScore: clampNum(r.selectionScore, 0, 200, false),
          selectionRank: clampNum(r.selectionRank, 0, 100000, true),
          academicYear: clean.academicYear,
          note: clip(r.adminNote, 400),
          published: Boolean(payload.schoolConfig?.announcementPublished),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    if (maxSeq > 0) {
      const counterRef = doc(db, 'counters', 'registration');
      const curSnap = await getDoc(counterRef);
      const curNum = curSnap.exists() ? Number(curSnap.data().lastNumber || 0) : 0;
      if (maxSeq > curNum) {
        await setDoc(counterRef, { lastNumber: maxSeq, updatedAt: serverTimestamp() });
      }
    }

    const latest = await listAllRegistrations();
    await recalculatePublicStats(latest);

    await writeAuditLog(
      actor,
      'RESTORE_BACKUP',
      'system',
      `Memulihkan ${regs.length} data pendaftar dan konfigurasi sekolah dari berkas backup JSON.`
    );

    return { restoredCount: regs.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'registrations');
  }
}

export async function seedDemoApplicants(actor: User, config: SchoolConfig): Promise<number> {
  const samples = buildDemoApplicants(config.academicYear);
  const existing = await listAllRegistrations();
  const existingNisn = new Set(existing.map((e) => e.nisn));

  let created = 0;
  for (const s of samples) {
    if (existingNisn.has(s.nisn)) continue;
    const { initialStatus, assignedClass, adminNote, ...formValues } = s;
    const reg = await createRegistration(actor, formValues, config, [], {
      isAdminCreate: true,
      status: initialStatus,
      assignedClass,
      adminNote,
    });
    const score = calculateSelectionScore(reg, {
      reportWeight: 0.5,
      distanceWeight: 0.35,
      achievementWeight: 0.15,
      maxDistanceKm: 15,
    });
    await updateDoc(doc(db, 'registrations', reg.regNumber), {
      selectionScore: score,
      updatedAt: serverTimestamp(),
    });
    await upsertAnnouncementFromRegistration(
      { ...reg, selectionScore: score },
      config.announcementPublished
    );
    created += 1;
  }

  // Also persist school config to Firestore if not yet stored
  const cfgSnap = await getDoc(doc(db, 'public_config', 'school'));
  if (!cfgSnap.exists()) {
    await setDoc(doc(db, 'public_config', 'school'), sanitizeSchoolConfigPayload(config));
  }

  const all = await listAllRegistrations();
  await recalculatePublicStats(all);
  await writeAuditLog(actor, 'SEED_DEMO', 'registrations', `Mengisi ${created} data contoh calon siswa untuk uji coba.`);
  return created;
}
