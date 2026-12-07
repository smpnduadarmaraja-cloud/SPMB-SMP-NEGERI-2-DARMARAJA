import type { Timestamp } from 'firebase/firestore';

export type EducationLevel = 'SD' | 'MI' | 'SMP' | 'MTs' | 'SMA' | 'MA' | 'SMK';

export type RegistrationStatus = 'menunggu' | 'diterima' | 'perlu_perbaikan' | 'ditolak';

export type DocumentStatus = 'menunggu' | 'valid' | 'perlu_perbaikan';

export type Gender = 'L' | 'P';

export interface PathwayConfig {
  id: string;
  name: string;
  quotaPercent: number;
  quotaSeats: number;
  description: string;
  criteria: string;
}

export interface ClassConfig {
  id: string;
  name: string;
  capacity: number;
  program: string;
}

export interface ScheduleItem {
  id: string;
  phase: string;
  title: string;
  startDate: string;
  endDate: string;
  description: string;
}

export interface RequirementItem {
  id: string;
  category: 'umum' | 'khusus';
  title: string;
  description: string;
  mandatory: boolean;
}

export interface DocumentTypeConfig {
  id: string;
  name: string;
  description: string;
  mandatory: boolean;
  pathways: string[]; // empty = all pathways
}

export interface SchoolConfig {
  schoolName: string;
  npsn: string;
  educationLevel: EducationLevel;
  accreditation: string;
  tagline: string;
  description: string;
  address: string;
  city: string;
  province: string;
  postalCode: string;
  website: string;
  email: string;
  phone: string;
  whatsapp: string;
  serviceHours: string;
  principalName: string;
  principalNip: string;
  committeeChairName: string;
  committeeChairNip: string;
  logoData: string; // empty -> uses default generated crest image
  primaryColor: string;
  accentColor: string;
  academicYear: string;
  regPrefix: string;
  registrationOpen: boolean;
  announcementPublished: boolean;
  announcementMessage: string;
  totalQuota: number;
  pathways: PathwayConfig[];
  classes: ClassConfig[];
  schedules: ScheduleItem[];
  requirements: RequirementItem[];
  documentTypes: DocumentTypeConfig[];
  updatedAt?: Timestamp | string | null;
}

export interface PublicStats {
  total: number;
  menunggu: number;
  diterima: number;
  perlu_perbaikan: number;
  ditolak: number;
  updatedAt?: Timestamp | string | null;
}

export interface Registration {
  regNumber: string;
  ownerUid: string;
  academicYear: string;
  pathwayId: string;
  pathwayName: string;
  preferredClass: string;
  assignedClass: string;
  status: RegistrationStatus;
  adminNote: string;
  verifiedBy: string;
  fullName: string;
  nisn: string;
  nik: string;
  kkNumber: string;
  gender: Gender;
  birthPlace: string;
  birthDate: string;
  religion: string;
  childOrder: number;
  siblingsCount: number;
  studentPhone: string;
  studentEmail: string;
  address: string;
  rtRw: string;
  village: string;
  district: string;
  city: string;
  postalCode: string;
  distanceKm: number;
  originSchool: string;
  originSchoolNpsn: string;
  graduationYear: string;
  reportAvgScore: number;
  achievementDesc: string;
  achievementScore: number;
  selectionScore: number;
  selectionRank: number;
  fatherName: string;
  fatherNik: string;
  fatherJob: string;
  fatherIncome: string;
  fatherPhone: string;
  motherName: string;
  motherNik: string;
  motherJob: string;
  motherIncome: string;
  motherPhone: string;
  guardianName: string;
  guardianJob: string;
  guardianPhone: string;
  kipNumber: string;
  docCount: number;
  docValidCount: number;
  docRevisionCount: number;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export type RegistrationFormValues = Omit<
  Registration,
  | 'regNumber'
  | 'ownerUid'
  | 'assignedClass'
  | 'status'
  | 'adminNote'
  | 'verifiedBy'
  | 'selectionScore'
  | 'selectionRank'
  | 'docCount'
  | 'docValidCount'
  | 'docRevisionCount'
  | 'createdAt'
  | 'updatedAt'
>;

export interface RegistrationDocument {
  id: string;
  ownerUid: string;
  docTypeId: string;
  docTypeName: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  fileData: string;
  externalUrl: string;
  status: DocumentStatus;
  note: string;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface PendingDocumentUpload {
  docTypeId: string;
  docTypeName: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  fileData: string;
  externalUrl: string;
}

export interface AnnouncementRecord {
  regNumber: string;
  maskedNisn: string;
  fullName: string;
  originSchool: string;
  pathwayId: string;
  pathwayName: string;
  assignedClass: string;
  status: RegistrationStatus;
  selectionScore: number;
  selectionRank: number;
  academicYear: string;
  note: string;
  published: boolean;
  updatedAt?: Timestamp | string | null;
}

export interface AdminMember {
  uid: string;
  email: string;
  name: string;
  title: string;
  addedBy: string;
  createdAt?: Timestamp | string | null;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetId: string;
  summary: string;
  createdAt?: Timestamp | string | null;
}

export interface BackupRecord {
  id: string;
  label: string;
  createdByEmail: string;
  registrationsCount: number;
  announcementsCount: number;
  academicYear: string;
  createdAt?: Timestamp | string | null;
}

export interface FullBackupPayload {
  version: string;
  exportedAt: string;
  exportedBy: string;
  schoolConfig: SchoolConfig;
  registrations: Array<Omit<Registration, 'createdAt' | 'updatedAt'> & { createdAt?: string; updatedAt?: string }>;
  announcements: Array<Omit<AnnouncementRecord, 'updatedAt'> & { updatedAt?: string }>;
}

export interface ScoringWeights {
  reportWeight: number;
  distanceWeight: number;
  achievementWeight: number;
  maxDistanceKm: number;
}

export const BOOTSTRAP_ADMIN_EMAIL = 'smpnduadarmaraja@gmail.com';

export const STATUS_META: Record<
  RegistrationStatus,
  { label: string; shortLabel: string; textClass: string; dotLabel: string; desc: string }
> = {
  menunggu: {
    label: 'Menunggu Verifikasi',
    shortLabel: 'Menunggu',
    textClass: 'text-amber-700',
    dotLabel: 'Sedang diproses panitia',
    desc: 'Data dan dokumen pendaftaran telah diterima dan menunggu pemeriksaan panitia PPDB.',
  },
  diterima: {
    label: 'Diterima',
    shortLabel: 'Diterima',
    textClass: 'text-emerald-700',
    dotLabel: 'Lolos seleksi PPDB',
    desc: 'Selamat! Calon peserta didik dinyatakan diterima. Silakan cetak bukti dan lakukan daftar ulang sesuai jadwal.',
  },
  perlu_perbaikan: {
    label: 'Perlu Perbaikan',
    shortLabel: 'Perbaikan',
    textClass: 'text-orange-700',
    dotLabel: 'Revisi data/dokumen diperlukan',
    desc: 'Panitia meminta perbaikan data atau unggah ulang dokumen persyaratan. Silakan periksa catatan di bawah.',
  },
  ditolak: {
    label: 'Belum Lolos',
    shortLabel: 'Belum Lolos',
    textClass: 'text-red-700',
    dotLabel: 'Tidak memenuhi kuota/syarat',
    desc: 'Mohon maaf, calon peserta didik belum dapat diterima pada jalur seleksi periode ini.',
  },
};

export const DOC_STATUS_META: Record<
  DocumentStatus,
  { label: string; textClass: string }
> = {
  menunggu: { label: 'Menunggu', textClass: 'text-amber-700' },
  valid: { label: 'Valid', textClass: 'text-emerald-700' },
  perlu_perbaikan: { label: 'Perlu Perbaikan', textClass: 'text-orange-700' },
};

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  schoolName: 140,
  npsn: 20,
  tagline: 220,
  description: 1200,
  address: 300,
  fullName: 140,
  nisnPattern: /^[0-9]{10}$/,
  nikPattern: /^[0-9]{16}$/,
  birthDatePattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  hexColorPattern: /^#[0-9a-fA-F]{6}$/,
  regPrefixPattern: /^[A-Z0-9-]+$/,
  maxLogoChars: 195000,
  maxDocDataChars: 270000,
  maxExternalUrl: 500,
} as const;
