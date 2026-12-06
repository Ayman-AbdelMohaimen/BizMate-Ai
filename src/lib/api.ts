import { auth } from './firebase';

const TOKEN_STORAGE_KEY = 'bizmate_session_token';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function setNativeSessionToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getNativeSessionToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

async function resolveBearerToken(): Promise<string> {
  const nativeToken = getNativeSessionToken();
  if (nativeToken) return nativeToken;

  const currentUser = auth?.currentUser;
  if (currentUser) {
    return currentUser.getIdToken();
  }

  throw new ApiError('Please sign in to continue.', 401);
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    tenantId?: number | null;
    skipAuth?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (!options.skipAuth) {
    const token = await resolveBearerToken();
    headers.Authorization = `Bearer ${token}`;
  }
  if (options.tenantId) {
    headers['X-Tenant-Id'] = String(options.tenantId);
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && !options.skipAuth) {
      setNativeSessionToken(null);
    }
    throw new ApiError(
      typeof data?.error === 'string' ? data.error : `Request failed (${response.status})`,
      response.status
    );
  }

  return data as T;
}
