import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Database, Download, FileSpreadsheet, FileText, Users } from 'lucide-react';
import { STATUS_META, type Registration, type SchoolConfig } from '../../types/ppdb';
import { exportRegistrationsToExcel, exportRegistrationsToPdf } from '../../lib/exporters';

interface AdminOverviewTabProps {
  registrations: Registration[];
  config: SchoolConfig;
  onSeedDemo: () => Promise<void>;
  seeding: boolean;
  onNavigateTab: (tab: 'registrations' | 'verification' | 'selection' | 'settings' | 'backup') => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const STATUS_COLORS: Record<string, string> = {
  diterima: '#15803D',
  menunggu: '#D97706',
  perlu_perbaikan: '#EA580C',
  ditolak: '#DC2626',
};

export function AdminOverviewTab({
  registrations,
  config,
  onSeedDemo,
  seeding,
  onNavigateTab,
  onNotify,
}: AdminOverviewTabProps) {
  const counts = useMemo(() => {
    const menunggu = registrations.filter((r) => r.status === 'menunggu').length;
    const diterima = registrations.filter((r) => r.status === 'diterima').length;
    const perbaikan = registrations.filter((r) => r.status === 'perlu_perbaikan').length;
    const ditolak = registrations.filter((r) => r.status === 'ditolak').length;
    const male = registrations.filter((r) => r.gender === 'L').length;
    const female = registrations.filter((r) => r.gender === 'P').length;
    const avgScore =
      registrations.length > 0
        ? registrations.reduce((acc, r) => acc + (Number(r.reportAvgScore) || 0), 0) /
          registrations.length
        : 0;
    return { menunggu, diterima, perbaikan, ditolak, male, female, avgScore };
  }, [registrations]);

  const pathwayData = useMemo(() => {
    return config.pathways.map((pw) => {
      const pendaftar = registrations.filter((r) => r.pathwayId === pw.id).length;
      const diterima = registrations.filter(
        (r) => r.pathwayId === pw.id && r.status === 'diterima'
      ).length;
      return {
        name: pw.name.split('/')[0].trim().slice(0, 16),
        fullName: pw.name,
        Pendaftar: pendaftar,
        Diterima: diterima,
        Kuota: pw.quotaSeats,
      };
    });
  }, [config.pathways, registrations]);

  const statusChartData = useMemo(() => {
    return (['diterima', 'menunggu', 'perlu_perbaikan', 'ditolak'] as const)
      .map((key) => ({
        key,
        name: STATUS_META[key].shortLabel,
        value: registrations.filter((r) => r.status === key).length,
      }))
      .filter((item) => item.value > 0);
  }, [registrations]);

  const topOriginSchools = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of registrations) {
      const name = r.originSchool.trim() || 'Lainnya';
      map.set(name, (map.get(name) || 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [registrations]);

  const handleExcel = async () => {
    try {
      await exportRegistrationsToExcel(registrations, config, 'rekap');
      onNotify('File Excel (.xlsx) berhasil diunduh.', 'success');
    } catch {
      onNotify('Gagal mengekspor data ke Excel.', 'error');
    }
  };

  const handlePdf = () => {
    try {
      exportRegistrationsToPdf(registrations, config);
      onNotify('Laporan PDF berhasil diunduh.', 'success');
    } catch {
      onNotify('Gagal mengekspor laporan PDF.', 'error');
    }
  };

  const quotaRatio =
    config.totalQuota > 0
      ? Math.round((registrations.length / config.totalQuota) * 100)
      : 0;

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-950">
            Ringkasan Dashboard PPDB
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {config.schoolName} · Tahun Ajaran {config.academicYear} ·{' '}
            <span className={config.registrationOpen ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
              Pendaftaran {config.registrationOpen ? 'Dibuka' : 'Ditutup'}
            </span>{' '}
            ·{' '}
            <span className={config.announcementPublished ? 'text-emerald-700 font-medium' : 'text-slate-600'}>
              Pengumuman {config.announcementPublished ? 'Terbit' : 'Draft'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleExcel()}
            disabled={registrations.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Ekspor Excel
          </button>
          <button
            type="button"
            onClick={handlePdf}
            disabled={registrations.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-red-700" />
            Ekspor PDF
          </button>
        </div>
      </div>

      {/* Empty database seed CTA */}
      {registrations.length === 0 && (
        <div className="border border-slate-200 bg-slate-50 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-brand mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Database Cloud Siap — Belum Ada Pendaftar
              </p>
              <p className="text-xs text-slate-600 mt-1 max-w-xl">
                Anda dapat menambahkan calon siswa baru secara manual di menu Data Pendaftar, menunggu siswa mendaftar online, atau mengisi 8 data contoh untuk menguji fitur verifikasi, seleksi, cetak bukti, dan ekspor Excel/PDF.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void onSeedDemo()}
            className="px-4 py-2 text-xs font-semibold text-white bg-brand rounded-md cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            {seeding ? 'Mengisi Data...' : 'Isi 8 Data Contoh'}
          </button>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500 font-medium">Total Pendaftar</p>
          <p className="font-mono-num text-3xl font-semibold text-slate-950 mt-1.5">
            {registrations.length}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono-num">
            {quotaRatio}% dari kuota {config.totalQuota}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500 font-medium">Menunggu Verifikasi</p>
          <p className="font-mono-num text-3xl font-semibold text-amber-700 mt-1.5">
            {counts.menunggu}
          </p>
          <button
            type="button"
            onClick={() => onNavigateTab('verification')}
            className="text-xs text-brand hover:underline underline-offset-2 mt-1 cursor-pointer"
          >
            Buka antrean berkas →
          </button>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500 font-medium">Perlu Perbaikan</p>
          <p className="font-mono-num text-3xl font-semibold text-orange-700 mt-1.5">
            {counts.perbaikan}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Menunggu revisi pendaftar
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500 font-medium">Dinyatakan Diterima</p>
          <p className="font-mono-num text-3xl font-semibold text-emerald-700 mt-1.5">
            {counts.diterima}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono-num">
            {counts.ditolak} belum lolos
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-950">
                Pendaftar vs Kuota per Jalur Penerimaan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan jumlah pendaftar masuk, diterima, dan daya tampung kursi.
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pathwayData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip
                  contentStyle={{
                    fontSize: '12px',
                    borderColor: '#E2E8F0',
                    borderRadius: '6px',
                  }}
                />
                <Bar dataKey="Kuota" fill="#CBD5E1" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Pendaftar" fill={config.primaryColor || '#1E3A8A'} radius={[3, 3, 0, 0]} />
                <Bar dataKey="Diterima" fill="#15803D" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-950">Distribusi Status</h2>
            <p className="text-xs text-slate-500 mt-0.5">Proporsi status seluruh calon siswa.</p>
          </div>
          {statusChartData.length > 0 ? (
            <div className="h-48 w-full my-2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={44}
                    outerRadius={70}
                    paddingAngle={2}
                  >
                    {statusChartData.map((entry) => (
                      <Cell key={entry.key} fill={STATUS_COLORS[entry.key]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-48 flex items-center justify-center text-xs text-slate-400">
              Belum ada data grafik
            </div>
          )}
          <div className="grid grid-cols-2 gap-2 text-xs border-t border-slate-100 pt-3">
            <div className="flex justify-between">
              <span className="text-emerald-700 font-medium">Diterima</span>
              <span className="font-mono-num font-semibold">{counts.diterima}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-amber-700 font-medium">Menunggu</span>
              <span className="font-mono-num font-semibold">{counts.menunggu}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-orange-700 font-medium">Perbaikan</span>
              <span className="font-mono-num font-semibold">{counts.perbaikan}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-red-700 font-medium">Belum Lolos</span>
              <span className="font-mono-num font-semibold">{counts.ditolak}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Summary Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-6">
          <h2 className="text-sm font-semibold text-slate-950 mb-4">Asal Sekolah Terbanyak</h2>
          {topOriginSchools.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">Belum ada data asal sekolah.</p>
          ) : (
            <div className="space-y-3">
              {topOriginSchools.map(([school, count]) => {
                const pct =
                  registrations.length > 0 ? Math.round((count / registrations.length) * 100) : 0;
                return (
                  <div key={school}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800 truncate pr-4">{school}</span>
                      <span className="font-mono-num text-slate-600 shrink-0">
                        {count} siswa ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-brand-static rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-950 mb-4">Statistik Ringkas Pendaftar</h2>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-600">Laki-laki / Perempuan</dt>
                <dd className="font-mono-num font-medium text-slate-900">
                  {counts.male} L · {counts.female} P
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-600">Rata-rata Nilai Rapor</dt>
                <dd className="font-mono-num font-medium text-slate-900">
                  {registrations.length > 0 ? counts.avgScore.toFixed(2) : '-'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-600">Jumlah Rombongan Belajar</dt>
                <dd className="font-mono-num font-medium text-slate-900">
                  {config.classes.length} kelas
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-600">Sisa Daya Tampung</dt>
                <dd className="font-mono-num font-medium text-slate-900">
                  {Math.max(0, config.totalQuota - counts.diterima)} kursi
                </dd>
              </div>
            </dl>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigateTab('registrations')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              Kelola Pendaftar
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('selection')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-brand rounded-md cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Proses Seleksi & Rilis
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
