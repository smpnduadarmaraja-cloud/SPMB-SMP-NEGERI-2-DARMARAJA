import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  Copy,
  FileCheck2,
  Lock,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BOOTSTRAP_ADMIN_EMAIL, type Registration } from '../types/ppdb';
import { listAllRegistrations, seedDemoApplicants } from '../lib/firestoreService';
import { extractFriendlyError } from '../lib/firebase';
import { AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import { AdminRegistrationsTab } from '../components/admin/AdminRegistrationsTab';
import { AdminSelectionTab } from '../components/admin/AdminSelectionTab';
import { AdminSettingsTab } from '../components/admin/AdminSettingsTab';
import { AdminBackupTab } from '../components/admin/AdminBackupTab';

type AdminTab =
  | 'overview'
  | 'registrations'
  | 'verification'
  | 'selection'
  | 'settings'
  | 'backup';

const SIDEBAR_ITEMS: Array<{ id: AdminTab; label: string; icon: typeof BarChart3 }> = [
  { id: 'overview', label: 'Ringkasan', icon: BarChart3 },
  { id: 'registrations', label: 'Data Pendaftar', icon: Users },
  { id: 'verification', label: 'Verifikasi Berkas', icon: FileCheck2 },
  { id: 'selection', label: 'Seleksi & Kelas', icon: Award },
  { id: 'settings', label: 'Pengaturan Sekolah', icon: Settings },
  { id: 'backup', label: 'Keamanan & Backup', icon: ShieldCheck },
];

export function AdminPage() {
  const {
    user,
    authReady,
    isAdmin,
    loginWithGoogle,
    authLoading,
    config,
    setConfigLocal,
    refreshConfig,
    refreshStats,
    notify,
  } = useApp();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const loadRegistrations = useCallback(async (): Promise<Registration[]> => {
    if (!user || !isAdmin) return [];
    setLoading(true);
    try {
      const list = await listAllRegistrations();
      setRegistrations(list);
      return list;
    } catch (err) {
      notify(extractFriendlyError(err), 'error');
      return [];
    } finally {
      setLoading(false);
    }
  }, [user, isAdmin, notify]);

  useEffect(() => {
    if (authReady && user && isAdmin) {
      void loadRegistrations();
    }
  }, [authReady, user, isAdmin, loadRegistrations]);

  const handleSeedDemo = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      const count = await seedDemoApplicants(user, config);
      await loadRegistrations();
      await refreshStats();
      notify(
        count > 0
          ? `${count} data contoh calon siswa berhasil disimpan ke database cloud.`
          : 'Semua data contoh sudah ada sebelumnya.',
        'success'
      );
    } catch (err) {
      notify(extractFriendlyError(err), 'error');
    } finally {
      setSeeding(false);
    }
  };

  if (!authReady) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-16 text-sm text-slate-500">
        Memeriksa sesi panitia...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-lg mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-lg p-8 sm:p-10">
          <div className="w-10 h-10 rounded-md bg-brand-soft text-brand flex items-center justify-center mb-4">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-slate-950">
            Login Admin Panitia PPDB
          </h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Halaman ini khusus panitia PPDB yang berwenang. Masuk menggunakan akun Google panitia (<span className="font-mono-num text-xs">{BOOTSTRAP_ADMIN_EMAIL}</span> atau akun panitia terdaftar).
          </p>
          <button
            type="button"
            disabled={authLoading}
            onClick={() => void loginWithGoogle()}
            className="mt-6 w-full py-3 px-4 text-sm font-semibold text-white bg-brand rounded-md cursor-pointer disabled:opacity-60"
          >
            {authLoading ? 'Menghubungkan...' : 'Masuk dengan Akun Google Panitia'}
          </button>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="max-w-lg mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-lg p-8">
          <Lock className="w-7 h-7 text-slate-400 mb-3" />
          <h1 className="font-display text-2xl font-semibold text-slate-950">
            Akses Khusus Panitia PPDB
          </h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Akun <strong className="text-slate-900">{user.email}</strong> terdaftar sebagai akun pendaftar, bukan admin panitia. Jika Anda anggota panitia, minta admin utama (<span className="font-mono-num text-xs">{BOOTSTRAP_ADMIN_EMAIL}</span>) menambahkan UID Anda di menu <em>Keamanan & Backup</em>.
          </p>
          <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between gap-2 text-xs">
            <span className="font-mono-num text-slate-700 truncate">{user.uid}</span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(user.uid);
                notify('UID akun disalin.', 'info');
              }}
              className="inline-flex items-center gap-1 text-brand font-medium shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Salin UID
            </button>
          </div>
        </div>
      </main>
    );
  }

  const queueCount = registrations.filter(
    (r) => r.status === 'menunggu' || r.status === 'perlu_perbaikan'
  ).length;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 flex flex-col lg:flex-row gap-6">
        {/* Sidebar Navigation (SaaS Dashboard pattern) */}
        <aside className="no-print lg:w-60 shrink-0">
          <div className="bg-white border border-slate-200 rounded-lg p-2.5 lg:sticky lg:top-22">
            <div className="px-3 py-2 border-b border-slate-100 mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">Panel Panitia</span>
              <button
                type="button"
                onClick={() => {
                  void loadRegistrations();
                  void refreshStats();
                }}
                className="p-1 text-slate-400 hover:text-slate-800 rounded cursor-pointer"
                title="Muat ulang data"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <nav className="flex lg:flex-col gap-1 overflow-x-auto" aria-label="Menu panitia">
              {SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex items-center justify-between gap-2.5 px-3 py-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-brand-soft text-brand font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      {item.label}
                    </span>
                    {item.id === 'verification' && queueCount > 0 && (
                      <span className="font-mono-num text-[11px] text-amber-700 font-semibold">
                        {queueCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0">
          {loading && registrations.length === 0 ? (
            <div className="space-y-4">
              <div className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
              <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <AdminOverviewTab
                  registrations={registrations}
                  config={config}
                  onSeedDemo={handleSeedDemo}
                  seeding={seeding}
                  onNavigateTab={(t) => setActiveTab(t)}
                  onNotify={notify}
                />
              )}
              {activeTab === 'registrations' && (
                <AdminRegistrationsTab
                  mode="all"
                  registrations={registrations}
                  config={config}
                  actor={user}
                  onRefresh={loadRegistrations}
                  onNotify={notify}
                />
              )}
              {activeTab === 'verification' && (
                <AdminRegistrationsTab
                  mode="verification"
                  registrations={registrations}
                  config={config}
                  actor={user}
                  onRefresh={loadRegistrations}
                  onNotify={notify}
                />
              )}
              {activeTab === 'selection' && (
                <AdminSelectionTab
                  registrations={registrations}
                  config={config}
                  actor={user}
                  onRefresh={loadRegistrations}
                  onConfigUpdated={(next) => {
                    setConfigLocal(next);
                    void refreshStats();
                  }}
                  onNotify={notify}
                />
              )}
              {activeTab === 'settings' && (
                <AdminSettingsTab
                  config={config}
                  actor={user}
                  onSaved={(next) => setConfigLocal(next)}
                  onNotify={notify}
                />
              )}
              {activeTab === 'backup' && (
                <AdminBackupTab
                  config={config}
                  registrations={registrations}
                  actor={user}
                  seeding={seeding}
                  onSeedDemo={handleSeedDemo}
                  onRestored={async () => {
                    await refreshConfig();
                    await loadRegistrations();
                    await refreshStats();
                  }}
                  onNotify={notify}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
