import { useMemo, useState } from 'react';
import { Calculator, Eye, EyeOff, FileSpreadsheet, FileText } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  STATUS_META,
  type Registration,
  type SchoolConfig,
  type ScoringWeights,
} from '../../types/ppdb';
import { DEFAULT_SCORING_WEIGHTS } from '../../lib/defaults';
import {
  batchApplySelection,
  recalculatePublicStats,
  syncAllAnnouncements,
  updateRegistrationByAdmin,
} from '../../lib/firestoreService';
import { exportRegistrationsToExcel, exportRegistrationsToPdf } from '../../lib/exporters';
import { extractFriendlyError } from '../../lib/firebase';

interface AdminSelectionTabProps {
  registrations: Registration[];
  config: SchoolConfig;
  actor: User;
  onRefresh: () => Promise<Registration[]>;
  onConfigUpdated: (next: SchoolConfig) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AdminSelectionTab({
  registrations,
  config,
  actor,
  onRefresh,
  onConfigUpdated,
  onNotify,
}: AdminSelectionTabProps) {
  const [weights, setWeights] = useState<ScoringWeights>(DEFAULT_SCORING_WEIGHTS);
  const [autoAccept, setAutoAccept] = useState(true);
  const [autoAssignClasses, setAutoAssignClasses] = useState(true);
  const [running, setRunning] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [pathwayTab, setPathwayTab] = useState<string>('all');
  const [updatingReg, setUpdatingReg] = useState<string | null>(null);

  const rankedList = useMemo(() => {
    const filtered =
      pathwayTab === 'all'
        ? registrations
        : registrations.filter((r) => r.pathwayId === pathwayTab);
    return [...filtered].sort((a, b) => {
      if (a.selectionRank > 0 && b.selectionRank > 0 && pathwayTab !== 'all') {
        return a.selectionRank - b.selectionRank;
      }
      return (b.selectionScore || 0) - (a.selectionScore || 0);
    });
  }, [registrations, pathwayTab]);

  const classDistribution = useMemo(() => {
    return config.classes.map((c) => {
      const used = registrations.filter(
        (r) => r.status === 'diterima' && r.assignedClass === c.name
      ).length;
      return { ...c, used };
    });
  }, [config.classes, registrations]);

  const handleRunSelection = async () => {
    if (registrations.length === 0) return;
    setRunning(true);
    try {
      await batchApplySelection(actor, registrations, config, weights, autoAssignClasses, autoAccept);
      await onRefresh();
      onNotify('Pemeringkatan dan pengolahan hasil seleksi berhasil disimpan.', 'success');
    } catch (err) {
      onNotify(extractFriendlyError(err), 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleTogglePublish = async () => {
    const nextPublished = !config.announcementPublished;
    setPublishing(true);
    try {
      await syncAllAnnouncements(actor, registrations, nextPublished, config);
      onConfigUpdated({ ...config, announcementPublished: nextPublished });
      onNotify(
        nextPublished
          ? 'Pengumuman hasil seleksi sekarang TERBIT dan dapat dicek secara online.'
          : 'Pengumuman publik ditarik kembali ke mode draft.',
        'success'
      );
    } catch (err) {
      onNotify(extractFriendlyError(err), 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handleClassChange = async (reg: Registration, assignedClass: string) => {
    setUpdatingReg(reg.regNumber);
    try {
      await updateRegistrationByAdmin(
        actor,
        reg,
        { assignedClass },
        config,
        `Menempatkan ${reg.fullName} (${reg.regNumber}) ke kelas ${assignedClass || '-'}.`
      );
      const fresh = await onRefresh();
      await recalculatePublicStats(fresh);
      onNotify(`Kelas ${reg.fullName} diubah ke ${assignedClass || 'belum ditetapkan'}.`, 'success');
    } catch (err) {
      onNotify(extractFriendlyError(err), 'error');
    } finally {
      setUpdatingReg(null);
    }
  };

  const acceptedOnly = registrations.filter((r) => r.status === 'diterima');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-950">
            Seleksi, Penempatan Kelas & Pengumuman
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Hitung skor seleksi otomatis per jalur, tetapkan kelas/rombel, lalu publikasikan pengumuman resmi.
          </p>
        </div>

        <button
          type="button"
          disabled={publishing}
          onClick={() => void handleTogglePublish()}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 ${
            config.announcementPublished
              ? 'bg-slate-900 text-white hover:bg-slate-800'
              : 'bg-emerald-700 text-white hover:bg-emerald-800'
          }`}
        >
          {config.announcementPublished ? (
            <>
              <EyeOff className="w-3.5 h-3.5" />
              {publishing ? 'Memproses...' : 'Tarik Pengumuman (Draft)'}
            </>
          ) : (
            <>
              <Eye className="w-3.5 h-3.5" />
              {publishing ? 'Mempublikasikan...' : 'Publikasikan Pengumuman'}
            </>
          )}
        </button>
      </div>

      {/* Scoring Engine Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-3 border-b border-slate-100">
          <h2 className="text-sm font-semibold text-slate-950">
            Pengolahan Skor & Kuota Otomatis
          </h2>
          <span className="text-xs text-slate-500">
            Zonasi (70% jarak + 30% rapor) · Prestasi (65% rapor + 35% prestasi) · Afirmasi (50% jarak + 50% rapor)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block font-medium text-slate-600 mb-1">
              Batas Jarak Maks. (km)
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={weights.maxDistanceKm}
              onChange={(e) =>
                setWeights({ ...weights, maxDistanceKm: Number(e.target.value) || 15 })
              }
              className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">
              Bobot Rapor (Mutasi/Lain)
            </label>
            <input
              type="number"
              step="0.05"
              min={0}
              max={1}
              value={weights.reportWeight}
              onChange={(e) =>
                setWeights({ ...weights, reportWeight: Number(e.target.value) || 0 })
              }
              className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">
              Bobot Jarak (Mutasi/Lain)
            </label>
            <input
              type="number"
              step="0.05"
              min={0}
              max={1}
              value={weights.distanceWeight}
              onChange={(e) =>
                setWeights({ ...weights, distanceWeight: Number(e.target.value) || 0 })
              }
              className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">
              Bobot Prestasi (Mutasi/Lain)
            </label>
            <input
              type="number"
              step="0.05"
              min={0}
              max={1}
              value={weights.achievementWeight}
              onChange={(e) =>
                setWeights({ ...weights, achievementWeight: Number(e.target.value) || 0 })
              }
              className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
          <div className="flex flex-wrap gap-5 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoAccept}
                onChange={(e) => setAutoAccept(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300"
              />
              Tetapkan Diterima / Belum Lolos sesuai kuota jalur (kecuali Perlu Perbaikan)
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoAssignClasses}
                onChange={(e) => setAutoAssignClasses(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300"
              />
              Bagi kelas/rombel otomatis secara merata
            </label>
          </div>

          <button
            type="button"
            disabled={running || registrations.length === 0}
            onClick={() => void handleRunSelection()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand rounded-md cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <Calculator className="w-3.5 h-3.5" />
            {running ? 'Menghitung...' : 'Jalankan Pemeringkatan'}
          </button>
        </div>
      </div>

      {/* Quota & Class Summary Grids */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wide mb-3">
            Kuota per Jalur
          </h3>
          <div className="divide-y divide-slate-100 text-xs">
            {config.pathways.map((pw) => {
              const total = registrations.filter((r) => r.pathwayId === pw.id).length;
              const acc = registrations.filter(
                (r) => r.pathwayId === pw.id && r.status === 'diterima'
              ).length;
              return (
                <div key={pw.id} className="py-2.5 flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-800">{pw.name}</span>
                  <span className="font-mono-num text-slate-600">
                    {total} daftar · <strong className="text-emerald-700">{acc}</strong> / {pw.quotaSeats} kuota
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wide">
              Keterisian Kelas / Rombel
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={acceptedOnly.length === 0}
                onClick={() =>
                  void exportRegistrationsToExcel(acceptedOnly, config, 'diterima').then(() =>
                    onNotify('Daftar diterima (Excel) diunduh.', 'success')
                  )
                }
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3 h-3 text-emerald-700" />
                Excel Diterima
              </button>
              <button
                type="button"
                disabled={acceptedOnly.length === 0}
                onClick={() => {
                  exportRegistrationsToPdf(acceptedOnly, config, 'Daftar Peserta Didik Diterima');
                  onNotify('SK/Daftar diterima (PDF) diunduh.', 'success');
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                <FileText className="w-3 h-3 text-red-700" />
                PDF Diterima
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            {classDistribution.map((c) => (
              <div key={c.id} className="border border-slate-200 rounded-md px-3 py-2 bg-slate-50">
                <p className="font-semibold text-slate-900">{c.name}</p>
                <p className="font-mono-num text-slate-600 mt-0.5">
                  {c.used} / {c.capacity} siswa
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Ranking Table */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setPathwayTab('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              pathwayTab === 'all' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
            }`}
          >
            Semua Jalur
          </button>
          {config.pathways.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPathwayTab(p.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                pathwayTab === p.id ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
              }`}
            >
              {p.name.split('/')[0].trim()}
            </button>
          ))}
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-3 text-center w-14">Rank</th>
                  <th className="py-2.5 px-3 text-left">No. Daftar</th>
                  <th className="py-2.5 px-3 text-left">Nama</th>
                  <th className="py-2.5 px-3 text-left">Jalur</th>
                  <th className="py-2.5 px-3 text-right">Rapor</th>
                  <th className="py-2.5 px-3 text-right">Jarak</th>
                  <th className="py-2.5 px-3 text-right">Prestasi</th>
                  <th className="py-2.5 px-3 text-right">Skor Akhir</th>
                  <th className="py-2.5 px-3 text-left">Kelas</th>
                  <th className="py-2.5 px-3 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rankedList.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-500">
                      Belum ada pendaftar pada jalur ini.
                    </td>
                  </tr>
                ) : (
                  rankedList.map((r, i) => (
                    <tr key={r.regNumber} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 text-center font-mono-num font-semibold text-slate-800">
                        #{r.selectionRank || i + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-slate-600 whitespace-nowrap">
                        {r.regNumber}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-950 whitespace-nowrap">
                        {r.fullName}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {r.pathwayName}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-right">{r.reportAvgScore.toFixed(1)}</td>
                      <td className="py-2.5 px-3 font-mono-num text-right">{r.distanceKm.toFixed(1)} km</td>
                      <td className="py-2.5 px-3 font-mono-num text-right">{r.achievementScore}</td>
                      <td className="py-2.5 px-3 font-mono-num text-right font-semibold text-brand">
                        {r.selectionScore > 0 ? r.selectionScore.toFixed(2) : '-'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <select
                          disabled={updatingReg === r.regNumber}
                          value={r.assignedClass}
                          onChange={(e) => void handleClassChange(r, e.target.value)}
                          className="h-7 px-2 text-[11px] bg-white border border-slate-200 rounded"
                        >
                          <option value="">-</option>
                          {config.classes.map((c) => (
                            <option key={c.id} value={c.name}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className={`py-2.5 px-3 font-semibold whitespace-nowrap ${STATUS_META[r.status].textClass}`}>
                        {STATUS_META[r.status].shortLabel}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
