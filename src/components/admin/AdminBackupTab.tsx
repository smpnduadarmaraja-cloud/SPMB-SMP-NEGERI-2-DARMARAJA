import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  FileCode2,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { z } from 'zod';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  type AdminMember,
  type AuditLog,
  type BackupRecord,
  type FullBackupPayload,
  type Registration,
  type SchoolConfig,
} from '../../types/ppdb';
import {
  addAdminMember,
  createBackupRecord,
  deleteBackupRecord,
  listAdmins,
  listAuditLogs,
  listBackups,
  listPublishedAnnouncements,
  removeAdminMember,
  restoreFromBackupPayload,
} from '../../lib/firestoreService';
import { downloadJsonBackup, downloadSupabaseSqlSchema } from '../../lib/exporters';
import { extractFriendlyError } from '../../lib/firebase';
import { formatDateId } from '../../lib/utils';

const BackupFileSchema = z.object({
  version: z.string(),
  exportedAt: z.string(),
  schoolConfig: z.record(z.string(), z.unknown()),
  registrations: z.array(z.record(z.string(), z.unknown())),
  announcements: z.array(z.record(z.string(), z.unknown())).optional().default([]),
});

interface AdminBackupTabProps {
  config: SchoolConfig;
  registrations: Registration[];
  actor: User;
  seeding: boolean;
  onSeedDemo: () => Promise<void>;
  onRestored: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AdminBackupTab({
  config,
  registrations,
  actor,
  seeding,
  onSeedDemo,
  onRestored,
  onNotify,
}: AdminBackupTabProps) {
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [admins, setAdmins] = useState<AdminMember[]>([]);
  const [loading, setLoading] = useState(false);

  const [backupLabel, setBackupLabel] = useState(
    `Backup PPDB ${config.academicYear} (${new Date().toISOString().slice(0, 10)})`
  );
  const [backingUp, setBackingUp] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<FullBackupPayload | null>(null);
  const [restoring, setRestoring] = useState(false);

  const [newAdmin, setNewAdmin] = useState({ uid: '', email: '', name: '', title: 'Verifikator Berkas' });
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  const loadMeta = useCallback(async () => {
    setLoading(true);
    try {
      const [b, l, a] = await Promise.all([listBackups(), listAuditLogs(), listAdmins()]);
      setBackups(b);
      setLogs(l);
      setAdmins(a);
    } catch (err) {
      onNotify(extractFriendlyError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const handleDownloadBackup = async () => {
    setBackingUp(true);
    try {
      const announcements = await listPublishedAnnouncements().catch(() => []);
      downloadJsonBackup(config, registrations, announcements, actor.email || actor.uid);
      await createBackupRecord(
        actor,
        backupLabel.trim() || `Backup ${new Date().toISOString().slice(0, 10)}`,
        registrations.length,
        announcements.length,
        config.academicYear
      );
      await loadMeta();
      onNotify('Backup JSON penuh berhasil diunduh dan dicatat di riwayat cloud.', 'success');
    } catch (err) {
      onNotify(extractFriendlyError(err), 'error');
    } finally {
      setBackingUp(false);
    }
  };

  const handlePickRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const parsed = BackupFileSchema.safeParse(json);
      if (!parsed.success) {
        onNotify('Format file backup JSON tidak valid.', 'error');
        return;
      }
      setPendingRestore(json as FullBackupPayload);
    } catch {
      onNotify('Gagal membaca file backup JSON. Pastikan berkas tidak rusak.', 'error');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    setRestoring(true);
    try {
      const res = await restoreFromBackupPayload(actor, pendingRestore);
      setPendingRestore(null);
      await onRestored();
      await loadMeta();
      onNotify(`Berhasil memulihkan ${res.restoredCount} data pendaftar & pengaturan sekolah.`, 'success');
    } catch (err) {
      onNotify(extractFriendlyError(err), 'error');
    } finally {
      setRestoring(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[a-zA-Z0-9_-]{8,128}$/.test(newAdmin.uid.trim())) {
      onNotify('UID Google/Firebase tidak valid (hanya huruf, angka, - atau _).', 'error');
      return;
    }
    if (!newAdmin.email.includes('@') || newAdmin.name.trim().length < 2) {
      onNotify('Nama dan email panitia wajib diisi.', 'error');
      return;
    }
    setAddingAdmin(true);
    try {
      await addAdminMember(actor, newAdmin);
      setNewAdmin({ uid: '', email: '', name: '', title: 'Verifikator Berkas' });
      await loadMeta();
      onNotify('Admin panitia baru berhasil ditambahkan.', 'success');
    } catch (err) {
      onNotify(extractFriendlyError(err), 'error');
    } finally {
      setAddingAdmin(false);
    }
  };

  const handleRemoveAdmin = async (uid: string) => {
    try {
      await removeAdminMember(actor, uid);
      await loadMeta();
      onNotify('Akses admin dihapus.', 'info');
    } catch (err) {
      onNotify(extractFriendlyError(err), 'error');
    }
  };

  const handleCopyMyUid = async () => {
    try {
      await navigator.clipboard.writeText(actor.uid);
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      onNotify('Salin UID secara manual.', 'info');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-slate-950">
          Keamanan, Akses Panitia & Backup Data
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Cadangkan seluruh data pendaftaran secara berkala, kelola akun admin panitia, dan pantau log aktivitas.
        </p>
      </div>

      {/* Backup & Restore */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-brand" />
            <h2 className="text-sm font-semibold text-slate-950">Backup & Restore Penuh (JSON)</h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Mengunduh seluruh konfigurasi sekolah, data pendaftar ({registrations.length} siswa), dan daftar pengumuman ke satu berkas <span className="font-mono-num">.json</span> yang dapat dipulihkan kapan saja.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Label Backup</label>
            <input
              type="text"
              maxLength={140}
              value={backupLabel}
              onChange={(e) => setBackupLabel(e.target.value)}
              className="w-full h-9 px-3 text-xs border border-slate-300 rounded-md"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={backingUp}
              onClick={() => void handleDownloadBackup()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand rounded-md cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {backingUp ? 'Membuat Backup...' : 'Unduh Backup JSON'}
            </button>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Pulihkan dari JSON
              <input
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handlePickRestoreFile(e)}
                className="hidden"
              />
            </label>
          </div>

          {backups.length > 0 && (
            <div className="pt-4 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-700 mb-2">Riwayat Backup Terakhir</p>
              <div className="divide-y divide-slate-100 text-xs max-h-40 overflow-y-auto">
                {backups.map((b) => (
                  <div key={b.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">{b.label}</p>
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        {formatDateId(b.createdAt, true)} · {b.registrationsCount} siswa
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteBackupRecord(actor, b.id).then(loadMeta)}
                      className="p-1 text-slate-400 hover:text-red-700 cursor-pointer shrink-0"
                      aria-label="Hapus catatan backup"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Cloud Hosting & Optional External Export */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileCode2 className="w-4 h-4 text-brand" />
            <h2 className="text-sm font-semibold text-slate-950">
              Database Cloud & Opsi Migrasi Eksternal
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Data aplikasi ini tersimpan permanen di cloud menggunakan <strong>Firebase Firestore</strong> & <strong>Firebase Authentication</strong> (login Google) dengan aturan keamanan ketat per pemilik data dan panitia.
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            Jika di masa mendatang sekolah ingin memindahkan database ke <strong>Supabase (PostgreSQL)</strong> dan hosting mandiri di <strong>Netlify / Vercel</strong>, Anda dapat mengunduh skema tabel SQL siap pakai beserta cadangan JSON data di samping.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                downloadSupabaseSqlSchema(config);
                onNotify('File schema-ppdb-supabase.sql berhasil diunduh.', 'success');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Skema SQL Supabase
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={() => void onSeedDemo()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-brand border border-brand hover:bg-brand-soft rounded-md cursor-pointer disabled:opacity-50"
            >
              {seeding ? 'Mengisi...' : 'Isi Data Contoh (8 Siswa)'}
            </button>
          </div>
          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between gap-2">
            <span className="truncate">
              UID Akun Anda: <strong className="font-mono-num text-slate-700">{actor.uid}</strong>
            </span>
            <button
              type="button"
              onClick={() => void handleCopyMyUid()}
              className="inline-flex items-center gap-1 text-brand shrink-0 cursor-pointer"
            >
              {copiedUid ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copiedUid ? 'Tersalin' : 'Salin'}
            </button>
          </div>
        </div>
      </div>

      {/* Admin Committee Access Management */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-brand" />
          <h2 className="text-sm font-semibold text-slate-950">Akun Admin Panitia PPDB</h2>
        </div>

        <div className="divide-y divide-slate-100 text-xs border border-slate-200 rounded-md px-4">
          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold text-slate-950">Admin Utama (Terdaftar Permanen)</p>
              <p className="text-slate-500 font-mono-num mt-0.5">{BOOTSTRAP_ADMIN_EMAIL}</p>
            </div>
            <span className="text-emerald-700 font-medium">Akses Penuh</span>
          </div>
          {admins.map((m) => (
            <div key={m.uid} className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-slate-900">
                  {m.name} <span className="font-normal text-slate-500">· {m.title}</span>
                </p>
                <p className="text-slate-500 font-mono-num mt-0.5">
                  {m.email} · UID: {m.uid}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRemoveAdmin(m.uid)}
                className="text-red-700 hover:underline cursor-pointer shrink-0"
              >
                Cabut Akses
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddAdmin} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs pt-2">
          <input
            type="text"
            placeholder="UID Firebase Panitia"
            value={newAdmin.uid}
            onChange={(e) => setNewAdmin({ ...newAdmin, uid: e.target.value })}
            className="sm:col-span-3 h-9 px-2.5 font-mono-num border border-slate-300 rounded-md"
          />
          <input
            type="text"
            placeholder="Nama Lengkap"
            value={newAdmin.name}
            onChange={(e) => setNewAdmin({ ...newAdmin, name: e.target.value })}
            className="sm:col-span-3 h-9 px-2.5 border border-slate-300 rounded-md"
          />
          <input
            type="email"
            placeholder="Email Google"
            value={newAdmin.email}
            onChange={(e) => setNewAdmin({ ...newAdmin, email: e.target.value })}
            className="sm:col-span-3 h-9 px-2.5 border border-slate-300 rounded-md"
          />
          <button
            type="submit"
            disabled={addingAdmin}
            className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 h-9 px-3 font-semibold text-white bg-brand rounded-md cursor-pointer disabled:opacity-60"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {addingAdmin ? 'Menambahkan...' : 'Tambah Panitia'}
          </button>
        </form>
      </div>

      {/* Audit Log */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <h2 className="text-sm font-semibold text-slate-950 mb-3">
          Log Aktivitas Panitia (Tidak Dapat Diubah)
        </h2>
        {loading ? (
          <p className="text-xs text-slate-500 py-4">Memuat log aktivitas...</p>
        ) : logs.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">Belum ada catatan aktivitas panitia.</p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs max-h-72 overflow-y-auto">
            {logs.map((log) => (
              <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                <div>
                  <span className="font-mono-num font-semibold text-slate-700 mr-2">
                    {log.action}
                  </span>
                  <span className="text-slate-800">{log.summary}</span>
                </div>
                <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                  {log.actorEmail} · {formatDateId(log.createdAt, true)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Restore Confirmation Modal */}
      {pendingRestore && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-950">Pulihkan Data dari Backup?</h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Berkas backup dibuat pada{' '}
              <span className="font-mono-num">{formatDateId(pendingRestore.exportedAt, true)}</span>{' '}
              berisi <strong className="text-slate-900">{pendingRestore.registrations.length} pendaftar</strong> dan pengaturan sekolah. Data dengan nomor pendaftaran yang sama akan diperbarui.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={restoring}
                onClick={() => void handleConfirmRestore()}
                className="px-4 py-2 text-xs font-semibold text-white bg-brand rounded-md cursor-pointer disabled:opacity-60"
              >
                {restoring ? 'Memulihkan...' : 'Ya, Pulihkan Data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
