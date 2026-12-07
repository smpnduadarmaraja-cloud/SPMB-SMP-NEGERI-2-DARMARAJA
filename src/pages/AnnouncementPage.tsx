import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Clock, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { STATUS_META, type AnnouncementRecord } from '../types/ppdb';
import {
  listPublishedAnnouncements,
  lookupAnnouncementByRegNumber,
} from '../lib/firestoreService';
import { extractFriendlyError } from '../lib/firebase';
import { formatDateId } from '../lib/utils';

export function AnnouncementPage() {
  const { config, setActivePage, notify } = useApp();

  const [lookupInput, setLookupInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<AnnouncementRecord | null>(null);
  const [lookupSearched, setLookupSearched] = useState(false);

  const [records, setRecords] = useState<AnnouncementRecord[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [tableSearch, setTableSearch] = useState('');
  const [pathwayFilter, setPathwayFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'diterima'>('diterima');

  const loadPublished = useCallback(async () => {
    if (!config.announcementPublished) return;
    setLoadingList(true);
    try {
      const list = await listPublishedAnnouncements();
      setRecords(list);
    } catch (err) {
      notify(extractFriendlyError(err), 'error');
    } finally {
      setLoadingList(false);
    }
  }, [config.announcementPublished, notify]);

  useEffect(() => {
    void loadPublished();
  }, [loadPublished]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupInput.trim().toUpperCase();
    if (!cleaned) return;
    setLookupLoading(true);
    setLookupSearched(true);
    try {
      const found = await lookupAnnouncementByRegNumber(cleaned);
      setLookupResult(found);
    } finally {
      setLookupLoading(false);
    }
  };

  const filteredRecords = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter === 'diterima' && r.status !== 'diterima') return false;
      if (pathwayFilter !== 'all' && r.pathwayId !== pathwayFilter) return false;
      if (!q) return true;
      return (
        r.regNumber.toLowerCase().includes(q) ||
        r.fullName.toLowerCase().includes(q) ||
        r.originSchool.toLowerCase().includes(q) ||
        r.assignedClass.toLowerCase().includes(q)
      );
    });
  }, [records, statusFilter, pathwayFilter, tableSearch]);

  const announcementSchedule = config.schedules.find((s) =>
    s.title.toLowerCase().includes('pengumuman')
  );

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <div className="pb-8 border-b border-slate-200">
        <p className="text-xs font-medium text-brand">
          Hasil Seleksi Resmi · Tahun Ajaran {config.academicYear}
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-slate-950 mt-1.5">
          Pengumuman Penerimaan {config.schoolName}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 mt-2 max-w-2xl leading-relaxed">
          {config.announcementMessage}
        </p>
      </div>

      {/* Direct Registration Number Check */}
      <section className="mt-8 bg-slate-50 border border-slate-200 rounded-lg p-6 sm:p-8">
        <h2 className="text-base font-semibold text-slate-950">
          Cek Hasil Berdasarkan Nomor Pendaftaran
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Masukkan nomor pendaftaran resmi Anda (contoh: <span className="font-mono-num">{config.regPrefix}-0001</span>). Demi privasi, data pribadi sensitif seperti NIK, alamat, dan nomor telepon tidak ditampilkan di halaman publik.
        </p>

        <form onSubmit={handleLookup} className="mt-4 flex flex-col sm:flex-row gap-2.5 max-w-xl">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value.toUpperCase())}
              placeholder={`${config.regPrefix}-0001`}
              className="w-full h-11 pl-10 pr-4 text-sm font-mono-num bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={lookupLoading}
            className="h-11 px-6 text-sm font-semibold text-white bg-brand rounded-md cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {lookupLoading ? 'Mencari...' : 'Periksa Hasil'}
          </button>
        </form>

        {lookupSearched && !lookupLoading && (
          <div className="mt-5">
            {lookupResult ? (
              <div className="bg-white border border-slate-200 rounded-lg p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <p className="font-mono-num text-xs text-slate-500">
                      {lookupResult.regNumber} · NISN {lookupResult.maskedNisn}
                    </p>
                    <h3 className="font-display text-xl font-semibold text-slate-950 mt-0.5">
                      {lookupResult.fullName}
                    </h3>
                  </div>
                  <div className={`text-sm font-semibold flex items-center gap-1.5 ${STATUS_META[lookupResult.status].textClass}`}>
                    {lookupResult.status === 'diterima' && <CheckCircle2 className="w-4 h-4" />}
                    {STATUS_META[lookupResult.status].label}
                  </div>
                </div>
                <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm mt-4">
                  <div>
                    <dt className="text-xs text-slate-500">Asal Sekolah</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">{lookupResult.originSchool}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Jalur</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">{lookupResult.pathwayName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Skor / Peringkat</dt>
                    <dd className="font-mono-num font-medium text-slate-900 mt-0.5">
                      {lookupResult.selectionScore > 0 ? lookupResult.selectionScore.toFixed(2) : '-'}
                      {lookupResult.selectionRank > 0 ? ` (#${lookupResult.selectionRank})` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Penempatan Kelas</dt>
                    <dd className="font-semibold text-slate-900 mt-0.5">
                      {lookupResult.assignedClass || '-'}
                    </dd>
                  </div>
                </dl>
                {lookupResult.note && (
                  <p className="text-xs text-slate-600 mt-4 pt-3 border-t border-slate-100">
                    {lookupResult.note}
                  </p>
                )}
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-md p-4 text-sm text-slate-600">
                Nomor pendaftaran <span className="font-mono-num font-semibold text-slate-900">{lookupInput}</span> belum ditemukan dalam daftar pengumuman yang dipublikasikan. Jika Anda sudah mendaftar, silakan masuk melalui menu{' '}
                <button
                  type="button"
                  onClick={() => setActivePage('status')}
                  className="text-brand font-medium underline underline-offset-4 cursor-pointer"
                >
                  Status
                </button>{' '}
                untuk melihat progres verifikasi pribadi Anda.
              </div>
            )}
          </div>
        )}
      </section>

      {/* Published List or Pending Notice */}
      {!config.announcementPublished ? (
        <section className="mt-10 border border-slate-200 rounded-lg p-10 text-center bg-white">
          <Clock className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h2 className="font-display text-xl font-semibold text-slate-950">
            Pengumuman Publik Belum Dipublikasikan
          </h2>
          <p className="text-sm text-slate-600 mt-2 max-w-lg mx-auto leading-relaxed">
            Panitia PPDB sedang melaksanakan tahapan pendaftaran, verifikasi berkas, atau rapat pleno seleksi.
          </p>
          {announcementSchedule && (
            <p className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-slate-700 font-mono-num">
              <Calendar className="w-3.5 h-3.5 text-brand" />
              Jadwal rilis: {formatDateId(announcementSchedule.startDate)}
            </p>
          )}
          <div className="mt-6">
            <button
              type="button"
              onClick={() => setActivePage('status')}
              className="px-4 py-2 text-sm font-medium text-brand border border-brand rounded-md hover:bg-brand-soft cursor-pointer"
            >
              Pantau Status Pendaftaran Pribadi
            </button>
          </div>
        </section>
      ) : (
        <section className="mt-10">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setStatusFilter('diterima')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                    statusFilter === 'diterima'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Diterima ({records.filter((r) => r.status === 'diterima').length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                    statusFilter === 'all'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua ({records.length})
                </button>
              </div>

              <select
                value={pathwayFilter}
                onChange={(e) => setPathwayFilter(e.target.value)}
                className="h-9 px-3 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="all">Semua Jalur</option>
                {config.pathways.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Cari nama, nomor, asal sekolah..."
                className="w-full h-9 pl-8 pr-3 text-xs border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 text-left w-12">No</th>
                    <th className="py-3 px-4 text-left">No. Pendaftaran</th>
                    <th className="py-3 px-4 text-left">Nama Lengkap</th>
                    <th className="py-3 px-4 text-left">NISN</th>
                    <th className="py-3 px-4 text-left">Asal Sekolah</th>
                    <th className="py-3 px-4 text-left">Jalur</th>
                    <th className="py-3 px-4 text-right">Skor</th>
                    <th className="py-3 px-4 text-center">Kelas</th>
                    <th className="py-3 px-4 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingList ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-500 text-sm">
                        Memuat daftar pengumuman...
                      </td>
                    </tr>
                  ) : filteredRecords.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-500 text-sm">
                        Tidak ada data yang cocok dengan filter pencarian.
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map((rec, i) => (
                      <tr key={rec.regNumber} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono-num text-xs text-slate-500">{i + 1}</td>
                        <td className="py-3 px-4 font-mono-num text-xs font-medium text-slate-900 whitespace-nowrap">
                          {rec.regNumber}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-950 whitespace-nowrap">
                          {rec.fullName}
                        </td>
                        <td className="py-3 px-4 font-mono-num text-xs text-slate-600 whitespace-nowrap">
                          {rec.maskedNisn}
                        </td>
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          {rec.originSchool}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {rec.pathwayName}
                        </td>
                        <td className="py-3 px-4 font-mono-num text-xs text-right text-slate-800">
                          {rec.selectionScore > 0 ? rec.selectionScore.toFixed(2) : '-'}
                        </td>
                        <td className="py-3 px-4 text-center font-medium text-xs text-slate-900">
                          {rec.assignedClass || '-'}
                        </td>
                        <td className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${STATUS_META[rec.status].textClass}`}>
                          {STATUS_META[rec.status].shortLabel}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
