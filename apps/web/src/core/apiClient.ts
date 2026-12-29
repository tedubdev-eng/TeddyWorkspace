import type { ApiResponse } from '@teddy/shared';

const BASE = '/api/v1';

let accessToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setUnauthorizedHandler(fn: () => void): void {
  onUnauthorized = fn;
}

export class ApiError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function tryRefresh(): Promise<boolean> {
  const res = await fetch(`${BASE}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) return false;
  const json = (await res.json()) as ApiResponse<{ accessToken: string }>;
  if (json.ok && json.data?.accessToken) {
    accessToken = json.data.accessToken;
    return true;
  }
  return false;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  retry = true
): Promise<T> {
  const headers = new Headers(init.headers);
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retry && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      return apiRequest<T>(path, init, false);
    }
    accessToken = null;
    onUnauthorized?.();
  }

  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!res.ok || !json?.ok) {
    throw new ApiError(
      res.status,
      json?.error?.code ?? 'NETWORK_ERROR',
      json?.error?.message ?? 'No se pudo completar la solicitud.' ,
      json?.error?.details
    );
  }
  return json.data as T;
}

export async function apiHealth(): Promise<{
  database: 'connected' | 'unconfigured' | 'error';
  authConfigured: boolean;
  storageMode: string;
}> {
  const res = await fetch(`${BASE}/health`);
  const json = (await res.json()) as ApiResponse<{
    database: 'connected' | 'unconfigured' | 'error';
    authConfigured: boolean;
    storageMode: string;
  }>;
  if (!json.ok || !json.data) {
    throw new Error('API no disponible');
  }
  return json.data;
}
