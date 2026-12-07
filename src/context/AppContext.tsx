import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import type { PublicStats, SchoolConfig } from '../types/ppdb';
import { DEFAULT_PUBLIC_STATS, DEFAULT_SCHOOL_CONFIG } from '../lib/defaults';
import { auth, extractFriendlyError, googleAuthProvider } from '../lib/firebase';
import {
  checkIsAdmin,
  fetchPublicStats,
  fetchSchoolConfig,
  syncUserProfile,
} from '../lib/firestoreService';
import { applyBrandTheme } from '../lib/utils';

export type ActivePage = 'home' | 'register' | 'status' | 'announcement' | 'admin';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AppContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  config: SchoolConfig;
  configLoaded: boolean;
  configExistsInDb: boolean;
  stats: PublicStats;
  activePage: ActivePage;
  setActivePage: (page: ActivePage) => void;
  refreshConfig: () => Promise<void>;
  refreshStats: () => Promise<void>;
  setConfigLocal: (next: SchoolConfig) => void;
  setStatsLocal: (next: PublicStats) => void;
  loginWithGoogle: () => Promise<User | null>;
  logout: () => Promise<void>;
  authLoading: boolean;
  toasts: ToastMessage[];
  notify: (message: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  const [config, setConfig] = useState<SchoolConfig>(DEFAULT_SCHOOL_CONFIG);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [configExistsInDb, setConfigExistsInDb] = useState(false);
  const [stats, setStats] = useState<PublicStats>(DEFAULT_PUBLIC_STATS);
  const [activePage, setActivePage] = useState<ActivePage>('home');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, type: ToastMessage['type'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4800);
    },
    []
  );

  const refreshConfig = useCallback(async () => {
    try {
      const res = await fetchSchoolConfig();
      setConfig(res.config);
      setConfigExistsInDb(res.existsInDb);
      applyBrandTheme(res.config.primaryColor, res.config.accentColor);
      document.title = `PPDB Online — ${res.config.schoolName}`;
    } catch (err) {
      console.error('Failed to load school config:', err);
      applyBrandTheme(DEFAULT_SCHOOL_CONFIG.primaryColor, DEFAULT_SCHOOL_CONFIG.accentColor);
    } finally {
      setConfigLoaded(true);
    }
  }, []);

  const refreshStats = useCallback(async () => {
    try {
      const s = await fetchPublicStats();
      setStats(s);
    } catch (err) {
      console.error('Failed to load public stats:', err);
    }
  }, []);

  useEffect(() => {
    void refreshConfig();
    void refreshStats();
  }, [refreshConfig, refreshStats]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        void syncUserProfile(nextUser);
        const adminFlag = await checkIsAdmin(nextUser);
        setIsAdmin(adminFlag);
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const setConfigLocal = useCallback((next: SchoolConfig) => {
    setConfig(next);
    setConfigExistsInDb(true);
    applyBrandTheme(next.primaryColor, next.accentColor);
    document.title = `PPDB Online — ${next.schoolName}`;
  }, []);

  const loginWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthLoading(true);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const signedUser = result.user;
      if (!signedUser.emailVerified) {
        notify('Email Google Anda belum terverifikasi.', 'error');
        return null;
      }
      const adminFlag = await checkIsAdmin(signedUser);
      setIsAdmin(adminFlag);
      notify(
        adminFlag
          ? `Berhasil masuk sebagai Admin Panitia (${signedUser.email}).`
          : `Selamat datang, ${signedUser.displayName || signedUser.email}.`,
        'success'
      );
      return signedUser;
    } catch (err) {
      notify(extractFriendlyError(err), 'error');
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, [notify]);

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
      setIsAdmin(false);
      if (activePage === 'admin') {
        setActivePage('home');
      }
      notify('Anda telah keluar dari akun.', 'info');
    } catch (err) {
      notify(extractFriendlyError(err), 'error');
    }
  }, [activePage, notify]);

  return (
    <AppContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        config,
        configLoaded,
        configExistsInDb,
        stats,
        activePage,
        setActivePage,
        refreshConfig,
        refreshStats,
        setConfigLocal,
        setStatsLocal: setStats,
        loginWithGoogle,
        logout,
        authLoading,
        toasts,
        notify,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
