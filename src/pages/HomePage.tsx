import { useState } from 'react';
import { ArrowRight, ExternalLink, GraduationCap, MessageSquare, Phone, Mail, MapPin, Clock } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_HERO_IMAGE, DEFAULT_LIBRARY_IMAGE } from '../lib/defaults';
import { formatDateId, toWhatsappHref } from '../lib/utils';

export function HomePage() {
  const { config, stats, setActivePage } = useApp();
  const [heroError, setHeroError] = useState(false);
  const [libError, setLibError] = useState(false);

  const fillRatio =
    config.totalQuota > 0 ? Math.min(100, Math.round((stats.total / config.totalQuota) * 100)) : 0;

  const go = (page: 'register' | 'status' | 'announcement') => {
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <main className="bg-white">
      {/* Hero Section — Balanced 2-Column Editorial Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-14 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <p className="text-xs sm:text-sm text-slate-500 font-medium">
                <span>Jenjang {config.educationLevel}</span>
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                <span>Tahun Ajaran {config.academicYear}</span>
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                <span className={config.registrationOpen ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                  {config.registrationOpen ? 'Pendaftaran Dibuka' : 'Pendaftaran Ditutup'}
                </span>
              </p>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-[3.1rem] font-semibold text-slate-950 leading-[1.12] tracking-tight mt-5 max-w-xl">
                Penerimaan Peserta Didik Baru {config.schoolName}
              </h1>

              <p className="mt-4 text-base sm:text-lg text-slate-700 font-medium leading-relaxed max-w-xl">
                {config.tagline}
              </p>

              <p className="mt-3 text-sm sm:text-[15px] text-slate-600 leading-relaxed max-w-prose">
                {config.description}
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => go('register')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-brand rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                {config.registrationOpen ? 'Daftar Online Sekarang' : 'Lihat Formulir'}
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => go('announcement')}
                className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-medium text-slate-800 border border-slate-300 hover:border-slate-900 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                Cek Pengumuman
              </button>

              <button
                type="button"
                onClick={() => go('status')}
                className="text-sm font-medium text-brand hover:underline underline-offset-4 px-1 py-2 whitespace-nowrap cursor-pointer"
              >
                Status & Cetak Bukti
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col">
            <div className="relative w-full aspect-[16/10] lg:aspect-auto lg:flex-1 lg:min-h-[380px] rounded-lg overflow-hidden bg-slate-100 border border-slate-200">
              {heroError ? (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-100 to-slate-200">
                  <GraduationCap className="w-12 h-12 text-brand mb-3" />
                  <p className="font-display text-xl font-semibold text-slate-900">
                    {config.schoolName}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">{config.city}, {config.province}</p>
                </div>
              ) : (
                <img
                  src={DEFAULT_HERO_IMAGE}
                  alt={`Lingkungan sekolah ${config.schoolName}`}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroError(true)}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <p className="text-xs text-slate-500 mt-2.5 flex items-center justify-between gap-4">
              <span>{config.address}, {config.city}</span>
              <span className="font-mono-num shrink-0">NPSN {config.npsn}</span>
            </p>
          </div>
        </div>

        {/* Full-Width 4-Column Operational KPI Strip */}
        <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 border-y border-slate-200 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="py-5 pr-4 lg:px-6 lg:first:pl-0">
            <p className="text-xs text-slate-500 font-medium">Total Pendaftar Online</p>
            <p className="font-mono-num text-3xl font-semibold text-slate-950 mt-1.5">
              {stats.total.toLocaleString('id-ID')}
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {fillRatio}% dari daya tampung
            </p>
          </div>
          <div className="py-5 pl-4 lg:px-6">
            <p className="text-xs text-slate-500 font-medium">Kuota Daya Tampung</p>
            <p className="font-mono-num text-3xl font-semibold text-slate-950 mt-1.5">
              {config.totalQuota.toLocaleString('id-ID')}
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {config.classes.length} rombongan belajar
            </p>
          </div>
          <div className="py-5 pr-4 lg:px-6">
            <p className="text-xs text-slate-500 font-medium">Menunggu Verifikasi</p>
            <p className="font-mono-num text-3xl font-semibold text-amber-700 mt-1.5">
              {stats.menunggu.toLocaleString('id-ID')}
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {stats.perlu_perbaikan} perlu perbaikan berkas
            </p>
          </div>
          <div className="py-5 pl-4 lg:px-6 lg:last:pr-0">
            <p className="text-xs text-slate-500 font-medium">Dinyatakan Diterima</p>
            <p className="font-mono-num text-3xl font-semibold text-emerald-700 mt-1.5">
              {stats.diterima.toLocaleString('id-ID')}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {config.announcementPublished ? 'Pengumuman telah terbit' : 'Menunggu jadwal rilis'}
            </p>
          </div>
        </div>
      </section>

      {/* Section 2: Jalur Penerimaan & Kuota */}
      <section className="bg-slate-50 border-y border-slate-200 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-slate-200">
            <div>
              <p className="text-xs font-medium text-brand">01. Jalur & Daya Tampung</p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-950 mt-1.5">
                Jalur Penerimaan & Kuota Kursi
              </h2>
            </div>
            <p className="text-sm text-slate-600 max-w-md">
              Setiap calon peserta didik memilih satu jalur penerimaan sesuai domisili, kondisi ekonomi, prestasi, atau perpindahan tugas orang tua.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8">
            {config.pathways.map((pw, idx) => (
              <div
                key={pw.id}
                className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="text-lg font-semibold text-slate-950">
                      {String(idx + 1).padStart(2, '0')}. {pw.name}
                    </h3>
                    <span className="font-mono-num text-sm font-semibold text-brand shrink-0">
                      {pw.quotaSeats} kursi · {pw.quotaPercent}%
                    </span>
                  </div>

                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-3">
                    <div
                      className="h-full bg-brand-static rounded-full"
                      style={{ width: `${Math.min(100, Math.max(4, pw.quotaPercent))}%` }}
                    />
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed mt-4">{pw.description}</p>
                </div>

                <p className="text-xs text-slate-500 mt-5 pt-3 border-t border-slate-100">
                  <span className="font-semibold text-slate-700">Dasar seleksi: </span>
                  {pw.criteria}
                </p>
              </div>
            ))}
          </div>

          {/* Target Classes Strip */}
          {config.classes.length > 0 && (
            <div className="mt-8 pt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
              <span className="font-medium text-slate-800 shrink-0">
                Rombongan Belajar ({config.classes.length} kelas):
              </span>
              <p className="text-slate-600 tabular-nums">
                {config.classes
                  .map((c) => `${c.name} (${c.capacity})`)
                  .join(' · ')}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Section 3: Jadwal & Tahapan PPDB */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-brand">02. Linimasa Resmi</p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-950 mt-1.5">
              Jadwal Pelaksanaan PPDB {config.academicYear}
            </h2>
          </div>
          <p className="text-sm text-slate-600 max-w-md">
            Perhatikan batas waktu pendaftaran, perbaikan dokumen, pengumuman seleksi, dan daftar ulang di sekretariat sekolah.
          </p>
        </div>

        <div className="divide-y divide-slate-200">
          {config.schedules.map((item, idx) => (
            <div
              key={item.id}
              className="py-6 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-6 items-baseline"
            >
              <div className="md:col-span-1 font-mono-num text-sm font-semibold text-brand">
                {item.phase || String(idx + 1).padStart(2, '0')}
              </div>
              <div className="md:col-span-3 font-mono-num text-xs sm:text-sm text-slate-700">
                {formatDateId(item.startDate)}
                {item.endDate && item.endDate !== item.startDate
                  ? ` — ${formatDateId(item.endDate)}`
                  : ''}
              </div>
              <div className="md:col-span-3 font-semibold text-slate-950 text-base">
                {item.title}
              </div>
              <div className="md:col-span-5 text-sm text-slate-600 leading-relaxed">
                {item.description}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 4: Persyaratan, Dokumen & Kontak Panitia */}
      <section className="bg-slate-50 border-t border-slate-200 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            {/* Left: Requirements + Document Types */}
            <div className="lg:col-span-7 space-y-10">
              <div>
                <p className="text-xs font-medium text-brand">03. Ketentuan & Berkas</p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-950 mt-1.5">
                  Persyaratan Pendaftaran
                </h2>
                <div className="mt-6 divide-y divide-slate-200 border-y border-slate-200 bg-white rounded-lg px-6">
                  {config.requirements.map((req) => (
                    <div key={req.id} className="py-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">{req.title}</h3>
                        <span className="text-xs text-slate-500">
                          {req.category === 'umum' ? 'Syarat Umum' : 'Syarat Jalur Khusus'} ·{' '}
                          <span className={req.mandatory ? 'text-slate-900 font-medium' : 'text-slate-500'}>
                            {req.mandatory ? 'Wajib' : 'Sesuai Jalur'}
                          </span>
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                        {req.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-display text-xl font-semibold text-slate-950">
                  Dokumen Digital yang Diunggah
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  Siapkan foto/scan jelas (format JPG, PNG, WebP otomatis dikompresi, atau PDF maks. 195 KB / tautan Google Drive).
                </p>
                <div className="mt-4 divide-y divide-slate-200 border border-slate-200 bg-white rounded-lg px-6">
                  {config.documentTypes.map((docItem, i) => (
                    <div key={docItem.id} className="py-3.5 flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-slate-900">
                          <span className="font-mono-num text-slate-400 mr-2">
                            {String(i + 1).padStart(2, '0')}.
                          </span>
                          {docItem.name}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 pl-6">{docItem.description}</p>
                      </div>
                      <span
                        className={`text-xs shrink-0 font-medium ${
                          docItem.mandatory ? 'text-brand' : 'text-slate-500'
                        }`}
                      >
                        {docItem.mandatory ? 'Wajib' : 'Opsional'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Editorial Image + Contact Box */}
            <div className="lg:col-span-5 space-y-6">
              <div>
                <div className="aspect-[4/3] w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                  {libError ? (
                    <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400 text-sm">
                      Ruang Belajar {config.schoolName}
                    </div>
                  ) : (
                    <img
                      src={DEFAULT_LIBRARY_IMAGE}
                      alt={`Perpustakaan dan ruang belajar ${config.schoolName}`}
                      referrerPolicy="no-referrer"
                      onError={() => setLibError(true)}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <p className="text-xs text-slate-500 italic mt-2">
                  Lingkungan belajar dan fasilitas akademik {config.schoolName}.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-6">
                <p className="text-xs font-medium text-brand">04. Bantuan & Informasi</p>
                <h3 className="font-display text-xl font-semibold text-slate-950 mt-1">
                  Kontak Panitia PPDB
                </h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Mengalami kendala saat mengisi formulir atau mengunggah dokumen? Hubungi sekretariat panitia pada jam layanan berikut.
                </p>

                <dl className="mt-5 space-y-3 text-sm text-slate-700">
                  <div className="flex items-start gap-3">
                    <Clock className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <dt className="text-xs text-slate-500">Jam Layanan</dt>
                      <dd className="font-medium">{config.serviceHours}</dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Phone className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <dt className="text-xs text-slate-500">Telepon / WhatsApp</dt>
                      <dd className="font-mono-num font-medium">
                        {config.phone} · {config.whatsapp}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Mail className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <dt className="text-xs text-slate-500">Email Resmi</dt>
                      <dd className="font-medium break-all">{config.email}</dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <dt className="text-xs text-slate-500">Sekretariat</dt>
                      <dd>
                        {config.address}, {config.city}, {config.province}
                      </dd>
                    </div>
                  </div>
                </dl>

                {config.whatsapp && (
                  <a
                    href={toWhatsappHref(
                      config.whatsapp,
                      `Halo Panitia PPDB ${config.schoolName}, saya ingin bertanya mengenai pendaftaran TA ${config.academicYear}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-brand rounded-md transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    Hubungi via WhatsApp
                    <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
