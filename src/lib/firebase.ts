import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: rawMessage,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function extractFriendlyError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  let inner = msg;
  try {
    const parsed = JSON.parse(msg);
    if (parsed && typeof parsed.error === 'string') {
      inner = parsed.error;
    }
  } catch {
    // Plain message
  }

  if (inner.includes('Quota exceeded')) {
    return 'Kuota harian database Firestore tercapai. Kuota akan direset otomatis besok (tengah malam Pacific Time).';
  }
  if (inner.includes('the client is offline') || inner.includes('offline')) {
    return 'Koneksi ke server database terputus. Periksa jaringan internet Anda lalu coba lagi.';
  }
  if (inner.includes('Missing or insufficient permissions') || inner.includes('permission-denied')) {
    return 'Akses ditolak oleh aturan keamanan database. Pastikan Anda sudah masuk dengan akun Google yang terverifikasi dan memiliki hak akses.';
  }
  if (inner.includes('popup-closed-by-user')) {
    return 'Jendela login Google ditutup sebelum proses selesai.';
  }
  if (inner.includes('popup-blocked')) {
    return 'Popup login diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.';
  }
  return inner || 'Terjadi kesalahan saat memproses data. Silakan coba lagi.';
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration — Firestore client appears offline.');
    }
  }
}

void testConnection();
