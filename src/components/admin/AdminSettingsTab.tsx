import React, { useEffect, useState } from 'react';
import { Plus, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  FIELD_LIMITS,
  type EducationLevel,
  type SchoolConfig,
} from '../../types/ppdb';
import { DEFAULT_SCHOOL_CONFIG, THEME_PRESETS } from '../../lib/defaults';
import { saveSchoolConfig } from '../../lib/firestoreService';
import { extractFriendlyError } from '../../lib/firebase';
import { applyBrandTheme, compressImageFile, generateSafeId } from '../../lib/utils';
import { SchoolLogo } from '../SchoolLogo';

interface AdminSettingsTabProps {
  config: SchoolConfig;
  actor: User;
  onSaved: (next: SchoolConfig) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type SettingsSection = 'brand' | 'pathways' | 'schedule' | 'contact';

export function AdminSettingsTab({
  config,
  actor,
  onSaved,
  onNotify,
}: AdminSettingsTabProps) {
  const [draft, setDraft] = useState<SchoolConfig>(config);
  const [section, setSection] = useState<SettingsSection>('brand');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const handleColorPreview = (primary: string, accent: string) => {
    setDraft((prev) => ({ ...prev, primaryColor: primary, accentColor: accent }));
    if (FIELD_LIMITS.hexColorPattern.test(primary) && FIELD_LIMITS.hexColorPattern.test(accent)) {
      applyBrandTheme(primary, accent);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Unggah file gambar logo (PNG, JPG, atau WebP).', 'error');
      return;
    }
    try {
      const result = await compressImageFile(file, 360, FIELD_LIMITS.maxLogoChars, true);
      setDraft((prev) => ({ ...prev, logoData: result.dataUrl }));
      onNotify('Logo berhasil dimuat. Klik "Simpan Pengaturan" untuk menerapkan.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memproses logo.', 'error');
    }
  };

  const handleSave = async () => {
    if (draft.schoolName.trim().length < 2) {
      onNotify('Nama sekolah minimal 2 karakter.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveSchoolConfig(draft, actor);
      onSaved(draft);
      onNotify('Seluruh pengaturan sekolah berhasil disimpan ke database cloud.', 'success');
    } catch (err) {
      onNotify(extractFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const recalcQuotaFromPathways = () => {
    const sum = draft.pathways.reduce((acc, p) => acc + (Number(p.quotaSeats) || 0), 0);
    setDraft((prev) => ({ ...prev, totalQuota: Math.max(1, sum) }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-950">
            Pengaturan Sekolah & PPDB
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Ubah nama sekolah, logo, warna tampilan, jenjang, tahun ajaran, kelas, jalur, jadwal, persyaratan, dan kontak panitia.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDraft(DEFAULT_SCHOOL_CONFIG);
              applyBrandTheme(
                DEFAULT_SCHOOL_CONFIG.primaryColor,
                DEFAULT_SCHOOL_CONFIG.accentColor
              );
              onNotify('Draft dikembalikan ke nilai bawaan (belum disimpan).', 'info');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Bawaan
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand rounded-md cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {(
          [
            { id: 'brand', label: 'Profil, Logo & Warna' },
            { id: 'pathways', label: 'Jalur, Kuota & Kelas' },
            { id: 'schedule', label: 'Jadwal, Syarat & Dokumen' },
            { id: 'contact', label: 'Kontak & Pejabat' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
              section === item.id ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* SECTION 1: Profil, Logo & Warna */}
      {section === 'brand' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-slate-200">
            <SchoolLogo logoData={draft.logoData} schoolName={draft.schoolName} size="lg" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Logo Sekolah</p>
              <p className="text-xs text-slate-500 mt-0.5">
                Format PNG/JPG/WebP. Otomatis dikompresi untuk header portal dan kop surat bukti cetak.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Unggah Logo Baru
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleLogoUpload(e)}
                    className="hidden"
                  />
                </label>
                {draft.logoData && (
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, logoData: '' })}
                    className="px-3 py-1.5 text-xs text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                  >
                    Pakai Logo Bawaan
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Sekolah</label>
              <input
                type="text"
                maxLength={140}
                value={draft.schoolName}
                onChange={(e) => setDraft({ ...draft, schoolName: e.target.value })}
                className="w-full h-9 px-3 border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NPSN</label>
              <input
                type="text"
                maxLength={20}
                value={draft.npsn}
                onChange={(e) => setDraft({ ...draft, npsn: e.target.value })}
                className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Jenjang</label>
              <select
                value={draft.educationLevel}
                onChange={(e) =>
                  setDraft({ ...draft, educationLevel: e.target.value as EducationLevel })
                }
                className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white"
              >
                {(['SD', 'MI', 'SMP', 'MTs', 'SMA', 'MA', 'SMK'] as const).map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Akreditasi</label>
              <input
                type="text"
                maxLength={30}
                value={draft.accreditation}
                onChange={(e) => setDraft({ ...draft, accreditation: e.target.value })}
                placeholder="Akreditasi A"
                className="w-full h-9 px-3 border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tahun Pelajaran / Ajaran
              </label>
              <input
                type="text"
                maxLength={20}
                value={draft.academicYear}
                onChange={(e) => setDraft({ ...draft, academicYear: e.target.value })}
                placeholder="2026/2027"
                className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Prefix Nomor Pendaftaran
              </label>
              <input
                type="text"
                maxLength={20}
                value={draft.regPrefix}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    regPrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
                  })
                }
                placeholder="PPDB-2026"
                className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Total Kuota Daya Tampung
              </label>
              <input
                type="number"
                min={1}
                max={5000}
                value={draft.totalQuota}
                onChange={(e) => setDraft({ ...draft, totalQuota: Number(e.target.value) || 1 })}
                className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.registrationOpen}
                  onChange={(e) => setDraft({ ...draft, registrationOpen: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300"
                />
                <span>Buka Pendaftaran Online</span>
              </label>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tagline / Motto</label>
              <input
                type="text"
                maxLength={220}
                value={draft.tagline}
                onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
                className="w-full h-9 px-3 border border-slate-300 rounded-md"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Deskripsi Halaman Utama
              </label>
              <textarea
                rows={3}
                maxLength={1200}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pesan Resmi Halaman Pengumuman
              </label>
              <textarea
                rows={2}
                maxLength={800}
                value={draft.announcementMessage}
                onChange={(e) => setDraft({ ...draft, announcementMessage: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </div>
          </div>

          {/* Theme Color Picker */}
          <div className="pt-6 border-t border-slate-200 space-y-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">Warna Tampilan Utama</p>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih palet resmi atau sesuaikan kode warna hex sekolah Anda (pratinjau langsung aktif).
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {THEME_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => handleColorPreview(preset.primary, preset.accent)}
                  className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-md border cursor-pointer ${
                    draft.primaryColor.toLowerCase() === preset.primary.toLowerCase()
                      ? 'border-slate-900 bg-slate-50 text-slate-950'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-sm border border-black/10"
                    style={{ backgroundColor: preset.primary }}
                  />
                  {preset.name}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-6 text-xs">
              <label className="inline-flex items-center gap-2">
                <span className="font-medium text-slate-700">Warna Utama:</span>
                <input
                  type="color"
                  value={draft.primaryColor}
                  onChange={(e) => handleColorPreview(e.target.value, draft.accentColor)}
                  className="w-8 h-8 border border-slate-300 rounded cursor-pointer"
                />
                <span className="font-mono-num text-slate-600">{draft.primaryColor}</span>
              </label>
              <label className="inline-flex items-center gap-2">
                <span className="font-medium text-slate-700">Warna Aksen:</span>
                <input
                  type="color"
                  value={draft.accentColor}
                  onChange={(e) => handleColorPreview(draft.primaryColor, e.target.value)}
                  className="w-8 h-8 border border-slate-300 rounded cursor-pointer"
                />
                <span className="font-mono-num text-slate-600">{draft.accentColor}</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Jalur, Kuota & Kelas */}
      {section === 'pathways' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-950">
                  Jalur Penerimaan ({draft.pathways.length}/10)
                </h2>
                <p className="text-xs text-slate-500">
                  Atur jalur pendaftaran beserta kuota kursi dan persentasenya.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={recalcQuotaFromPathways}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Hitung Total Kuota
                </button>
                {draft.pathways.length < 10 && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        pathways: [
                          ...draft.pathways,
                          {
                            id: generateSafeId('jalur').slice(0, 20),
                            name: 'Jalur Baru',
                            quotaPercent: 10,
                            quotaSeats: 20,
                            description: '',
                            criteria: '',
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-brand rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Jalur
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-3">
              {draft.pathways.map((pw, idx) => (
                <div
                  key={pw.id}
                  className="border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs bg-slate-50/50"
                >
                  <div className="sm:col-span-5">
                    <label className="block text-slate-600 mb-1">Nama Jalur</label>
                    <input
                      type="text"
                      value={pw.name}
                      onChange={(e) => {
                        const next = [...draft.pathways];
                        next[idx] = { ...pw, name: e.target.value };
                        setDraft({ ...draft, pathways: next });
                      }}
                      className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-slate-600 mb-1">Kuota Kursi</label>
                    <input
                      type="number"
                      min={0}
                      value={pw.quotaSeats}
                      onChange={(e) => {
                        const next = [...draft.pathways];
                        next[idx] = { ...pw, quotaSeats: Number(e.target.value) || 0 };
                        setDraft({ ...draft, pathways: next });
                      }}
                      className="w-full h-8 px-2.5 font-mono-num bg-white border border-slate-300 rounded"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-slate-600 mb-1">Persentase (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={pw.quotaPercent}
                      onChange={(e) => {
                        const next = [...draft.pathways];
                        next[idx] = { ...pw, quotaPercent: Number(e.target.value) || 0 };
                        setDraft({ ...draft, pathways: next });
                      }}
                      className="w-full h-8 px-2.5 font-mono-num bg-white border border-slate-300 rounded"
                    />
                  </div>
                  <div className="sm:col-span-1 flex items-end justify-end">
                    <button
                      type="button"
                      disabled={draft.pathways.length <= 1}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          pathways: draft.pathways.filter((_, i) => i !== idx),
                        })
                      }
                      className="p-1.5 text-slate-400 hover:text-red-700 disabled:opacity-30 cursor-pointer"
                      aria-label="Hapus jalur"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="sm:col-span-6">
                    <label className="block text-slate-600 mb-1">Deskripsi</label>
                    <input
                      type="text"
                      value={pw.description}
                      onChange={(e) => {
                        const next = [...draft.pathways];
                        next[idx] = { ...pw, description: e.target.value };
                        setDraft({ ...draft, pathways: next });
                      }}
                      className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded"
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <label className="block text-slate-600 mb-1">Dasar Seleksi</label>
                    <input
                      type="text"
                      value={pw.criteria}
                      onChange={(e) => {
                        const next = [...draft.pathways];
                        next[idx] = { ...pw, criteria: e.target.value };
                        setDraft({ ...draft, pathways: next });
                      }}
                      className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-950">
                  Daftar Kelas / Rombongan Belajar ({draft.classes.length}/30)
                </h2>
                <p className="text-xs text-slate-500">
                  Sesuaikan nama kelas atau jurusan (mis. VII-A, X-IPA-1, X-TKJ-1) dan kapasitas.
                </p>
              </div>
              {draft.classes.length < 30 && (
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      classes: [
                        ...draft.classes,
                        {
                          id: generateSafeId('cls').slice(0, 20),
                          name: `Kelas ${draft.classes.length + 1}`,
                          capacity: 32,
                          program: 'Reguler',
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-brand rounded-md cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Kelas
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {draft.classes.map((cls, idx) => (
                <div
                  key={cls.id}
                  className="border border-slate-200 rounded-md p-3 space-y-2 bg-slate-50/50"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={cls.name}
                      onChange={(e) => {
                        const next = [...draft.classes];
                        next[idx] = { ...cls, name: e.target.value };
                        setDraft({ ...draft, classes: next });
                      }}
                      placeholder="Nama kelas"
                      className="flex-1 h-8 px-2 font-semibold bg-white border border-slate-300 rounded"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          classes: draft.classes.filter((_, i) => i !== idx),
                        })
                      }
                      className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={cls.program}
                      onChange={(e) => {
                        const next = [...draft.classes];
                        next[idx] = { ...cls, program: e.target.value };
                        setDraft({ ...draft, classes: next });
                      }}
                      placeholder="Program"
                      className="h-7 px-2 bg-white border border-slate-300 rounded"
                    />
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={cls.capacity}
                      onChange={(e) => {
                        const next = [...draft.classes];
                        next[idx] = { ...cls, capacity: Number(e.target.value) || 32 };
                        setDraft({ ...draft, classes: next });
                      }}
                      className="h-7 px-2 font-mono-num bg-white border border-slate-300 rounded"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: Jadwal, Syarat & Dokumen */}
      {section === 'schedule' && (
        <div className="space-y-6">
          {/* Jadwal */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-950">Jadwal Tahapan PPDB</h2>
              {draft.schedules.length < 20 && (
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      schedules: [
                        ...draft.schedules,
                        {
                          id: generateSafeId('sch').slice(0, 20),
                          phase: String(draft.schedules.length + 1).padStart(2, '0'),
                          title: 'Tahapan Baru',
                          startDate: '2026-07-01',
                          endDate: '2026-07-05',
                          description: '',
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-brand rounded-md cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Jadwal
                </button>
              )}
            </div>
            <div className="space-y-3 text-xs">
              {draft.schedules.map((sch, idx) => (
                <div
                  key={sch.id}
                  className="border border-slate-200 rounded-md p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 bg-slate-50/50"
                >
                  <input
                    type="text"
                    value={sch.title}
                    onChange={(e) => {
                      const next = [...draft.schedules];
                      next[idx] = { ...sch, title: e.target.value };
                      setDraft({ ...draft, schedules: next });
                    }}
                    placeholder="Judul tahapan"
                    className="sm:col-span-5 h-8 px-2.5 font-medium bg-white border border-slate-300 rounded"
                  />
                  <input
                    type="date"
                    value={sch.startDate}
                    onChange={(e) => {
                      const next = [...draft.schedules];
                      next[idx] = { ...sch, startDate: e.target.value };
                      setDraft({ ...draft, schedules: next });
                    }}
                    className="sm:col-span-3 h-8 px-2 font-mono-num bg-white border border-slate-300 rounded"
                  />
                  <input
                    type="date"
                    value={sch.endDate}
                    onChange={(e) => {
                      const next = [...draft.schedules];
                      next[idx] = { ...sch, endDate: e.target.value };
                      setDraft({ ...draft, schedules: next });
                    }}
                    className="sm:col-span-3 h-8 px-2 font-mono-num bg-white border border-slate-300 rounded"
                  />
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          schedules: draft.schedules.filter((_, i) => i !== idx),
                        })
                      }
                      className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={sch.description}
                    onChange={(e) => {
                      const next = [...draft.schedules];
                      next[idx] = { ...sch, description: e.target.value };
                      setDraft({ ...draft, schedules: next });
                    }}
                    placeholder="Keterangan singkat..."
                    className="sm:col-span-12 h-8 px-2.5 bg-white border border-slate-300 rounded"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Requirements */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-950">Persyaratan Pendaftaran</h2>
              {draft.requirements.length < 25 && (
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      requirements: [
                        ...draft.requirements,
                        {
                          id: generateSafeId('req').slice(0, 20),
                          category: 'umum',
                          title: 'Persyaratan Baru',
                          description: '',
                          mandatory: true,
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-brand rounded-md cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Syarat
                </button>
              )}
            </div>
            <div className="space-y-2.5 text-xs">
              {draft.requirements.map((req, idx) => (
                <div
                  key={req.id}
                  className="border border-slate-200 rounded-md p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 bg-slate-50/50"
                >
                  <input
                    type="text"
                    value={req.title}
                    onChange={(e) => {
                      const next = [...draft.requirements];
                      next[idx] = { ...req, title: e.target.value };
                      setDraft({ ...draft, requirements: next });
                    }}
                    className="sm:col-span-6 h-8 px-2.5 font-medium bg-white border border-slate-300 rounded"
                  />
                  <select
                    value={req.category}
                    onChange={(e) => {
                      const next = [...draft.requirements];
                      next[idx] = { ...req, category: e.target.value as 'umum' | 'khusus' };
                      setDraft({ ...draft, requirements: next });
                    }}
                    className="sm:col-span-3 h-8 px-2 bg-white border border-slate-300 rounded"
                  >
                    <option value="umum">Syarat Umum</option>
                    <option value="khusus">Syarat Khusus</option>
                  </select>
                  <label className="sm:col-span-2 inline-flex items-center gap-1.5 px-2">
                    <input
                      type="checkbox"
                      checked={req.mandatory}
                      onChange={(e) => {
                        const next = [...draft.requirements];
                        next[idx] = { ...req, mandatory: e.target.checked };
                        setDraft({ ...draft, requirements: next });
                      }}
                    />
                    Wajib
                  </label>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          requirements: draft.requirements.filter((_, i) => i !== idx),
                        })
                      }
                      className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={req.description}
                    onChange={(e) => {
                      const next = [...draft.requirements];
                      next[idx] = { ...req, description: e.target.value };
                      setDraft({ ...draft, requirements: next });
                    }}
                    className="sm:col-span-12 h-8 px-2.5 bg-white border border-slate-300 rounded"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Document Types */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-950">Jenis Dokumen Unggahan</h2>
              {draft.documentTypes.length < 15 && (
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      documentTypes: [
                        ...draft.documentTypes,
                        {
                          id: generateSafeId('doc').slice(0, 20),
                          name: 'Dokumen Baru',
                          description: '',
                          mandatory: false,
                          pathways: [],
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-brand rounded-md cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Jenis Dokumen
                </button>
              )}
            </div>
            <div className="space-y-2.5 text-xs">
              {draft.documentTypes.map((dt, idx) => (
                <div
                  key={dt.id}
                  className="border border-slate-200 rounded-md p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 bg-slate-50/50 items-center"
                >
                  <input
                    type="text"
                    value={dt.name}
                    onChange={(e) => {
                      const next = [...draft.documentTypes];
                      next[idx] = { ...dt, name: e.target.value };
                      setDraft({ ...draft, documentTypes: next });
                    }}
                    className="sm:col-span-4 h-8 px-2.5 font-medium bg-white border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={dt.description}
                    onChange={(e) => {
                      const next = [...draft.documentTypes];
                      next[idx] = { ...dt, description: e.target.value };
                      setDraft({ ...draft, documentTypes: next });
                    }}
                    placeholder="Petunjuk unggah"
                    className="sm:col-span-5 h-8 px-2.5 bg-white border border-slate-300 rounded"
                  />
                  <label className="sm:col-span-2 inline-flex items-center gap-1.5 px-1">
                    <input
                      type="checkbox"
                      checked={dt.mandatory}
                      onChange={(e) => {
                        const next = [...draft.documentTypes];
                        next[idx] = { ...dt, mandatory: e.target.checked };
                        setDraft({ ...draft, documentTypes: next });
                      }}
                    />
                    Wajib
                  </label>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          documentTypes: draft.documentTypes.filter((_, i) => i !== idx),
                        })
                      }
                      className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: Kontak & Pejabat */}
      {section === 'contact' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Sekolah</label>
            <input
              type="text"
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              className="w-full h-9 px-3 border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kabupaten / Kota</label>
            <input
              type="text"
              value={draft.city}
              onChange={(e) => setDraft({ ...draft, city: e.target.value })}
              className="w-full h-9 px-3 border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Provinsi</label>
            <input
              type="text"
              value={draft.province}
              onChange={(e) => setDraft({ ...draft, province: e.target.value })}
              className="w-full h-9 px-3 border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Pos</label>
            <input
              type="text"
              value={draft.postalCode}
              onChange={(e) => setDraft({ ...draft, postalCode: e.target.value })}
              className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Jam Layanan Panitia</label>
            <input
              type="text"
              value={draft.serviceHours}
              onChange={(e) => setDraft({ ...draft, serviceHours: e.target.value })}
              className="w-full h-9 px-3 border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Telepon Sekolah</label>
            <input
              type="text"
              value={draft.phone}
              onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
              className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp Panitia</label>
            <input
              type="text"
              value={draft.whatsapp}
              onChange={(e) => setDraft({ ...draft, whatsapp: e.target.value })}
              className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email Resmi</label>
            <input
              type="email"
              value={draft.email}
              onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              className="w-full h-9 px-3 border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Website Sekolah</label>
            <input
              type="url"
              value={draft.website}
              onChange={(e) => setDraft({ ...draft, website: e.target.value })}
              className="w-full h-9 px-3 border border-slate-300 rounded-md"
            />
          </div>
          <div className="pt-4 border-t border-slate-200 sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Kepala Sekolah</label>
              <input
                type="text"
                value={draft.principalName}
                onChange={(e) => setDraft({ ...draft, principalName: e.target.value })}
                className="w-full h-9 px-3 border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NIP Kepala Sekolah</label>
              <input
                type="text"
                value={draft.principalNip}
                onChange={(e) => setDraft({ ...draft, principalNip: e.target.value })}
                className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Ketua Panitia PPDB</label>
              <input
                type="text"
                value={draft.committeeChairName}
                onChange={(e) => setDraft({ ...draft, committeeChairName: e.target.value })}
                className="w-full h-9 px-3 border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NIP Ketua Panitia PPDB</label>
              <input
                type="text"
                value={draft.committeeChairNip}
                onChange={(e) => setDraft({ ...draft, committeeChairNip: e.target.value })}
                className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-md"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
