import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

function resolveProjectId(): string | null {
  const inline = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_PROJECT_ID;
  if (!inline) return null;
  if (inline.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(inline) as { project_id?: string; projectId?: string };
      return parsed.project_id || parsed.projectId || null;
    } catch {
      return null;
    }
  }
  return inline.trim();
}

const projectId = resolveProjectId();
export const isFirebaseAdminEnabled = Boolean(projectId);

let adminAuthInstance: Auth | null = null;
if (projectId) {
  if (!getApps().length) {
    initializeApp({ projectId });
  }
  adminAuthInstance = getAuth();
}

export const adminAuth = adminAuthInstance;
