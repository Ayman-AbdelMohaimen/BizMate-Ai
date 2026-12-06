import { auth } from './firebase';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    tenantId?: number | null;
  } = {}
): Promise<T> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new ApiError('Please sign in to continue.', 401);
  }
  const token = await currentUser.getIdToken();

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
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
    throw new ApiError(
      typeof data?.error === 'string' ? data.error : `Request failed (${response.status})`,
      response.status
    );
  }

  return data as T;
}
