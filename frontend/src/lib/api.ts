import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type { AuthResponse } from '@shared/types';
import { API_BASE } from '../config';

/**
 * One HTTP client for the whole app.
 *
 * - The short lived access token lives only in memory (never in localStorage, so an XSS
 *   bug can't steal a long lived login).
 * - The refresh token is an httpOnly cookie the browser sends to /api/auth/* on its own.
 * - When a request fails with 401, the client refreshes once and retries. Parallel 401s
 *   share a single refresh call.
 */

let accessToken: string | null = null;
const tokenListeners = new Set<(token: string | null) => void>();
let onSessionExpired: (() => void) | null = null;

export const getAccessToken = () => accessToken;

export function setAccessToken(token: string | null) {
  accessToken = token;
  tokenListeners.forEach((fn) => fn(token));
}

/** Subscribe to token changes (the socket reconnects with a fresh token). */
export function onAccessTokenChange(fn: (token: string | null) => void) {
  tokenListeners.add(fn);
  return () => { tokenListeners.delete(fn); };
}

export function setSessionExpiredHandler(fn: (() => void) | null) {
  onSessionExpired = fn;
}

export const api = axios.create({ baseURL: API_BASE, withCredentials: true });

// Cookie-only endpoints need this header; other sites can't send it without passing CORS.
const CSRF_HEADERS = { 'x-taskboard-csrf': '1' };

let refreshing: Promise<AuthResponse | null> | null = null;

/** Exchanges the refresh cookie for a new access token. Resolves null when signed out. */
export function refreshSession(): Promise<AuthResponse | null> {
  if (!refreshing) {
    refreshing = axios
      .post<AuthResponse>(`${API_BASE}/auth/refresh`, null, { withCredentials: true, headers: CSRF_HEADERS })
      .then((res) => { setAccessToken(res.data.accessToken); return res.data; })
      .catch(() => { setAccessToken(null); return null; })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
}

export async function logoutRequest() {
  try {
    await axios.post(`${API_BASE}/auth/logout`, null, { withCredentials: true, headers: CSRF_HEADERS });
  } finally {
    setAccessToken(null);
  }
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.set('Authorization', `Bearer ${accessToken}`);
  return config;
});

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };

api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const original = error.config as RetriableConfig | undefined;
  const isAuthCall = original?.url?.startsWith('/auth/') && !original.url.startsWith('/auth/me') && !original.url.startsWith('/auth/profile');
  if (error.response?.status !== 401 || !original || original._retried || isAuthCall) throw error;

  original._retried = true;
  const session = await refreshSession();
  if (!session) {
    onSessionExpired?.();
    throw error;
  }
  original.headers.set('Authorization', `Bearer ${session.accessToken}`);
  return api(original);
});

/** Error text from an API response, with a fallback. */
export const apiError = (err: unknown, fallback: string) =>
  (axios.isAxiosError(err) && (err.response?.data as { error?: string } | undefined)?.error) || fallback;
