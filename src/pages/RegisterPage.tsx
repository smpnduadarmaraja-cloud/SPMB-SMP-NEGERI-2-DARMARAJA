import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Link as LinkIcon,
  Lock,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  FIELD_LIMITS,
  type PendingDocumentUpload,
  type Registration,
  type RegistrationDocument,
  type RegistrationFormValues,
} from '../types/ppdb';
import { EMPTY_REGISTRATION_FORM, INCOME_OPTIONS, RELIGION_OPTIONS } from '../lib/defaults';
import { createRegistration, listRegistrationDocuments } from '../lib/firestoreService';
import { extractFriendlyError } from '../lib/firebase';
import { formatFileSize, isSafeHttpUrl, prepareDocumentFile } from '../lib/utils';
import { PrintableProofModal } from '../components/PrintableProofModal';

const STEPS = [
  { num: 1, title: 'Identitas Siswa' },
  { num: 2, title: 'Alamat & Asal Sekolah' },
  { num: 3, title: 'Orang Tua / Wali' },
  { num: 4, title: 'Dokumen & Kirim' },
];

export function RegisterPage() {
  const { config, user, authReady, loginWithGoogle, authLoading, setActivePage, refreshStats, notify } =
    useApp();

  const [step, setStep] = useState(1);
  const [form, setForm] = useState<RegistrationFormValues>(() => EMPTY_REGISTRATION_FORM(config));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pendingDocs, setPendingDocs] = useState<Record<string, PendingDocumentUpload>>({});
  const [linkDrafts, setLinkDrafts] = useState<Record<string, string>>({});
  const [uploadingDocId, setUploadingDocId] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [submittedReg, setSubmittedReg] = useState<Registration | null>(null);
  const [submittedDocs, setSubmittedDocs] = useState<RegistrationDocument[]>([]);
  const [showProof, setShowProof] = useState(false);
  const [copied, setCopied] = useState(false);

  const updateField = <K extends keyof RegistrationFormValues>(
    key: K,
    value: RegistrationFormValues[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handlePathwayChange = (pathwayId: string) => {
    const found = config.pathways.find((p) => p.id === pathwayId);
    setForm((prev) => ({
      ...prev,
      pathwayId,
      pathwayName: found?.name || pathwayId,
    }));
  };

  const validateStep = (targetStep: number): boolean => {
    const e: Record<string, string> = {};
    if (targetStep === 1) {
      if (!form.pathwayId) e.pathwayId = 'Pilih jalur penerimaan.';
      if (form.fullName.trim().length < 2) e.fullName = 'Nama lengkap minimal 2 karakter.';
      if (!FIELD_LIMITS.nisnPattern.test(form.nisn.trim())) {
        e.nisn = 'NISN harus terdiri dari tepat 10 angka.';
      }
      if (!FIELD_LIMITS.nikPattern.test(form.nik.trim())) {
        e.nik = 'NIK harus terdiri dari tepat 16 angka.';
      }
      if (form.birthPlace.trim().length < 2) e.birthPlace = 'Tempat lahir wajib diisi.';
      if (!FIELD_LIMITS.birthDatePattern.test(form.birthDate)) {
        e.birthDate = 'Pilih tanggal lahir yang valid.';
      }
    } else if (targetStep === 2) {
      if (form.address.trim().length < 4) e.address = 'Alamat domisili minimal 4 karakter.';
      if (form.originSchool.trim().length < 2) e.originSchool = 'Nama asal sekolah wajib diisi.';
      if (Number.isNaN(Number(form.reportAvgScore)) || form.reportAvgScore < 0 || form.reportAvgScore > 100) {
        e.reportAvgScore = 'Nilai rata-rata rapor harus antara 0 sampai 100.';
      }
      if (Number.isNaN(Number(form.distanceKm)) || form.distanceKm < 0 || form.distanceKm > 500) {
        e.distanceKm = 'Jarak ke sekolah harus antara 0 sampai 500 km.';
      }
    } else if (targetStep === 3) {
      if (form.fatherName.trim().length < 2) e.fatherName = 'Nama ayah wajib diisi.';
      if (form.motherName.trim().length < 2) e.motherName = 'Nama ibu wajib diisi.';
    } else if (targetStep === 4) {
      if (!agreed) e.agreed = 'Centang pernyataan kebenaran data terlebih dahulu.';
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleNext = () => {
    if (validateStep(step)) {
      setStep((s) => Math.min(4, s + 1));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      notify('Periksa kembali kolom yang masih belum lengkap atau tidak valid.', 'error');
    }
  };

  const handleFileUpload = async (
    docTypeId: string,
    docTypeName: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingDocId(docTypeId);
    try {
      const prepared = await prepareDocumentFile(file);
      setPendingDocs((prev) => ({
        ...prev,
        [docTypeId]: {
          docTypeId,
          docTypeName,
          fileName: prepared.fileName,
          mimeType: prepared.mimeType,
          sizeBytes: prepared.sizeBytes,
          fileData: prepared.dataUrl,
          externalUrl: '',
        },
      }));
      notify(`Dokumen "${docTypeName}" siap dikirim (${formatFileSize(prepared.sizeBytes)}).`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memproses berkas.', 'error');
    } finally {
      setUploadingDocId(null);
    }
  };

  const handleSaveExternalLink = (docTypeId: string, docTypeName: string) => {
    const url = (linkDrafts[docTypeId] || '').trim();
    if (!url || !isSafeHttpUrl(url)) {
      notify('Masukkan tautan yang valid diawali https:// atau http://', 'error');
      return;
    }
    setPendingDocs((prev) => ({
      ...prev,
      [docTypeId]: {
        docTypeId,
        docTypeName,
        fileName: 'Tautan Dokumen Online',
        mimeType: 'text/uri-list',
        sizeBytes: 0,
        fileData: '',
        externalUrl: url.slice(0, FIELD_LIMITS.maxExternalUrl),
      },
    }));
    notify(`Tautan untuk "${docTypeName}" ditambahkan.`, 'success');
  };

  const handleRemoveDoc = (docTypeId: string) => {
    setPendingDocs((prev) => {
      const next = { ...prev };
      delete next[docTypeId];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      notify('Silakan masuk dengan akun Google terlebih dahulu.', 'error');
      return;
    }
    if (!validateStep(1) || !validateStep(2) || !validateStep(3) || !validateStep(4)) {
      notify('Mohon lengkapi seluruh kolom wajib dan centang pernyataan.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const docsList = Object.values(pendingDocs);
      const created = await createRegistration(
        user,
        {
          ...form,
          academicYear: config.academicYear,
          studentEmail: form.studentEmail || user.email || '',
        },
        config,
        docsList
      );
      const savedDocs = await listRegistrationDocuments(created.regNumber);
      setSubmittedReg(created);
      setSubmittedDocs(savedDocs);
      void refreshStats();
      notify(`Pendaftaran berhasil! Nomor Anda: ${created.regNumber}`, 'success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      notify(extractFriendlyError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyReg = async (regNo: string) => {
    try {
      await navigator.clipboard.writeText(regNo);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Salin nomor pendaftaran secara manual.', 'info');
    }
  };

  // Success state
  if (submittedReg) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <div className="bg-white border border-slate-200 rounded-lg p-8 sm:p-10">
          <div className="w-11 h-11 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-950 mt-5">
            Pendaftaran Berhasil Tersimpan
          </h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Data calon peserta didik atas nama <strong className="text-slate-900">{submittedReg.fullName}</strong> telah masuk ke database resmi {config.schoolName} dan sedang menunggu verifikasi panitia.
          </p>

          <div className="mt-6 p-5 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500">Nomor Pendaftaran Otomatis</p>
              <p className="font-mono-num text-2xl sm:text-3xl font-semibold text-brand mt-1">
                {submittedReg.regNumber}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Simpan nomor ini untuk memantau hasil seleksi dan daftar ulang.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyReg(submittedReg.regNumber)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 self-start sm:self-center cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Tersalin' : 'Salin Nomor'}
            </button>
          </div>

          <dl className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-t border-slate-200 pt-6">
            <div>
              <dt className="text-xs text-slate-500">Jalur Penerimaan</dt>
              <dd className="font-medium text-slate-900 mt-0.5">{submittedReg.pathwayName}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Asal Sekolah</dt>
              <dd className="font-medium text-slate-900 mt-0.5">{submittedReg.originSchool}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Status Saat Ini</dt>
              <dd className="font-semibold text-amber-700 mt-0.5">Menunggu Verifikasi</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Dokumen Terunggah</dt>
              <dd className="font-mono-num font-medium text-slate-900 mt-0.5">
                {submittedDocs.length} berkas
              </dd>
            </div>
          </dl>

          <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setShowProof(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-brand rounded-md cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Cetak / Unduh Bukti PDF
            </button>
            <button
              type="button"
              onClick={() => setActivePage('status')}
              className="px-4 py-2.5 text-sm font-medium text-slate-800 border border-slate-300 rounded-md hover:border-slate-900 cursor-pointer whitespace-nowrap"
            >
              Lihat Status Saya
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmittedReg(null);
                setSubmittedDocs([]);
                setForm(EMPTY_REGISTRATION_FORM(config));
                setPendingDocs({});
                setAgreed(false);
                setStep(1);
              }}
              className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-950 cursor-pointer whitespace-nowrap"
            >
              Daftarkan Siswa Lain
            </button>
          </div>
        </div>

        {showProof && (
          <PrintableProofModal
            registration={submittedReg}
            documents={submittedDocs}
            config={config}
            onClose={() => setShowProof(false)}
          />
        )}
      </main>
    );
  }

  // Registration closed notice
  if (!config.registrationOpen) {
    return (
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-16">
        <div className="border border-slate-200 rounded-lg p-8 bg-slate-50">
          <Lock className="w-7 h-7 text-slate-500 mb-3" />
          <h1 className="font-display text-2xl font-semibold text-slate-950">
            Pendaftaran Online Sedang Ditutup
          </h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Saat ini masa pendaftaran PPDB {config.schoolName} Tahun Ajaran {config.academicYear} belum dibuka atau telah berakhir. Pendaftar yang sudah memiliki akun tetap dapat memeriksa status dan mengunduh bukti pendaftaran.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setActivePage('status')}
              className="px-4 py-2.5 text-sm font-medium text-white bg-brand rounded-md cursor-pointer"
            >
              Cek Status Saya
            </button>
            <button
              type="button"
              onClick={() => setActivePage('announcement')}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Lihat Pengumuman
            </button>
          </div>
        </div>
      </main>
    );
  }

  // Require verified Google Sign-In so student PII stays protected under ownerUid
  if (authReady && !user) {
    return (
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-16">
        <div className="border border-slate-200 rounded-lg p-8 sm:p-10 bg-white">
          <p className="text-xs font-medium text-brand">
            PPDB {config.academicYear} · {config.schoolName}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-950 mt-2">
            Masuk untuk Memulai Pendaftaran
          </h1>
          <p className="text-sm text-slate-600 mt-3 leading-relaxed">
            Untuk melindungi kerahasiaan data pribadi calon siswa dan orang tua (NIK, Kartu Keluarga, serta dokumen persyaratan), pendaftaran wajib menggunakan akun Google yang aktif. Satu akun dapat digunakan untuk memantau status, merevisi berkas, dan mencetak bukti pendaftaran kapan saja.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void loginWithGoogle()}
              className="px-5 py-3 text-sm font-semibold text-white bg-brand rounded-md transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {authLoading ? 'Menghubungkan...' : 'Masuk dengan Akun Google'}
            </button>
            <button
              type="button"
              onClick={() => setActivePage('home')}
              className="text-sm text-slate-600 hover:text-slate-950 cursor-pointer"
            >
              Kembali ke Informasi
            </button>
          </div>
        </div>
      </main>
    );
  }

  const relevantDocTypes = config.documentTypes.filter(
    (d) => d.pathways.length === 0 || d.pathways.includes(form.pathwayId)
  );

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 lg:py-12">
      <div className="pb-6 border-b border-slate-200">
        <p className="text-xs font-medium text-brand">
          Formulir Online · Tahun Ajaran {config.academicYear}
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-950 mt-1">
          Pendaftaran Calon Peserta Didik Baru
        </h1>
        <p className="text-sm text-slate-600 mt-1.5">
          Isi data sesuai dokumen resmi (Kartu Keluarga, Akta Kelahiran, dan SKL/Ijazah). Nomor pendaftaran akan diterbitkan otomatis setelah formulir dikirim.
        </p>
      </div>

      {/* Stepper */}
      <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2 my-8 p-1.5 bg-slate-100 rounded-lg">
        {STEPS.map((s) => {
          const active = step === s.num;
          const done = step > s.num;
          return (
            <li key={s.num}>
              <button
                type="button"
                onClick={() => {
                  if (s.num < step || validateStep(step)) {
                    setStep(s.num);
                  }
                }}
                className={`w-full px-3 py-2 rounded-md text-xs font-medium flex items-center gap-2 transition-colors text-left cursor-pointer ${
                  active
                    ? 'bg-white text-slate-950 shadow-sm'
                    : done
                      ? 'text-brand hover:bg-white/60'
                      : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <span className="font-mono-num shrink-0">
                  {done ? '✓' : `0${s.num}.`}
                </span>
                <span className="truncate">{s.title}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <form onSubmit={handleSubmit} noValidate className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8">
        {/* STEP 1: Identitas Siswa */}
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-950">01. Jalur & Identitas Calon Siswa</h2>
              <p className="text-xs text-slate-500 mt-0.5">Kolom bertanda * wajib diisi.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Jalur Penerimaan *
                </label>
                <select
                  value={form.pathwayId}
                  onChange={(e) => handlePathwayChange(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-slate-900"
                >
                  {config.pathways.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Kuota {p.quotaSeats})
                    </option>
                  ))}
                </select>
                {errors.pathwayId && <p className="text-xs text-red-600 mt-1">{errors.pathwayId}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pilihan Kelas / Program (Preferensi)
                </label>
                <select
                  value={form.preferredClass}
                  onChange={(e) => updateField('preferredClass', e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-slate-900"
                >
                  <option value="">Tentukan otomatis oleh panitia</option>
                  {config.classes.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name} — {c.program} (Kapasitas {c.capacity})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Lengkap Calon Siswa (Sesuai Akta/Ijazah) *
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={form.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  placeholder="Contoh: Nadia Putri Rahmawati"
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
                {errors.fullName && <p className="text-xs text-red-600 mt-1">{errors.fullName}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  NISN (10 Digit Angka) *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  value={form.nisn}
                  onChange={(e) => updateField('nisn', e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="0134567890"
                  className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
                {errors.nisn && <p className="text-xs text-red-600 mt-1">{errors.nisn}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  NIK Calon Siswa (16 Digit Angka) *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  value={form.nik}
                  onChange={(e) => updateField('nik', e.target.value.replace(/\D/g, '').slice(0, 16))}
                  placeholder="3211074504130001"
                  className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
                {errors.nik && <p className="text-xs text-red-600 mt-1">{errors.nik}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nomor Kartu Keluarga (KK)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={20}
                  value={form.kkNumber}
                  onChange={(e) => updateField('kkNumber', e.target.value.replace(/\D/g, '').slice(0, 20))}
                  placeholder="16 digit nomor KK"
                  className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Jenis Kelamin *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['L', 'P'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => updateField('gender', g)}
                      className={`h-10 text-sm font-medium rounded-md border transition-colors cursor-pointer ${
                        form.gender === g
                          ? 'bg-brand-soft border-brand text-brand font-semibold'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {g === 'L' ? 'Laki-laki' : 'Perempuan'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tempat Lahir *
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={form.birthPlace}
                  onChange={(e) => updateField('birthPlace', e.target.value)}
                  placeholder="Contoh: Sumedang"
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
                {errors.birthPlace && <p className="text-xs text-red-600 mt-1">{errors.birthPlace}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tanggal Lahir *
                </label>
                <input
                  type="date"
                  value={form.birthDate}
                  onChange={(e) => updateField('birthDate', e.target.value)}
                  className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
                {errors.birthDate && <p className="text-xs text-red-600 mt-1">{errors.birthDate}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Agama *</label>
                <select
                  value={form.religion}
                  onChange={(e) => updateField('religion', e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-slate-900"
                >
                  {RELIGION_OPTIONS.map((rel) => (
                    <option key={rel} value={rel}>
                      {rel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Anak ke-</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={form.childOrder}
                    onChange={(e) => updateField('childOrder', Number(e.target.value) || 1)}
                    className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Jml Saudara</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={form.siblingsCount}
                    onChange={(e) => updateField('siblingsCount', Number(e.target.value) || 0)}
                    className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  No. HP / WhatsApp Aktif
                </label>
                <input
                  type="tel"
                  maxLength={25}
                  value={form.studentPhone}
                  onChange={(e) => updateField('studentPhone', e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email</label>
                <input
                  type="email"
                  maxLength={150}
                  value={form.studentEmail || user?.email || ''}
                  onChange={(e) => updateField('studentEmail', e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Alamat & Asal Sekolah */}
        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-950">02. Alamat Domisili & Asal Sekolah</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Alamat dan jarak domisili digunakan untuk perhitungan seleksi jalur Zonasi/Domisili.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Alamat Lengkap (Jalan / Dusun / Kampung / No. Rumah) *
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={form.address}
                  onChange={(e) => updateField('address', e.target.value)}
                  placeholder="Contoh: Dusun Sukamaju Jl. Raya Darmaraja No. 12"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
                {errors.address && <p className="text-xs text-red-600 mt-1">{errors.address}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">RT / RW</label>
                <input
                  type="text"
                  maxLength={20}
                  value={form.rtRw}
                  onChange={(e) => updateField('rtRw', e.target.value)}
                  placeholder="02/03"
                  className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Desa / Kelurahan</label>
                <input
                  type="text"
                  maxLength={80}
                  value={form.village}
                  onChange={(e) => updateField('village', e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kecamatan</label>
                <input
                  type="text"
                  maxLength={80}
                  value={form.district}
                  onChange={(e) => updateField('district', e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kabupaten / Kota</label>
                <input
                  type="text"
                  maxLength={80}
                  value={form.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kode Pos</label>
                <input
                  type="text"
                  maxLength={10}
                  value={form.postalCode}
                  onChange={(e) => updateField('postalCode', e.target.value.replace(/\D/g, '').slice(0, 10))}
                  className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Perkiraan Jarak ke Sekolah (km) *
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={500}
                  value={form.distanceKm}
                  onChange={(e) => updateField('distanceKm', Number(e.target.value))}
                  className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
                {errors.distanceKm && <p className="text-xs text-red-600 mt-1">{errors.distanceKm}</p>}
              </div>
            </div>

            <div className="pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Asal Sekolah *
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={form.originSchool}
                  onChange={(e) => updateField('originSchool', e.target.value)}
                  placeholder="Contoh: SDN Darmaraja 1"
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
                {errors.originSchool && <p className="text-xs text-red-600 mt-1">{errors.originSchool}</p>}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">NPSN Asal</label>
                  <input
                    type="text"
                    maxLength={20}
                    value={form.originSchoolNpsn}
                    onChange={(e) => updateField('originSchoolNpsn', e.target.value)}
                    className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tahun Lulus</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={form.graduationYear}
                    onChange={(e) => updateField('graduationYear', e.target.value)}
                    className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nilai Rata-rata Rapor (Skala 0–100) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={100}
                  value={form.reportAvgScore}
                  onChange={(e) => updateField('reportAvgScore', Number(e.target.value))}
                  className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
                {errors.reportAvgScore && <p className="text-xs text-red-600 mt-1">{errors.reportAvgScore}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nomor KIP / PKH / KKS (Jika ada)
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={form.kipNumber}
                  onChange={(e) => updateField('kipNumber', e.target.value)}
                  placeholder="Khusus jalur Afirmasi / penerima bantuan"
                  className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Prestasi Akademik / Non-Akademik (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={form.achievementDesc}
                    onChange={(e) => updateField('achievementDesc', e.target.value)}
                    placeholder="Contoh: Juara 1 OSN Matematika Tingkat Kabupaten 2025"
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Estimasi Skor Prestasi (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.achievementScore}
                    onChange={(e) => updateField('achievementScore', Number(e.target.value) || 0)}
                    className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: Data Orang Tua / Wali */}
        {step === 3 && (
          <div className="space-y-8">
            <div>
              <h2 className="text-lg font-semibold text-slate-950">03. Identitas Orang Tua / Wali</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Lengkapi data ayah kandung, ibu kandung, serta wali jika siswa tinggal bersama wali.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 pb-2 border-b border-slate-200 mb-4">
                Data Ayah
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nama Lengkap Ayah *</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={form.fatherName}
                    onChange={(e) => updateField('fatherName', e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                  {errors.fatherName && <p className="text-xs text-red-600 mt-1">{errors.fatherName}</p>}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">NIK Ayah</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={20}
                    value={form.fatherNik}
                    onChange={(e) => updateField('fatherNik', e.target.value.replace(/\D/g, '').slice(0, 20))}
                    className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Pekerjaan Ayah</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.fatherJob}
                    onChange={(e) => updateField('fatherJob', e.target.value)}
                    placeholder="Wiraswasta, PNS, Petani, dll."
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Penghasilan / Bulan</label>
                  <select
                    value={form.fatherIncome}
                    onChange={(e) => updateField('fatherIncome', e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-slate-900"
                  >
                    {INCOME_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">No. HP / WA Ayah</label>
                  <input
                    type="tel"
                    maxLength={25}
                    value={form.fatherPhone}
                    onChange={(e) => updateField('fatherPhone', e.target.value)}
                    className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 pb-2 border-b border-slate-200 mb-4">
                Data Ibu
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nama Lengkap Ibu *</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={form.motherName}
                    onChange={(e) => updateField('motherName', e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                  {errors.motherName && <p className="text-xs text-red-600 mt-1">{errors.motherName}</p>}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">NIK Ibu</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={20}
                    value={form.motherNik}
                    onChange={(e) => updateField('motherNik', e.target.value.replace(/\D/g, '').slice(0, 20))}
                    className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Pekerjaan Ibu</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.motherJob}
                    onChange={(e) => updateField('motherJob', e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Penghasilan / Bulan</label>
                  <select
                    value={form.motherIncome}
                    onChange={(e) => updateField('motherIncome', e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-slate-900"
                  >
                    {INCOME_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">No. HP / WA Ibu</label>
                  <input
                    type="tel"
                    maxLength={25}
                    value={form.motherPhone}
                    onChange={(e) => updateField('motherPhone', e.target.value)}
                    className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 pb-2 border-b border-slate-200 mb-4">
                Data Wali (Opsional)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nama Wali</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={form.guardianName}
                    onChange={(e) => updateField('guardianName', e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Pekerjaan Wali</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.guardianJob}
                    onChange={(e) => updateField('guardianJob', e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">No. HP Wali</label>
                  <input
                    type="tel"
                    maxLength={25}
                    value={form.guardianPhone}
                    onChange={(e) => updateField('guardianPhone', e.target.value)}
                    className="w-full h-10 px-3 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: Unggah Dokumen & Konfirmasi */}
        {step === 4 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-950">04. Unggah Dokumen & Konfirmasi</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Unggah foto/gambar (JPG/PNG/WebP dikompresi otomatis), PDF (maks. 195 KB), atau tempel tautan Google Drive. Dokumen juga dapat dilengkapi kembali melalui menu Status sebelum verifikasi selesai.
              </p>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              {relevantDocTypes.map((dt) => {
                const uploaded = pendingDocs[dt.id];
                const isBusy = uploadingDocId === dt.id;
                return (
                  <div key={dt.id} className="p-4 sm:p-5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {dt.name}{' '}
                          <span className={`text-xs font-normal ${dt.mandatory ? 'text-brand' : 'text-slate-500'}`}>
                            · {dt.mandatory ? 'Wajib' : 'Opsional'}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">{dt.description}</p>
                      </div>

                      {!uploaded && (
                        <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer shrink-0 self-start transition-colors">
                          <Upload className="w-3.5 h-3.5" />
                          {isBusy ? 'Memproses...' : 'Pilih Berkas'}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,application/pdf"
                            disabled={isBusy}
                            onChange={(e) => void handleFileUpload(dt.id, dt.name, e)}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>

                    {uploaded ? (
                      <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {uploaded.fileData && uploaded.mimeType.startsWith('image/') ? (
                            <img
                              src={uploaded.fileData}
                              alt={uploaded.docTypeName}
                              className="w-12 h-12 rounded object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded bg-white border border-slate-200 flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4 text-brand" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-900 truncate">
                              {uploaded.fileName}
                            </p>
                            <p className="text-[11px] text-emerald-700 font-medium mt-0.5">
                              Siap dikirim{' '}
                              {uploaded.sizeBytes > 0 ? `· ${formatFileSize(uploaded.sizeBytes)}` : '· Tautan online'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveDoc(dt.id)}
                          className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                          aria-label={`Hapus ${dt.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="mt-3 flex gap-2">
                        <div className="relative flex-1">
                          <LinkIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="url"
                            value={linkDrafts[dt.id] || ''}
                            onChange={(e) =>
                              setLinkDrafts((prev) => ({ ...prev, [dt.id]: e.target.value }))
                            }
                            placeholder="Atau tempel tautan Google Drive (https://...)"
                            className="w-full h-9 pl-8 pr-3 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-slate-900"
                          />
                        </div>
                        {(linkDrafts[dt.id] || '').trim().length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleSaveExternalLink(dt.id, dt.name)}
                            className="px-3 h-9 text-xs font-medium text-brand border border-brand rounded-md hover:bg-brand-soft cursor-pointer whitespace-nowrap"
                          >
                            Pakai Tautan
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Review Summary */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-5">
              <h3 className="text-xs font-semibold text-slate-900 mb-3">Ringkasan Pendaftaran</h3>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Nama Lengkap</dt>
                  <dd className="font-semibold text-slate-900 text-right">{form.fullName || '-'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Jalur</dt>
                  <dd className="font-medium text-slate-900 text-right">{form.pathwayName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">NISN / NIK</dt>
                  <dd className="font-mono-num text-slate-900 text-right">
                    {form.nisn || '-'} / {form.nik ? `${form.nik.slice(0, 6)}...` : '-'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Asal Sekolah</dt>
                  <dd className="text-slate-900 text-right">{form.originSchool || '-'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Rapor / Jarak</dt>
                  <dd className="font-mono-num text-slate-900 text-right">
                    {form.reportAvgScore} · {form.distanceKm} km
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Orang Tua</dt>
                  <dd className="text-slate-900 text-right">
                    {form.fatherName || '-'} & {form.motherName || '-'}
                  </dd>
                </div>
              </dl>
            </div>

            <div>
              <label className="flex items-start gap-3 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => {
                    setAgreed(e.target.checked);
                    if (errors.agreed) {
                      setErrors((prev) => {
                        const n = { ...prev };
                        delete n.agreed;
                        return n;
                      });
                    }
                  }}
                  className="mt-1 w-4 h-4 rounded border-slate-300"
                />
                <span>
                  Saya menyatakan bahwa seluruh data dan dokumen yang saya isikan adalah benar dan sesuai dengan berkas asli. Apabila di kemudian hari ditemukan ketidaksesuaian, saya bersedia menerima keputusan pembatalan seleksi oleh panitia PPDB {config.schoolName}.
                </span>
              </label>
              {errors.agreed && <p className="text-xs text-red-600 mt-1.5 pl-7">{errors.agreed}</p>}
            </div>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="mt-8 pt-6 border-t border-slate-200 flex items-center justify-between gap-4">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => {
                setStep((s) => s - 1);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Sebelumnya
            </button>
          ) : (
            <span className="text-xs text-slate-400 font-mono-num">Langkah {step} / 4</span>
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-brand rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              Lanjutkan
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-brand rounded-md transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {submitting ? 'Menyimpan Pendaftaran...' : 'Kirim Pendaftaran'}
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
