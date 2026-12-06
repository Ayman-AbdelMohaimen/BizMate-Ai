import { initializeApp, getApps, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';

function loadClientFirebaseConfig(): FirebaseOptions | null {
  const raw = import.meta.env.VITE_FIREBASE_CONFIG_JSON;
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as FirebaseOptions;
    return parsed.apiKey && parsed.projectId ? parsed : null;
  } catch {
    return null;
  }
}

const config = loadClientFirebaseConfig();
export const isFirebaseConfigured = Boolean(config);

const app = config
  ? getApps().length
    ? getApps()[0]
    : initializeApp(config)
  : null;

export const auth: Auth | null = app ? getAuth(app) : null;
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
