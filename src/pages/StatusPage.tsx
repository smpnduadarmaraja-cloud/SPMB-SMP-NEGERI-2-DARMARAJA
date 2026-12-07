import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DOC_STATUS_META,
  FIELD_LIMITS,
  STATUS_META,
  type Registration,
  type RegistrationDocument,
  type RegistrationFormValues,
} from '../types/ppdb';
import {
  deleteRegistrationDocument,
  listMyRegistrations,
  listRegistrationDocuments,
  updateRegistrationByStudent,
  uploadRegistrationDocument,
} from '../lib/firestoreService';
import { extractFriendlyError } from '../lib/firebase';
import { formatDateId, formatFileSize, isSafeHttpUrl, prepareDocumentFile } from '../lib/utils';
import { PrintableProofModal } from '../components/PrintableProofModal';

export function StatusPage() {
  const { user, authReady, loginWithGoogle, authLoading, config, setActivePage, refreshStats, notify } =
    useApp();

  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedRegNumber, setSelectedRegNumber] = useState<string>('');
  const [documents, setDocuments] = useState<RegistrationDocument[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);

  const [proofOpen, setProofOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState<RegistrationFormValues | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [linkInputs, setLinkInputs] = useState<Record<string, string>>({});

  const loadMine = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const list = await listMyRegistrations(user.uid);
      setRegistrations(list);
      if (list.length > 0) {
        setSelectedRegNumber((prev) =>
          list.some((r) => r.regNumber === prev) ? prev : list[0].regNumber
        );
      } else {
        setSelectedRegNumber('');
      }
    } catch (err) {
      notify(extractFriendlyError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [user, notify]);

  const loadDocs = useCallback(
    async (regNo: string) => {
      if (!regNo) {
        setDocuments([]);
        return;
      }
      setDocsLoading(true);
      try {
        const list = await listRegistrationDocuments(regNo);
        setDocuments(list);
      } catch (err) {
        notify(extractFriendlyError(err), 'error');
      } finally {
        setDocsLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    if (authReady && user) {
      void loadMine();
    }
  }, [authReady, user, loadMine]);

  useEffect(() => {
    if (selectedRegNumber) {
      void loadDocs(selectedRegNumber);
    }
  }, [selectedRegNumber, loadDocs]);

  const activeReg = registrations.find((r) => r.regNumber === selectedRegNumber) || null;
  const isEditable =
    activeReg && (activeReg.status === 'menunggu' || activeReg.status === 'perlu_perbaikan');

  const startEdit = () => {
    if (!activeReg) return;
    setEditForm({
      academicYear: activeReg.academicYear,
      pathwayId: activeReg.pathwayId,
      pathwayName: activeReg.pathwayName,
      preferredClass: activeReg.preferredClass || '',
      fullName: activeReg.fullName,
      nisn: activeReg.nisn,
      nik: activeReg.nik,
      kkNumber: activeReg.kkNumber || '',
      gender: activeReg.gender,
      birthPlace: activeReg.birthPlace,
      birthDate: activeReg.birthDate,
      religion: activeReg.religion,
      childOrder: activeReg.childOrder || 1,
      siblingsCount: activeReg.siblingsCount ?? 1,
      studentPhone: activeReg.studentPhone || '',
      studentEmail: activeReg.studentEmail || '',
      address: activeReg.address,
      rtRw: activeReg.rtRw || '',
      village: activeReg.village || '',
      district: activeReg.district || '',
      city: activeReg.city || '',
      postalCode: activeReg.postalCode || '',
      distanceKm: activeReg.distanceKm,
      originSchool: activeReg.originSchool,
      originSchoolNpsn: activeReg.originSchoolNpsn || '',
      graduationYear: activeReg.graduationYear || '',
      reportAvgScore: activeReg.reportAvgScore,
      achievementDesc: activeReg.achievementDesc || '',
      achievementScore: activeReg.achievementScore || 0,
      fatherName: activeReg.fatherName,
      fatherNik: activeReg.fatherNik || '',
      fatherJob: activeReg.fatherJob || '',
      fatherIncome: activeReg.fatherIncome || '',
      fatherPhone: activeReg.fatherPhone || '',
      motherName: activeReg.motherName,
      motherNik: activeReg.motherNik || '',
      motherJob: activeReg.motherJob || '',
      motherIncome: activeReg.motherIncome || '',
      motherPhone: activeReg.motherPhone || '',
      guardianName: activeReg.guardianName || '',
      guardianJob: activeReg.guardianJob || '',
      guardianPhone: activeReg.guardianPhone || '',
      kipNumber: activeReg.kipNumber || '',
    });
    setEditing(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReg || !editForm) return;
    if (!FIELD_LIMITS.nisnPattern.test(editForm.nisn.trim())) {
      notify('NISN harus 10 digit angka.', 'error');
      return;
    }
    if (!FIELD_LIMITS.nikPattern.test(editForm.nik.trim())) {
      notify('NIK harus 16 digit angka.', 'error');
      return;
    }
    setSavingEdit(true);
    try {
      await updateRegistrationByStudent(activeReg.regNumber, activeReg.status, editForm);
      notify(
        activeReg.status === 'perlu_perbaikan'
          ? 'Perbaikan data berhasil dikirim ulang untuk verifikasi panitia.'
          : 'Data pendaftaran berhasil diperbarui.',
        'success'
      );
      setEditing(false);
      await loadMine();
      void refreshStats();
    } catch (err) {
      notify(extractFriendlyError(err), 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleUploadDoc = async (
    docTypeId: string,
    docTypeName: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeReg || !user) return;
    setUploadingId(docTypeId);
    try {
      const prepared = await prepareDocumentFile(file);
      const exists = documents.some((d) => d.id === docTypeId);
      const newCount = exists ? documents.length : documents.length + 1;
      await uploadRegistrationDocument(
        activeReg.regNumber,
        user.uid,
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
        newCount
      );
      notify(`Dokumen "${docTypeName}" berhasil diunggah.`, 'success');
      await loadDocs(activeReg.regNumber);
      await loadMine();
    } catch (err) {
      notify(extractFriendlyError(err), 'error');
    } finally {
      setUploadingId(null);
    }
  };

  const handleUploadLink = async (docTypeId: string, docTypeName: string) => {
    const url = (linkInputs[docTypeId] || '').trim();
    if (!activeReg || !user) return;
    if (!url || !isSafeHttpUrl(url)) {
      notify('Tautan harus diawali https:// atau http://', 'error');
      return;
    }
    setUploadingId(docTypeId);
    try {
      const exists = documents.some((d) => d.id === docTypeId);
      const newCount = exists ? documents.length : documents.length + 1;
      await uploadRegistrationDocument(
        activeReg.regNumber,
        user.uid,
        {
          docTypeId,
          docTypeName,
          fileName: 'Tautan Dokumen Online',
          mimeType: 'text/uri-list',
          sizeBytes: 0,
          fileData: '',
          externalUrl: url.slice(0, FIELD_LIMITS.maxExternalUrl),
        },
        exists,
        newCount
      );
      setLinkInputs((prev) => ({ ...prev, [docTypeId]: '' }));
      notify(`Tautan "${docTypeName}" berhasil disimpan.`, 'success');
      await loadDocs(activeReg.regNumber);
      await loadMine();
    } catch (err) {
      notify(extractFriendlyError(err), 'error');
    } finally {
      setUploadingId(null);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    if (!activeReg) return;
    try {
      await deleteRegistrationDocument(activeReg.regNumber, docId, Math.max(0, documents.length - 1));
      notify('Dokumen dihapus.', 'info');
      await loadDocs(activeReg.regNumber);
      await loadMine();
    } catch (err) {
      notify(extractFriendlyError(err), 'error');
    }
  };

  if (authReady && !user) {
    return (
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-16">
        <div className="border border-slate-200 rounded-lg p-8 sm:p-10 bg-white">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-950">
            Cek Status & Cetak Bukti Pendaftaran
          </h1>
          <p className="text-sm text-slate-600 mt-3 leading-relaxed">
            Masuk menggunakan akun Google yang Anda pakai saat mendaftar untuk melihat status verifikasi berkas, catatan perbaikan panitia, mengubah data jika diperlukan, dan mencetak bukti pendaftaran resmi.
          </p>
          <button
            type="button"
            disabled={authLoading}
            onClick={() => void loginWithGoogle()}
            className="mt-6 px-5 py-3 text-sm font-semibold text-white bg-brand rounded-md cursor-pointer disabled:opacity-60"
          >
            {authLoading ? 'Menghubungkan...' : 'Masuk dengan Akun Google'}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 lg:py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-brand">Akun Pendaftar · {user?.email}</p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-950 mt-1">
            Status Pendaftaran Saya
          </h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadMine()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
          <button
            type="button"
            onClick={() => setActivePage('register')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-brand rounded-md cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Daftar Baru
          </button>
        </div>
      </div>

      {loading && registrations.length === 0 ? (
        <div className="py-12 space-y-4">
          <div className="h-24 bg-slate-100 rounded-lg animate-pulse" />
          <div className="h-48 bg-slate-100 rounded-lg animate-pulse" />
        </div>
      ) : registrations.length === 0 ? (
        <div className="mt-10 border border-slate-200 rounded-lg p-10 text-center bg-slate-50">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Belum Ada Pendaftaran
          </h2>
          <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
            Akun Google ini belum memiliki data pendaftaran PPDB pada {config.schoolName}. Klik tombol di bawah untuk mengisi formulir pendaftaran baru.
          </p>
          <button
            type="button"
            onClick={() => setActivePage('register')}
            className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-brand rounded-md cursor-pointer"
          >
            Isi Formulir Pendaftaran
          </button>
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          {/* Switcher if multiple registrations under same parent account */}
          {registrations.length > 1 && (
            <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg">
              {registrations.map((r) => (
                <button
                  key={r.regNumber}
                  type="button"
                  onClick={() => {
                    setSelectedRegNumber(r.regNumber);
                    setEditing(false);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    r.regNumber === activeReg?.regNumber
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {r.fullName} · <span className="font-mono-num">{r.regNumber}</span>
                </button>
              ))}
            </div>
          )}

          {activeReg && (
            <>
              {/* Status Overview Card */}
              <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-6 border-b border-slate-200">
                  <div>
                    <p className="text-xs text-slate-500 font-mono-num">
                      {activeReg.regNumber} · {activeReg.pathwayName} · TA {activeReg.academicYear}
                    </p>
                    <h2 className="font-display text-2xl font-semibold text-slate-950 mt-1">
                      {activeReg.fullName}
                    </h2>
                    <p className={`text-sm font-semibold mt-2 ${STATUS_META[activeReg.status].textClass}`}>
                      Status: {STATUS_META[activeReg.status].label}
                    </p>
                    <p className="text-sm text-slate-600 mt-1 max-w-2xl">
                      {STATUS_META[activeReg.status].desc}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isEditable && !editing && (
                      <button
                        type="button"
                        onClick={startEdit}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        {activeReg.status === 'perlu_perbaikan' ? 'Perbaiki Data' : 'Edit Data'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setProofOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand rounded-md cursor-pointer whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Cetak / PDF Bukti
                    </button>
                  </div>
                </div>

                {activeReg.adminNote && (
                  <div className="mt-5 p-4 rounded-md border border-orange-200 bg-orange-50/70 flex items-start gap-3">
                    <AlertCircle className="w-4 h-4 text-orange-700 mt-0.5 shrink-0" />
                    <div className="text-sm text-slate-800">
                      <p className="font-semibold text-orange-900 text-xs">Catatan dari Panitia PPDB</p>
                      <p className="mt-0.5 leading-relaxed">{activeReg.adminNote}</p>
                    </div>
                  </div>
                )}

                <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Asal Sekolah</p>
                    <p className="font-medium text-slate-900 mt-0.5">{activeReg.originSchool}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Nilai Rapor / Jarak</p>
                    <p className="font-mono-num font-medium text-slate-900 mt-0.5">
                      {activeReg.reportAvgScore.toFixed(1)} · {activeReg.distanceKm.toFixed(1)} km
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Skor Seleksi</p>
                    <p className="font-mono-num font-medium text-slate-900 mt-0.5">
                      {activeReg.selectionScore > 0 ? activeReg.selectionScore.toFixed(2) : 'Belum dihitung'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Kelas Penempatan</p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {activeReg.assignedClass || 'Belum ditetapkan'}
                    </p>
                  </div>
                </div>

                {/* Inline Edit Form (only when editable) */}
                {editing && editForm && (
                  <form
                    onSubmit={handleSaveEdit}
                    className="mt-8 pt-6 border-t border-slate-200 space-y-5"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-950">
                        Ubah Data Pendaftaran
                      </h3>
                      <button
                        type="button"
                        onClick={() => setEditing(false)}
                        className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Nama Lengkap</label>
                        <input
                          type="text"
                          required
                          value={editForm.fullName}
                          onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                          className="w-full h-9 px-3 border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Jalur</label>
                        <select
                          value={editForm.pathwayId}
                          onChange={(e) => {
                            const pw = config.pathways.find((p) => p.id === e.target.value);
                            setEditForm({
                              ...editForm,
                              pathwayId: e.target.value,
                              pathwayName: pw?.name || e.target.value,
                            });
                          }}
                          className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white"
                        >
                          {config.pathways.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">NISN (10 digit)</label>
                        <input
                          type="text"
                          maxLength={10}
                          value={editForm.nisn}
                          onChange={(e) =>
                            setEditForm({ ...editForm, nisn: e.target.value.replace(/\D/g, '') })
                          }
                          className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">NIK (16 digit)</label>
                        <input
                          type="text"
                          maxLength={16}
                          value={editForm.nik}
                          onChange={(e) =>
                            setEditForm({ ...editForm, nik: e.target.value.replace(/\D/g, '') })
                          }
                          className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-slate-600 mb-1">Alamat Domisili</label>
                        <input
                          type="text"
                          required
                          value={editForm.address}
                          onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                          className="w-full h-9 px-3 border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Asal Sekolah</label>
                        <input
                          type="text"
                          required
                          value={editForm.originSchool}
                          onChange={(e) => setEditForm({ ...editForm, originSchool: e.target.value })}
                          className="w-full h-9 px-3 border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Nilai Rapor</label>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            max={100}
                            value={editForm.reportAvgScore}
                            onChange={(e) =>
                              setEditForm({ ...editForm, reportAvgScore: Number(e.target.value) })
                            }
                            className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-md"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Jarak (km)</label>
                          <input
                            type="number"
                            step="0.1"
                            min={0}
                            max={500}
                            value={editForm.distanceKm}
                            onChange={(e) =>
                              setEditForm({ ...editForm, distanceKm: Number(e.target.value) })
                            }
                            className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-md"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Nama Ayah</label>
                        <input
                          type="text"
                          required
                          value={editForm.fatherName}
                          onChange={(e) => setEditForm({ ...editForm, fatherName: e.target.value })}
                          className="w-full h-9 px-3 border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Nama Ibu</label>
                        <input
                          type="text"
                          required
                          value={editForm.motherName}
                          onChange={(e) => setEditForm({ ...editForm, motherName: e.target.value })}
                          className="w-full h-9 px-3 border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">No. HP Ayah / Ibu</label>
                        <input
                          type="tel"
                          value={editForm.fatherPhone}
                          onChange={(e) => setEditForm({ ...editForm, fatherPhone: e.target.value })}
                          className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">No. KIP / PKH</label>
                        <input
                          type="text"
                          value={editForm.kipNumber}
                          onChange={(e) => setEditForm({ ...editForm, kipNumber: e.target.value })}
                          className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-md"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing(false)}
                        className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={savingEdit}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand rounded-md cursor-pointer disabled:opacity-60"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {savingEdit
                          ? 'Menyimpan...'
                          : activeReg.status === 'perlu_perbaikan'
                            ? 'Simpan & Kirim Ulang Verifikasi'
                            : 'Simpan Perubahan'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Documents Manager */}
              <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8">
                <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-slate-200">
                  <div>
                    <h3 className="text-base font-semibold text-slate-950">
                      Dokumen Persyaratan
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isEditable
                        ? 'Anda dapat melengkapi atau mengganti dokumen selama status Menunggu atau Perlu Perbaikan.'
                        : 'Status pendaftaran sudah final sehingga dokumen terkunci.'}
                    </p>
                  </div>
                  <span className="font-mono-num text-xs text-slate-600">
                    {documents.filter((d) => d.status === 'valid').length}/{documents.length} tervalidasi
                  </span>
                </div>

                {docsLoading ? (
                  <div className="py-8 text-sm text-slate-500">Memuat dokumen...</div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {config.documentTypes.map((dt) => {
                      const existingDoc = documents.find((d) => d.id === dt.id || d.docTypeId === dt.id);
                      const busy = uploadingId === dt.id;
                      return (
                        <div key={dt.id} className="py-4 flex flex-col gap-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              {existingDoc?.fileData && existingDoc.mimeType.startsWith('image/') ? (
                                <img
                                  src={existingDoc.fileData}
                                  alt={dt.name}
                                  className="w-12 h-12 rounded object-cover border border-slate-200 shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                                  <FileText className="w-4 h-4 text-slate-400" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-slate-900">
                                  {dt.name}{' '}
                                  <span className="text-xs font-normal text-slate-500">
                                    · {dt.mandatory ? 'Wajib' : 'Opsional'}
                                  </span>
                                </p>
                                {existingDoc ? (
                                  <p className="text-xs text-slate-500 mt-0.5">
                                    {existingDoc.fileName}
                                    {existingDoc.sizeBytes > 0 ? ` (${formatFileSize(existingDoc.sizeBytes)})` : ''} ·{' '}
                                    <span className={`font-semibold ${DOC_STATUS_META[existingDoc.status].textClass}`}>
                                      {DOC_STATUS_META[existingDoc.status].label}
                                    </span>
                                  </p>
                                ) : (
                                  <p className="text-xs text-slate-400 mt-0.5">Belum diunggah</p>
                                )}
                                {existingDoc?.note && (
                                  <p className="text-xs text-orange-700 mt-1">
                                    Catatan: {existingDoc.note}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {existingDoc?.externalUrl && isSafeHttpUrl(existingDoc.externalUrl) && (
                                <a
                                  href={existingDoc.externalUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-brand border border-slate-200 rounded-md hover:bg-slate-50"
                                >
                                  Buka <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                              {isEditable && (
                                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer">
                                  <Upload className="w-3.5 h-3.5" />
                                  {busy ? 'Mengunggah...' : existingDoc ? 'Ganti Berkas' : 'Unggah'}
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp,application/pdf"
                                    disabled={busy}
                                    onChange={(e) => void handleUploadDoc(dt.id, dt.name, e)}
                                    className="hidden"
                                  />
                                </label>
                              )}
                              {isEditable && existingDoc && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteDoc(existingDoc.id)}
                                  className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                                  aria-label={`Hapus ${dt.name}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>

                          {isEditable && !existingDoc && (
                            <div className="flex gap-2 pl-0 sm:pl-13">
                              <input
                                type="url"
                                value={linkInputs[dt.id] || ''}
                                onChange={(e) =>
                                  setLinkInputs((prev) => ({ ...prev, [dt.id]: e.target.value }))
                                }
                                placeholder="Atau simpan tautan Google Drive (https://...)"
                                className="flex-1 h-8 px-2.5 text-xs border border-slate-200 rounded-md"
                              />
                              {(linkInputs[dt.id] || '').trim() && (
                                <button
                                  type="button"
                                  onClick={() => void handleUploadLink(dt.id, dt.name)}
                                  className="px-3 h-8 text-xs font-medium text-brand border border-brand rounded-md cursor-pointer"
                                >
                                  Simpan Tautan
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <p className="text-xs text-slate-400 mt-4 pt-4 border-t border-slate-100">
                  Terdaftar pada {formatDateId(activeReg.createdAt, true)} · Terakhir diperbarui{' '}
                  {formatDateId(activeReg.updatedAt, true)}
                </p>
              </div>
            </>
          )}
        </div>
      )}

      {proofOpen && activeReg && (
        <PrintableProofModal
          registration={activeReg}
          documents={documents}
          config={config}
          onClose={() => setProofOpen(false)}
        />
      )}
    </main>
  );
}
