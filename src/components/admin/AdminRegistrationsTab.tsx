import { useMemo, useState } from 'react';
import {
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  STATUS_META,
  type Registration,
  type RegistrationStatus,
  type SchoolConfig,
} from '../../types/ppdb';
import {
  deleteRegistrationByAdmin,
  recalculatePublicStats,
  updateRegistrationByAdmin,
} from '../../lib/firestoreService';
import { exportRegistrationsToExcel, exportRegistrationsToPdf } from '../../lib/exporters';
import { extractFriendlyError } from '../../lib/firebase';
import { AdminRegistrationModal } from './AdminRegistrationModal';

interface AdminRegistrationsTabProps {
  mode: 'all' | 'verification';
  registrations: Registration[];
  config: SchoolConfig;
  actor: User;
  onRefresh: () => Promise<Registration[]>;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AdminRegistrationsTab({
  mode,
  registrations,
  config,
  actor,
  onRefresh,
  onNotify,
}: AdminRegistrationsTabProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(
    mode === 'verification' ? 'queue' : 'all'
  );
  const [pathwayFilter, setPathwayFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'score' | 'distance'>('newest');

  const [modalState, setModalState] = useState<{
    open: boolean;
    type: 'create' | 'edit';
    tab: 'data' | 'documents';
    reg: Registration | null;
  }>({ open: false, type: 'create', tab: 'data', reg: null });

  const [confirmDelete, setConfirmDelete] = useState<Registration | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = registrations.filter((r) => {
      if (mode === 'verification' && statusFilter === 'queue') {
        if (r.status !== 'menunggu' && r.status !== 'perlu_perbaikan') return false;
      } else if (statusFilter !== 'all' && statusFilter !== 'queue') {
        if (r.status !== statusFilter) return false;
      }
      if (pathwayFilter !== 'all' && r.pathwayId !== pathwayFilter) return false;
      if (!q) return true;
      return (
        r.regNumber.toLowerCase().includes(q) ||
        r.fullName.toLowerCase().includes(q) ||
        r.nisn.includes(q) ||
        r.nik.includes(q) ||
        r.originSchool.toLowerCase().includes(q) ||
        r.fatherName.toLowerCase().includes(q) ||
        r.motherName.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.fullName.localeCompare(b.fullName, 'id');
      if (sortBy === 'score') return (b.selectionScore || b.reportAvgScore) - (a.selectionScore || a.reportAvgScore);
      if (sortBy === 'distance') return a.distanceKm - b.distanceKm;
      return b.regNumber.localeCompare(a.regNumber);
    });
  }, [registrations, search, statusFilter, pathwayFilter, sortBy, mode]);

  const handleQuickStatus = async (reg: Registration, nextStatus: RegistrationStatus) => {
    if (reg.status === nextStatus) return;
    setBusyId(reg.regNumber);
    try {
      await updateRegistrationByAdmin(
        actor,
        reg,
        { status: nextStatus },
        config,
        `Mengubah status ${reg.fullName} (${reg.regNumber}) menjadi ${STATUS_META[nextStatus].label}.`
      );
      const fresh = await onRefresh();
      await recalculatePublicStats(fresh);
      onNotify(`Status ${reg.fullName} diubah menjadi ${STATUS_META[nextStatus].label}.`, 'success');
    } catch (err) {
      onNotify(extractFriendlyError(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!confirmDelete) return;
    setBusyId(confirmDelete.regNumber);
    try {
      await deleteRegistrationByAdmin(actor, confirmDelete.regNumber, confirmDelete.fullName);
      const fresh = await onRefresh();
      await recalculatePublicStats(fresh);
      onNotify(`Data ${confirmDelete.fullName} berhasil dihapus.`, 'info');
      setConfirmDelete(null);
    } catch (err) {
      onNotify(extractFriendlyError(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAfterSave = async () => {
    const fresh = await onRefresh();
    await recalculatePublicStats(fresh);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-950">
            {mode === 'verification' ? 'Antrean Verifikasi Berkas' : 'Data Calon Peserta Didik'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Menampilkan {filtered.length} dari {registrations.length} total pendaftar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() =>
              void exportRegistrationsToExcel(filtered, config, statusFilter)
                .then(() => onNotify('Excel berhasil diunduh.', 'success'))
                .catch(() => onNotify('Gagal mengekspor Excel.', 'error'))
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Excel ({filtered.length})
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => {
              exportRegistrationsToPdf(filtered, config);
              onNotify('PDF berhasil diunduh.', 'success');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-red-700" />
            PDF ({filtered.length})
          </button>
          <button
            type="button"
            onClick={() =>
              setModalState({ open: true, type: 'create', tab: 'data', reg: null })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-brand rounded-md cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Pendaftar
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, no. daftar, NISN, NIK, asal sekolah..."
            className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            {mode === 'verification' && <option value="queue">Perlu Diperiksa (Menunggu + Perbaikan)</option>}
            <option value="all">Semua Status</option>
            <option value="menunggu">Menunggu Verifikasi</option>
            <option value="perlu_perbaikan">Perlu Perbaikan</option>
            <option value="diterima">Diterima</option>
            <option value="ditolak">Belum Lolos</option>
          </select>

          <select
            value={pathwayFilter}
            onChange={(e) => setPathwayFilter(e.target.value)}
            className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="all">Semua Jalur</option>
            {config.pathways.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="newest">Urut: Terbaru</option>
            <option value="name">Urut: Nama A–Z</option>
            <option value="score">Urut: Skor / Rapor Tertinggi</option>
            <option value="distance">Urut: Jarak Terdekat</option>
          </select>
        </div>
      </div>

      {/* High-density Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-2.5 px-3 text-left">No. Daftar</th>
                <th className="py-2.5 px-3 text-left">Nama Calon Siswa</th>
                <th className="py-2.5 px-3 text-left">Jalur</th>
                <th className="py-2.5 px-3 text-left">Asal Sekolah</th>
                <th className="py-2.5 px-3 text-right">Rapor</th>
                <th className="py-2.5 px-3 text-right">Jarak</th>
                <th className="py-2.5 px-3 text-center">Berkas</th>
                <th className="py-2.5 px-3 text-left">Status</th>
                <th className="py-2.5 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 text-sm">
                    {registrations.length === 0
                      ? 'Belum ada data pendaftar. Klik "Tambah Pendaftar" untuk memasukkan data.'
                      : 'Tidak ada data yang cocok dengan filter pencarian.'}
                  </td>
                </tr>
              ) : (
                filtered.map((reg) => {
                  const isBusy = busyId === reg.regNumber;
                  return (
                    <tr key={reg.regNumber} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 font-mono-num font-medium text-slate-900 whitespace-nowrap">
                        {reg.regNumber}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <p className="font-semibold text-slate-950">{reg.fullName}</p>
                        <p className="text-[11px] text-slate-500 font-mono-num">
                          NISN {reg.nisn} · {reg.gender}
                          {reg.assignedClass ? ` · ${reg.assignedClass}` : ''}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {reg.pathwayName}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 max-w-[160px] truncate">
                        {reg.originSchool}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-right text-slate-800">
                        {reg.reportAvgScore.toFixed(1)}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-right text-slate-700 whitespace-nowrap">
                        {reg.distanceKm.toFixed(1)} km
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            setModalState({ open: true, type: 'edit', tab: 'documents', reg })
                          }
                          className="font-mono-num text-brand hover:underline underline-offset-2 cursor-pointer"
                          title="Periksa dokumen"
                        >
                          {reg.docValidCount || 0}/{reg.docCount || 0} valid
                        </button>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <select
                          disabled={isBusy}
                          value={reg.status}
                          onChange={(e) =>
                            void handleQuickStatus(reg, e.target.value as RegistrationStatus)
                          }
                          className={`h-7 px-2 text-[11px] font-semibold bg-white border border-slate-200 rounded cursor-pointer ${STATUS_META[reg.status].textClass}`}
                        >
                          <option value="menunggu">Menunggu</option>
                          <option value="diterima">Diterima</option>
                          <option value="perlu_perbaikan">Perlu Perbaikan</option>
                          <option value="ditolak">Belum Lolos</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setModalState({ open: true, type: 'edit', tab: 'documents', reg })
                            }
                            className="p-1.5 text-slate-500 hover:text-brand rounded cursor-pointer"
                            title="Verifikasi dokumen"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setModalState({ open: true, type: 'edit', tab: 'data', reg })
                            }
                            className="p-1.5 text-slate-500 hover:text-slate-950 rounded cursor-pointer"
                            title="Edit & detail"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(reg)}
                            className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                            title="Hapus data"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit / Verify Modal */}
      {modalState.open && (
        <AdminRegistrationModal
          mode={modalState.type}
          initialTab={modalState.tab}
          registration={modalState.reg}
          config={config}
          actor={actor}
          onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
          onSaved={handleAfterSave}
          onNotify={onNotify}
        />
      )}

      {/* Safe In-App Delete Confirmation Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-950">Hapus Data Pendaftar?</h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Data atas nama <strong className="text-slate-900">{confirmDelete.fullName}</strong> (
              <span className="font-mono-num">{confirmDelete.regNumber}</span>) beserta seluruh dokumen unggahannya akan dihapus permanen dari database.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyId === confirmDelete.regNumber}
                onClick={() => void handleDeleteConfirmed()}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer disabled:opacity-60"
              >
                {busyId === confirmDelete.regNumber ? 'Menghapus...' : 'Ya, Hapus Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
