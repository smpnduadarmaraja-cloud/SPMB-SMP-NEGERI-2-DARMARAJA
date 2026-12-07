import writeXlsxFile, { type Row } from 'write-excel-file/browser';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  STATUS_META,
  type AnnouncementRecord,
  type FullBackupPayload,
  type Registration,
  type RegistrationDocument,
  type SchoolConfig,
} from '../types/ppdb';
import {
  formatDateId,
  formatShortDateId,
  hexToRgb,
  sanitizeSpreadsheetText,
  timestampToIso,
  triggerBlobDownload,
} from './utils';

export async function exportRegistrationsToExcel(
  registrations: Registration[],
  config: SchoolConfig,
  label = 'semua'
): Promise<void> {
  const headerRow: Row = [
    { value: 'No', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'No. Pendaftaran', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Status', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Jalur', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Nama Lengkap', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'NISN', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'NIK', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'L/P', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Tempat Lahir', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Tanggal Lahir', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Agama', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Asal Sekolah', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Rata-rata Rapor', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Jarak (km)', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Skor Prestasi', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Skor Seleksi', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Peringkat', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Kelas Penempatan', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Alamat', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Desa/Kelurahan', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Kecamatan', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'No. HP Siswa', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Nama Ayah', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Pekerjaan Ayah', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'HP Ayah', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Nama Ibu', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Pekerjaan Ibu', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'HP Ibu', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'No. KIP/PKH', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Dokumen (Valid/Total)', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Catatan Panitia', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
    { value: 'Tanggal Daftar', fontWeight: 'bold', backgroundColor: '#EEF2FF' },
  ];

  const dataRows: Row[] = registrations.map((r, i) => [
    { type: Number, value: i + 1 },
    { type: String, value: sanitizeSpreadsheetText(r.regNumber) },
    { type: String, value: sanitizeSpreadsheetText(STATUS_META[r.status]?.label || r.status) },
    { type: String, value: sanitizeSpreadsheetText(r.pathwayName) },
    { type: String, value: sanitizeSpreadsheetText(r.fullName) },
    { type: String, value: sanitizeSpreadsheetText(r.nisn) },
    { type: String, value: sanitizeSpreadsheetText(r.nik) },
    { type: String, value: r.gender },
    { type: String, value: sanitizeSpreadsheetText(r.birthPlace) },
    { type: String, value: sanitizeSpreadsheetText(r.birthDate) },
    { type: String, value: sanitizeSpreadsheetText(r.religion) },
    { type: String, value: sanitizeSpreadsheetText(r.originSchool) },
    { type: Number, value: Number(r.reportAvgScore) || 0 },
    { type: Number, value: Number(r.distanceKm) || 0 },
    { type: Number, value: Number(r.achievementScore) || 0 },
    { type: Number, value: Number(r.selectionScore) || 0 },
    { type: Number, value: Number(r.selectionRank) || 0 },
    { type: String, value: sanitizeSpreadsheetText(r.assignedClass || '-') },
    { type: String, value: sanitizeSpreadsheetText(`${r.address}${r.rtRw ? ` RT/RW ${r.rtRw}` : ''}`) },
    { type: String, value: sanitizeSpreadsheetText(r.village) },
    { type: String, value: sanitizeSpreadsheetText(r.district) },
    { type: String, value: sanitizeSpreadsheetText(r.studentPhone) },
    { type: String, value: sanitizeSpreadsheetText(r.fatherName) },
    { type: String, value: sanitizeSpreadsheetText(r.fatherJob) },
    { type: String, value: sanitizeSpreadsheetText(r.fatherPhone) },
    { type: String, value: sanitizeSpreadsheetText(r.motherName) },
    { type: String, value: sanitizeSpreadsheetText(r.motherJob) },
    { type: String, value: sanitizeSpreadsheetText(r.motherPhone) },
    { type: String, value: sanitizeSpreadsheetText(r.kipNumber) },
    { type: String, value: `${r.docValidCount || 0}/${r.docCount || 0}` },
    { type: String, value: sanitizeSpreadsheetText(r.adminNote) },
    { type: String, value: formatShortDateId(r.createdAt) },
  ]);

  const slug = config.schoolName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
  const dateStamp = new Date().toISOString().slice(0, 10);

  await writeXlsxFile([headerRow, ...dataRows], {
    sheet: 'Data Pendaftar PPDB',
    stickyRowsCount: 1,
    columns: [
      { width: 5 },
      { width: 19 },
      { width: 20 },
      { width: 22 },
      { width: 28 },
      { width: 14 },
      { width: 20 },
      { width: 5 },
      { width: 16 },
      { width: 14 },
      { width: 14 },
      { width: 24 },
      { width: 14 },
      { width: 11 },
      { width: 12 },
      { width: 12 },
      { width: 10 },
      { width: 15 },
      { width: 32 },
      { width: 16 },
      { width: 16 },
      { width: 16 },
      { width: 22 },
      { width: 18 },
      { width: 16 },
      { width: 22 },
      { width: 18 },
      { width: 16 },
      { width: 18 },
      { width: 16 },
      { width: 32 },
      { width: 14 },
    ],
  }).toFile(`ppdb-${slug}-${label}-${dateStamp}.xlsx`);
}

export function exportRegistrationsToPdf(
  registrations: Registration[],
  config: SchoolConfig,
  titleSubtitle = 'Rekapitulasi Data Calon Peserta Didik'
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const { r, g, b } = hexToRgb(config.primaryColor);

  doc.setFillColor(r, g, b);
  doc.rect(0, 0, 297, 3.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(config.schoolName.toUpperCase(), 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${titleSubtitle} · Tahun Ajaran ${config.academicYear} · NPSN ${config.npsn}`,
    14,
    20.5
  );
  doc.text(
    `Dicetak pada: ${formatDateId(new Date().toISOString(), true)} · Total Data: ${registrations.length} pendaftar`,
    14,
    25.5
  );

  doc.setDrawColor(203, 213, 225);
  doc.line(14, 28.5, 283, 28.5);

  autoTable(doc, {
    startY: 32,
    head: [
      [
        'No',
        'No. Daftar',
        'Nama Lengkap',
        'NISN',
        'L/P',
        'Asal Sekolah',
        'Jalur',
        'Rapor',
        'Jarak',
        'Skor',
        'Kelas',
        'Status',
      ],
    ],
    body: registrations.map((item, idx) => [
      String(idx + 1),
      item.regNumber,
      item.fullName,
      item.nisn,
      item.gender,
      item.originSchool,
      item.pathwayName,
      item.reportAvgScore.toFixed(1),
      `${item.distanceKm.toFixed(1)} km`,
      item.selectionScore > 0 ? item.selectionScore.toFixed(2) : '-',
      item.assignedClass || '-',
      STATUS_META[item.status]?.shortLabel || item.status,
    ]),
    styles: {
      fontSize: 8,
      cellPadding: 2.3,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [r, g, b],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { cellWidth: 31 },
      2: { cellWidth: 44 },
      3: { cellWidth: 23 },
      4: { halign: 'center', cellWidth: 9 },
      5: { cellWidth: 36 },
      6: { cellWidth: 32 },
      7: { halign: 'right', cellWidth: 14 },
      8: { halign: 'right', cellWidth: 16 },
      9: { halign: 'right', cellWidth: 14 },
      10: { halign: 'center', cellWidth: 16 },
      11: { cellWidth: 25 },
    },
    margin: { left: 14, right: 14 },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `${config.schoolName} — ${config.address}, ${config.city}`,
        14,
        204
      );
      doc.text(`Halaman ${data.pageNumber} dari ${pageCount}`, 283, 204, { align: 'right' });
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 140;
  if (finalY < 168) {
    const sigY = finalY + 12;
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${config.city}, ${formatDateId(new Date().toISOString())}`, 215, sigY);
    doc.text('Ketua Panitia PPDB,', 215, sigY + 5);
    doc.setFont('helvetica', 'bold');
    doc.text(config.committeeChairName || 'Panitia PPDB', 215, sigY + 21);
    doc.setFont('helvetica', 'normal');
    if (config.committeeChairNip) {
      doc.text(`NIP. ${config.committeeChairNip}`, 215, sigY + 25.5);
    }
  }

  const slug = config.schoolName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
  doc.save(`rekap-ppdb-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportRegistrationProofPdf(
  reg: Registration,
  config: SchoolConfig,
  documents: RegistrationDocument[]
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { r, g, b } = hexToRgb(config.primaryColor);

  doc.setFillColor(r, g, b);
  doc.rect(0, 0, 210, 4, 'F');

  // Kop Surat
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text('PANITIA PENERIMAAN PESERTA DIDIK BARU (PPDB)', 105, 16, { align: 'center' });

  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(config.schoolName.toUpperCase(), 105, 22.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${config.address}, ${config.city}, ${config.province} ${config.postalCode}`,
    105,
    27.5,
    { align: 'center' }
  );
  doc.text(
    `NPSN: ${config.npsn} · Telp: ${config.phone} · Email: ${config.email}`,
    105,
    31.5,
    { align: 'center' }
  );

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.7);
  doc.line(15, 35, 195, 35);
  doc.setLineWidth(0.2);
  doc.line(15, 36.2, 195, 36.2);

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(r, g, b);
  const titleText =
    reg.status === 'diterima'
      ? 'BUKTI PENDAFTARAN & KETERANGAN DITERIMA'
      : 'BUKTI PENDAFTARAN ONLINE PPDB';
  doc.text(titleText, 105, 44.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Tahun Ajaran ${reg.academicYear || config.academicYear}`, 105, 49.5, { align: 'center' });

  // Registration Number Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(15, 54, 180, 18, 2, 2, 'FD');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('NOMOR PENDAFTARAN', 21, 60.5);
  doc.text('JALUR PENERIMAAN', 95, 60.5);
  doc.text('STATUS SAAT INI', 150, 60.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text(reg.regNumber, 21, 67);
  doc.setFontSize(10);
  doc.text(reg.pathwayName, 95, 67);
  doc.setTextColor(r, g, b);
  doc.text(STATUS_META[reg.status]?.label || reg.status, 150, 67);

  autoTable(doc, {
    startY: 77,
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 1.8, textColor: [15, 23, 42] },
    columnStyles: {
      0: { cellWidth: 54, textColor: [71, 85, 105], fontStyle: 'bold' },
      1: { cellWidth: 4 },
      2: { cellWidth: 122 },
    },
    head: [[{ content: 'A. IDENTITAS CALON PESERTA DIDIK', colSpan: 3, styles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 9, cellPadding: 2.4 } }]],
    body: [
      ['Nama Lengkap', ':', reg.fullName],
      ['NISN / NIK', ':', `${reg.nisn} / ${reg.nik}`],
      ['Jenis Kelamin', ':', reg.gender === 'L' ? 'Laki-laki' : 'Perempuan'],
      ['Tempat, Tanggal Lahir', ':', `${reg.birthPlace}, ${formatDateId(reg.birthDate)}`],
      ['Agama', ':', reg.religion],
      ['Alamat Domisili', ':', `${reg.address}${reg.rtRw ? ` RT/RW ${reg.rtRw}` : ''}, ${reg.village || '-'}, Kec. ${reg.district || '-'}, ${reg.city || '-'}`],
      ['Asal Sekolah', ':', `${reg.originSchool}${reg.originSchoolNpsn ? ` (NPSN: ${reg.originSchoolNpsn})` : ''}`],
      ['Rata-rata Rapor / Jarak', ':', `${reg.reportAvgScore.toFixed(2)}  ·  Jarak ke sekolah: ${reg.distanceKm.toFixed(1)} km`],
      ...(reg.assignedClass ? [['Penempatan Kelas', ':', reg.assignedClass]] : []),
      ...(reg.selectionScore > 0 ? [['Skor / Peringkat Seleksi', ':', `${reg.selectionScore.toFixed(2)}${reg.selectionRank > 0 ? ` (Peringkat #${reg.selectionRank})` : ''}`]] : []),
    ],
    margin: { left: 15, right: 15 },
  });

  const yAfterA = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 140;

  autoTable(doc, {
    startY: yAfterA + 4,
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 1.8, textColor: [15, 23, 42] },
    columnStyles: {
      0: { cellWidth: 54, textColor: [71, 85, 105], fontStyle: 'bold' },
      1: { cellWidth: 4 },
      2: { cellWidth: 122 },
    },
    head: [[{ content: 'B. DATA ORANG TUA / WALI', colSpan: 3, styles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 9, cellPadding: 2.4 } }]],
    body: [
      ['Nama Ayah / Pekerjaan', ':', `${reg.fatherName}${reg.fatherJob ? ` (${reg.fatherJob})` : ''}`],
      ['No. HP Ayah', ':', reg.fatherPhone || '-'],
      ['Nama Ibu / Pekerjaan', ':', `${reg.motherName}${reg.motherJob ? ` (${reg.motherJob})` : ''}`],
      ['No. HP Ibu', ':', reg.motherPhone || '-'],
      ...(reg.guardianName ? [['Nama Wali / No. HP', ':', `${reg.guardianName} (${reg.guardianPhone || '-'})`]] : []),
      ...(reg.kipNumber ? [['No. KIP / PKH', ':', reg.kipNumber]] : []),
    ],
    margin: { left: 15, right: 15 },
  });

  const yAfterB = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 185;

  const docRows =
    documents.length > 0
      ? documents.map((d, i) => [
          String(i + 1),
          d.docTypeName,
          d.fileName,
          d.status === 'valid' ? 'Tervalidasi' : d.status === 'perlu_perbaikan' ? 'Perlu Perbaikan' : 'Menunggu',
        ])
      : [['-', 'Belum ada dokumen digital terunggah', '-', 'Bawa berkas asli saat verifikasi']];

  autoTable(doc, {
    startY: yAfterB + 4,
    head: [['No', 'Jenis Dokumen', 'Nama Berkas', 'Status']],
    body: docRows,
    styles: { fontSize: 8.5, cellPadding: 2, lineColor: [226, 232, 240], lineWidth: 0.2 },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    margin: { left: 15, right: 15 },
  });

  const yAfterC = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 225;
  const sigY = Math.min(yAfterC + 10, 248);

  if (reg.adminNote) {
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Catatan Panitia: ${reg.adminNote.slice(0, 180)}`, 15, sigY - 4);
  }

  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Calon Peserta Didik / Orang Tua,', 25, sigY + 6);
  doc.text(`${config.city}, ${formatDateId(new Date().toISOString())}`, 130, sigY + 1);
  doc.text('Ketua Panitia PPDB,', 130, sigY + 6);

  doc.setFont('helvetica', 'bold');
  doc.text(reg.fullName, 25, sigY + 24);
  doc.text(config.committeeChairName || 'Panitia PPDB', 130, sigY + 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  if (config.committeeChairNip) {
    doc.text(`NIP. ${config.committeeChairNip}`, 130, sigY + 28);
  }

  doc.setTextColor(100, 116, 139);
  doc.text(
    `Dokumen dicetak otomatis melalui Portal PPDB Online ${config.schoolName} · Kode: ${reg.regNumber}`,
    105,
    288,
    { align: 'center' }
  );

  doc.save(`bukti-ppdb-${reg.regNumber}.pdf`);
}

export function downloadJsonBackup(
  config: SchoolConfig,
  registrations: Registration[],
  announcements: AnnouncementRecord[],
  exportedBy: string
): FullBackupPayload {
  const payload: FullBackupPayload = {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    exportedBy,
    schoolConfig: {
      ...config,
      updatedAt: timestampToIso(config.updatedAt),
    },
    registrations: registrations.map((r) => ({
      ...r,
      createdAt: timestampToIso(r.createdAt),
      updatedAt: timestampToIso(r.updatedAt),
    })),
    announcements: announcements.map((a) => ({
      ...a,
      updatedAt: timestampToIso(a.updatedAt),
    })),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerBlobDownload(blob, `backup-ppdb-${config.academicYear.replace('/', '-')}-${dateStamp}.json`);
  return payload;
}

export function downloadSupabaseSqlSchema(config: SchoolConfig): void {
  const sql = `-- Skema PostgreSQL / Supabase Opsional untuk Portal PPDB Online
-- Sekolah: ${config.schoolName} (NPSN: ${config.npsn})
-- Diekspor pada: ${new Date().toISOString()}

create table if not exists public.school_config (
  id text primary key default 'school',
  school_name text not null,
  npsn text not null,
  education_level text not null,
  academic_year text not null,
  reg_prefix text not null default 'PPDB-2026',
  primary_color text not null default '#1E3A8A',
  accent_color text not null default '#B45309',
  registration_open boolean not null default true,
  announcement_published boolean not null default false,
  total_quota integer not null default 192,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create sequence if not exists public.ppdb_reg_seq start 1;

create table if not exists public.registrations (
  reg_number text primary key,
  owner_uid uuid not null references auth.users(id),
  academic_year text not null,
  pathway_id text not null,
  pathway_name text not null,
  preferred_class text default '',
  assigned_class text default '',
  status text not null default 'menunggu' check (status in ('menunggu', 'diterima', 'perlu_perbaikan', 'ditolak')),
  admin_note text default '',
  full_name text not null,
  nisn char(10) not null,
  nik char(16) not null,
  gender char(1) not null check (gender in ('L', 'P')),
  birth_place text not null,
  birth_date date not null,
  religion text not null,
  address text not null,
  distance_km numeric(6,2) not null default 0,
  origin_school text not null,
  report_avg_score numeric(5,2) not null default 0,
  achievement_score numeric(5,2) not null default 0,
  selection_score numeric(6,2) not null default 0,
  selection_rank integer not null default 0,
  father_name text not null,
  mother_name text not null,
  parent_details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.registration_documents (
  id text primary key,
  reg_number text not null references public.registrations(reg_number) on delete cascade,
  doc_type_id text not null,
  doc_type_name text not null,
  file_name text not null,
  storage_path text,
  external_url text,
  status text not null default 'menunggu' check (status in ('menunggu', 'valid', 'perlu_perbaikan')),
  note text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.school_config enable row level security;
alter table public.registrations enable row level security;
alter table public.registration_documents enable row level security;
`;
  const blob = new Blob([sql], { type: 'text/sql;charset=utf-8' });
  triggerBlobDownload(blob, 'schema-ppdb-supabase.sql');
}
