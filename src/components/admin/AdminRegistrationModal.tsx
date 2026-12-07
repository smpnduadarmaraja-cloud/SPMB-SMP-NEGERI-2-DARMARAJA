import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Printer,
  Save,
  Trash2,
  Upload,
  X,
  AlertCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  DOC_STATUS_META,
  FIELD_LIMITS,
  STATUS_META,
  type DocumentStatus,
  type Registration,
  type RegistrationDocument,
  type RegistrationFormValues,
  type RegistrationStatus,
  type SchoolConfig,
} from '../../types/ppdb';
import { EMPTY_REGISTRATION_FORM, INCOME_OPTIONS, RELIGION_OPTIONS } from '../../lib/defaults';
import {
  createRegistration,
  deleteRegistrationDocument,
  listRegistrationDocuments,
  updateRegistrationByAdmin,
  uploadRegistrationDocument,
  verifyDocumentByAdmin,
} from '../../lib/firestoreService';
import { extractFriendlyError } from '../../lib/firebase';
import { formatFileSize, isSafeDataUri, isSafeHttpUrl, prepareDocumentFile } from '../../lib/utils';
import { PrintableProofModal } from '../PrintableProofModal';

interface AdminRegistrationModalProps {
  mode: 'create' | 'edit';
  initialTab?: 'data' | 'documents';
  registration?: Registration | null;
  config: SchoolConfig;
  actor: User;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AdminRegistrationModal({
  mode,
  initialTab = 'data',
  registration,
  config,
  actor,
  onClose,
  onSaved,
  onNotify,
}: AdminRegistrationModalProps) {
  const [tab, setTab] = useState<'data' | 'documents'>(mode === 'create' ? 'data' : initialTab);
  const [form, setForm] = useState<RegistrationFormValues>(() => {
    if (mode === 'edit' && registration) {
      return {
        academicYear: registration.academicYear,
        pathwayId: registration.pathwayId,
        pathwayName: registration.pathwayName,
        preferredClass: registration.preferredClass || '',
        fullName: registration.fullName,
        nisn: registration.nisn,
        nik: registration.nik,
        kkNumber: registration.kkNumber || '',
        gender: registration.gender,
        birthPlace: registration.birthPlace,
        birthDate: registration.birthDate,
        religion: registration.religion,
        childOrder: registration.childOrder || 1,
        siblingsCount: registration.siblingsCount ?? 1,
        studentPhone: registration.studentPhone || '',
        studentEmail: registration.studentEmail || '',
        address: registration.address,
        rtRw: registration.rtRw || '',
        village: registration.village || '',
        district: registration.district || '',
        city: registration.city || '',
        postalCode: registration.postalCode || '',
        distanceKm: registration.distanceKm,
        originSchool: registration.originSchool,
        originSchoolNpsn: registration.originSchoolNpsn || '',
        graduationYear: registration.graduationYear || '',
        reportAvgScore: registration.reportAvgScore,
        achievementDesc: registration.achievementDesc || '',
        achievementScore: registration.achievementScore || 0,
        fatherName: registration.fatherName,
        fatherNik: registration.fatherNik || '',
        fatherJob: registration.fatherJob || '',
        fatherIncome: registration.fatherIncome || INCOME_OPTIONS[1],
        fatherPhone: registration.fatherPhone || '',
        motherName: registration.motherName,
        motherNik: registration.motherNik || '',
        motherJob: registration.motherJob || '',
        motherIncome: registration.motherIncome || INCOME_OPTIONS[0],
        motherPhone: registration.motherPhone || '',
        guardianName: registration.guardianName || '',
        guardianJob: registration.guardianJob || '',
        guardianPhone: registration.guardianPhone || '',
        kipNumber: registration.kipNumber || '',
      };
    }
    return EMPTY_REGISTRATION_FORM(config);
  });

  const [status, setStatus] = useState<RegistrationStatus>(registration?.status || 'menunggu');
  const [assignedClass, setAssignedClass] = useState(registration?.assignedClass || '');
  const [adminNote, setAdminNote] = useState(registration?.adminNote || '');
  const [selectionScore, setSelectionScore] = useState(registration?.selectionScore || 0);
  const [saving, setSaving] = useState(false);

  const [documents, setDocuments] = useState<RegistrationDocument[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [docNotes, setDocNotes] = useState<Record<string, string>>({});
  const [previewDoc, setPreviewDoc] = useState<RegistrationDocument | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [printOpen, setPrintOpen] = useState(false);

  useEffect(() => {
    if (mode === 'edit' && registration) {
      setLoadingDocs(true);
      listRegistrationDocuments(registration.regNumber)
        .then((list) => {
          setDocuments(list);
          const notes: Record<string, string> = {};
          list.forEach((d) => {
            notes[d.id] = d.note || '';
          });
          setDocNotes(notes);
        })
        .catch((err) => onNotify(extractFriendlyError(err), 'error'))
        .finally(() => setLoadingDocs(false));
    }
  }, [mode, registration, onNotify]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.fullName.trim().length < 2) {
      onNotify('Nama lengkap minimal 2 karakter.', 'error');
      return;
    }
    if (!FIELD_LIMITS.nisnPattern.test(form.nisn.trim())) {
      onNotify('NISN harus tepat 10 digit angka.', 'error');
      return;
    }
    if (!FIELD_LIMITS.nikPattern.test(form.nik.trim())) {
      onNotify('NIK harus tepat 16 digit angka.', 'error');
      return;
    }
    if (!FIELD_LIMITS.birthDatePattern.test(form.birthDate)) {
      onNotify('Tanggal lahir wajib diisi.', 'error');
      return;
    }
    if (form.address.trim().length < 4 || form.originSchool.trim().length < 2) {
      onNotify('Alamat domisili dan asal sekolah wajib diisi.', 'error');
      return;
    }
    if (form.fatherName.trim().length < 2 || form.motherName.trim().length < 2) {
      onNotify('Nama ayah dan ibu wajib diisi.', 'error');
      return;
    }

    setSaving(true);
    try {
      if (mode === 'create') {
        const created = await createRegistration(actor, form, config, [], {
          isAdminCreate: true,
          status,
          assignedClass,
          adminNote,
        });
        onNotify(`Pendaftar ${created.fullName} ditambahkan (${created.regNumber}).`, 'success');
      } else if (registration) {
        await updateRegistrationByAdmin(
          actor,
          registration,
          {
            ...form,
            status,
            assignedClass,
            adminNote,
            selectionScore,
          },
          config
        );
        onNotify(`Data ${form.fullName} berhasil diperbarui.`, 'success');
      }
      await onSaved();
      onClose();
    } catch (err) {
      onNotify(extractFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyDoc = async (docItem: RegistrationDocument, nextStatus: DocumentStatus) => {
    if (!registration) return;
    try {
      const note = docNotes[docItem.id] || '';
      await verifyDocumentByAdmin(actor, registration.regNumber, docItem.id, nextStatus, note, documents);
      setDocuments((prev) =>
        prev.map((d) => (d.id === docItem.id ? { ...d, status: nextStatus, note } : d))
      );
      onNotify(`Dokumen "${docItem.docTypeName}" ditandai ${DOC_STATUS_META[nextStatus].label}.`, 'success');
      await onSaved();
    } catch (err) {
      onNotify(extractFriendlyError(err), 'error');
    }
  };

  const handleAdminUploadDoc = async (
    docTypeId: string,
    docTypeName: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !registration) return;
    setUploadingId(docTypeId);
    try {
      const prepared = await prepareDocumentFile(file);
      const exists = documents.some((d) => d.id === docTypeId);
      const nextCount = exists ? documents.length : documents.length + 1;
      await uploadRegistrationDocument(
        registration.regNumber,
        registration.ownerUid,
        {
          docTypeId,
          docTypeName,
          fileName: prepared.fileName,
          mimeType: prepared.mimeType,
          sizeBytes: prepared.sizeBytes,
          fileData: prepared.dataUrl,
          externalUrl: '',
        },
        exists,
        nextCount
      );
      const fresh = await listRegistrationDocuments(registration.regNumber);
      setDocuments(fresh);
      await onSaved();
      onNotify(`Dokumen "${docTypeName}" berhasil diunggah.`, 'success');
    } catch (err) {
      onNotify(extractFriendlyError(err), 'error');
    } finally {
      setUploadingId(null);
    }
  };

  const handleAdminDeleteDoc = async (docId: string) => {
    if (!registration) return;
    try {
      const remaining = documents.filter((d) => d.id !== docId);
      await deleteRegistrationDocument(registration.regNumber, docId, remaining.length, true, {
        docValidCount: remaining.filter((d) => d.status === 'valid').length,
        docRevisionCount: remaining.filter((d) => d.status === 'perlu_perbaikan').length,
      });
      setDocuments(remaining);
      if (previewDoc?.id === docId) setPreviewDoc(null);
      await onSaved();
      onNotify('Dokumen dihapus.', 'info');
    } catch (err) {
      onNotify(extractFriendlyError(err), 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 overflow-y-auto flex items-start justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden my-4">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-slate-50 border-b border-slate-200">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-950 truncate">
              {mode === 'create'
                ? 'Tambah Pendaftar Baru (Manual Panitia)'
                : `${registration?.fullName} · ${registration?.regNumber}`}
            </h2>
            {mode === 'edit' && registration && (
              <p className="text-xs text-slate-500 mt-0.5">
                {registration.pathwayName} · Status:{' '}
                <span className={`font-semibold ${STATUS_META[status].textClass}`}>
                  {STATUS_META[status].label}
                </span>
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {mode === 'edit' && registration && (
              <button
                type="button"
                onClick={() => setPrintOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Bukti
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              aria-label="Tutup"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-tabs */}
        {mode === 'edit' && (
          <div className="px-6 pt-3 border-b border-slate-200 flex gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setTab('data')}
              className={`pb-3 border-b-2 transition-colors cursor-pointer ${
                tab === 'data'
                  ? 'border-brand text-slate-950'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Biodata & Status Seleksi
            </button>
            <button
              type="button"
              onClick={() => setTab('documents')}
              className={`pb-3 border-b-2 transition-colors cursor-pointer ${
                tab === 'documents'
                  ? 'border-brand text-slate-950'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Verifikasi Dokumen ({documents.length})
            </button>
          </div>
        )}

        {tab === 'data' ? (
          <form onSubmit={handleSave} className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
            {/* Verification & Status Box */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Status Pendaftaran
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as RegistrationStatus)}
                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md font-medium"
                >
                  <option value="menunggu">Menunggu Verifikasi</option>
                  <option value="diterima">Diterima</option>
                  <option value="perlu_perbaikan">Perlu Perbaikan</option>
                  <option value="ditolak">Belum Lolos</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Penempatan Kelas / Rombel
                </label>
                <select
                  value={assignedClass}
                  onChange={(e) => setAssignedClass(e.target.value)}
                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md"
                >
                  <option value="">Belum ditetapkan</option>
                  {config.classes.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name} ({c.program})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Skor Seleksi (Manual/Hasil)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={200}
                  value={selectionScore}
                  onChange={(e) => setSelectionScore(Number(e.target.value) || 0)}
                  className="w-full h-9 px-2.5 text-sm font-mono-num bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Panitia (terlihat oleh pendaftar jika perlu perbaikan)
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  placeholder="Contoh: Mohon unggah ulang foto Kartu Keluarga yang jelas."
                  className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            {/* Student Identity */}
            <div>
              <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wide mb-3">
                Identitas Calon Siswa
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-sm">
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-600 mb-1">Nama Lengkap *</label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Jalur *</label>
                  <select
                    value={form.pathwayId}
                    onChange={(e) => {
                      const pw = config.pathways.find((p) => p.id === e.target.value);
                      setForm({
                        ...form,
                        pathwayId: e.target.value,
                        pathwayName: pw?.name || e.target.value,
                      });
                    }}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md bg-white"
                  >
                    {config.pathways.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">NISN (10 digit) *</label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={form.nisn}
                    onChange={(e) => setForm({ ...form, nisn: e.target.value.replace(/\D/g, '') })}
                    className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">NIK (16 digit) *</label>
                  <input
                    type="text"
                    required
                    maxLength={16}
                    value={form.nik}
                    onChange={(e) => setForm({ ...form, nik: e.target.value.replace(/\D/g, '') })}
                    className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">No. KK</label>
                  <input
                    type="text"
                    maxLength={20}
                    value={form.kkNumber}
                    onChange={(e) =>
                      setForm({ ...form, kkNumber: e.target.value.replace(/\D/g, '') })
                    }
                    className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Jenis Kelamin</label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value as 'L' | 'P' })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md bg-white"
                  >
                    <option value="L">Laki-laki</option>
                    <option value="P">Perempuan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Tempat Lahir *</label>
                  <input
                    type="text"
                    required
                    value={form.birthPlace}
                    onChange={(e) => setForm({ ...form, birthPlace: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Tanggal Lahir *</label>
                  <input
                    type="date"
                    required
                    value={form.birthDate}
                    onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                    className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Agama</label>
                  <select
                    value={form.religion}
                    onChange={(e) => setForm({ ...form, religion: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md bg-white"
                  >
                    {RELIGION_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Asal Sekolah *</label>
                  <input
                    type="text"
                    required
                    value={form.originSchool}
                    onChange={(e) => setForm({ ...form, originSchool: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">No. HP Siswa</label>
                  <input
                    type="tel"
                    value={form.studentPhone}
                    onChange={(e) => setForm({ ...form, studentPhone: e.target.value })}
                    className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Rata-rata Rapor</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    max={100}
                    value={form.reportAvgScore}
                    onChange={(e) => setForm({ ...form, reportAvgScore: Number(e.target.value) })}
                    className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Jarak (km)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={500}
                    value={form.distanceKm}
                    onChange={(e) => setForm({ ...form, distanceKm: Number(e.target.value) })}
                    className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Skor Prestasi (0–100)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.achievementScore}
                    onChange={(e) =>
                      setForm({ ...form, achievementScore: Number(e.target.value) || 0 })
                    }
                    className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-600 mb-1">Alamat Domisili *</label>
                  <input
                    type="text"
                    required
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Desa / Kecamatan</label>
                  <input
                    type="text"
                    value={form.village}
                    onChange={(e) => setForm({ ...form, village: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md"
                  />
                </div>
              </div>
            </div>

            {/* Parent Info */}
            <div>
              <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wide mb-3">
                Data Orang Tua / Wali
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-sm">
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Nama Ayah *</label>
                  <input
                    type="text"
                    required
                    value={form.fatherName}
                    onChange={(e) => setForm({ ...form, fatherName: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Pekerjaan Ayah</label>
                  <input
                    type="text"
                    value={form.fatherJob}
                    onChange={(e) => setForm({ ...form, fatherJob: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">HP Ayah</label>
                  <input
                    type="tel"
                    value={form.fatherPhone}
                    onChange={(e) => setForm({ ...form, fatherPhone: e.target.value })}
                    className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Nama Ibu *</label>
                  <input
                    type="text"
                    required
                    value={form.motherName}
                    onChange={(e) => setForm({ ...form, motherName: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Pekerjaan Ibu</label>
                  <input
                    type="text"
                    value={form.motherJob}
                    onChange={(e) => setForm({ ...form, motherJob: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">HP Ibu</label>
                  <input
                    type="tel"
                    value={form.motherPhone}
                    onChange={(e) => setForm({ ...form, motherPhone: e.target.value })}
                    className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">No. KIP / PKH</label>
                  <input
                    type="text"
                    value={form.kipNumber}
                    onChange={(e) => setForm({ ...form, kipNumber: e.target.value })}
                    className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-600 mb-1">Keterangan Prestasi</label>
                  <input
                    type="text"
                    value={form.achievementDesc}
                    onChange={(e) => setForm({ ...form, achievementDesc: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-md"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-brand rounded-md cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : mode === 'create' ? 'Simpan Pendaftar Baru' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        ) : (
          <div className="p-6 max-h-[75vh] overflow-y-auto space-y-5">
            {loadingDocs ? (
              <p className="text-sm text-slate-500 py-6">Memuat dokumen pendaftar...</p>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {config.documentTypes.map((dt) => {
                  const docItem = documents.find((d) => d.id === dt.id || d.docTypeId === dt.id);
                  const busy = uploadingId === dt.id;
                  return (
                    <div key={dt.id} className="p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          {docItem?.fileData && docItem.mimeType.startsWith('image/') && isSafeDataUri(docItem.fileData) ? (
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(docItem)}
                              className="shrink-0 cursor-pointer"
                            >
                              <img
                                src={docItem.fileData}
                                alt={dt.name}
                                className="w-14 h-14 rounded object-cover border border-slate-200 hover:opacity-85"
                              />
                            </button>
                          ) : (
                            <div className="w-11 h-11 rounded bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4 text-slate-400" />
                            </div>
                          )}
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {dt.name}{' '}
                              <span className="text-xs font-normal text-slate-500">
                                · {dt.mandatory ? 'Wajib' : 'Opsional'}
                              </span>
                            </p>
                            {docItem ? (
                              <p className="text-xs text-slate-500 mt-0.5">
                                {docItem.fileName}
                                {docItem.sizeBytes > 0 ? ` (${formatFileSize(docItem.sizeBytes)})` : ''} ·{' '}
                                <span className={`font-semibold ${DOC_STATUS_META[docItem.status].textClass}`}>
                                  {DOC_STATUS_META[docItem.status].label}
                                </span>
                              </p>
                            ) : (
                              <p className="text-xs text-slate-400 mt-0.5">Belum diunggah oleh calon siswa</p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {docItem?.fileData && isSafeDataUri(docItem.fileData) && (
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(docItem)}
                              className="px-2.5 py-1.5 text-xs font-medium text-brand border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                            >
                              Pratinjau
                            </button>
                          )}
                          {docItem?.externalUrl && isSafeHttpUrl(docItem.externalUrl) && (
                            <a
                              href={docItem.externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-brand border border-slate-200 rounded-md hover:bg-slate-50"
                            >
                              Tautan <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer">
                            <Upload className="w-3 h-3" />
                            {busy ? '...' : docItem ? 'Ganti' : 'Unggah'}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,application/pdf"
                              disabled={busy}
                              onChange={(e) => void handleAdminUploadDoc(dt.id, dt.name, e)}
                              className="hidden"
                            />
                          </label>
                          {docItem && (
                            <button
                              type="button"
                              onClick={() => void handleAdminDeleteDoc(docItem.id)}
                              className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                              aria-label="Hapus dokumen"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {docItem && (
                        <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
                          <input
                            type="text"
                            value={docNotes[docItem.id] || ''}
                            onChange={(e) =>
                              setDocNotes((prev) => ({ ...prev, [docItem.id]: e.target.value }))
                            }
                            placeholder="Catatan verifikasi dokumen (opsional)..."
                            className="flex-1 h-8 px-2.5 text-xs border border-slate-200 rounded-md"
                          />
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleVerifyDoc(docItem, 'valid')}
                              className="inline-flex items-center gap-1 px-3 h-8 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Valid
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleVerifyDoc(docItem, 'perlu_perbaikan')}
                              className="inline-flex items-center gap-1 px-3 h-8 text-xs font-medium text-orange-800 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-md cursor-pointer"
                            >
                              <AlertCircle className="w-3.5 h-3.5" />
                              Perbaikan
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {previewDoc && previewDoc.fileData && isSafeDataUri(previewDoc.fileData) && (
              <div className="border border-slate-300 rounded-lg p-4 bg-slate-50">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-semibold text-slate-900">
                    Pratinjau: {previewDoc.docTypeName} ({previewDoc.fileName})
                  </p>
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(null)}
                    className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Tutup pratinjau
                  </button>
                </div>
                {previewDoc.mimeType.startsWith('image/') ? (
                  <img
                    src={previewDoc.fileData}
                    alt={previewDoc.docTypeName}
                    className="max-h-[420px] mx-auto rounded border border-slate-200 bg-white"
                  />
                ) : (
                  <div className="text-center py-6">
                    <a
                      href={previewDoc.fileData}
                      download={previewDoc.fileName}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand rounded-md"
                    >
                      Unduh Berkas PDF ({previewDoc.fileName})
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {printOpen && registration && (
        <PrintableProofModal
          registration={{ ...registration, ...form, status, assignedClass, adminNote, selectionScore }}
          documents={documents}
          config={config}
          onClose={() => setPrintOpen(false)}
        />
      )}
    </div>
  );
}
