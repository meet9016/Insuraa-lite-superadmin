/**
 * Shared Axios client for the backend (NEXT_PUBLIC_API_URL).
 *
 * The super admin's 15-minute access token is kept in sessionStorage (this tab only); the refresh
 * token is only an httpOnly cookie that JavaScript never sees. When the backend answers 401
 * TOKEN_EXPIRED the client refreshes once through the cookie (with the CSRF header) and retries.
 * Any other 401, or a failed refresh, clears the session and sends the browser to /login.
 * Also exports getErrorMessage() for showing backend error messages in forms.
 */
import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const TOKEN_KEY = 'insuraa_sa_tab_token';
export const USER_KEY = 'insuraa_sa_tab_user';
const LEGACY_KEYS = ['insuraa_superadmin_token', 'insuraa_superadmin_refresh_token', 'insuraa_superadmin_user'];

const store = () => (typeof window === 'undefined' ? null : window.sessionStorage);

export const getToken = () => store()?.getItem(TOKEN_KEY) ?? null;
export const saveToken = (token: string) => store()?.setItem(TOKEN_KEY, token);

export const clearSession = () => {
  store()?.removeItem(TOKEN_KEY);
  store()?.removeItem(USER_KEY);
  if (typeof window !== 'undefined') for (const k of LEGACY_KEYS) window.localStorage.removeItem(k);
};

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token && config.headers) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/** Uses the httpOnly refresh cookie; returns a new access token or null. */
export const refreshWithCookie = async (): Promise<string | null> => {
  try {
    const res = await axios.post(`${API_BASE_URL}/v1/platform/auth/refresh`, {}, { withCredentials: true, headers: { 'X-CSRF-Protection': '1' } });
    const token = res.data.data?.tokens?.accessToken as string | undefined;
    if (token) saveToken(token);
    return token ?? null;
  } catch {
    return null;
  }
};

let refreshing: Promise<string | null> | null = null;

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<{ code?: string }>) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const path = typeof window !== 'undefined' ? window.location.pathname : '';
    const onPublic = path.startsWith('/login') || path.startsWith('/reset-password');

    if (error.response?.status === 401 && original && !original._retry && !onPublic) {
      if (error.response.data?.code === 'TOKEN_EXPIRED') {
        original._retry = true;
        refreshing ??= refreshWithCookie().finally(() => (refreshing = null));
        const token = await refreshing;
        if (token) {
          original.headers.Authorization = `Bearer ${token}`;
          return api(original);
        }
      }
      clearSession();
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

/** The backend's error message, or a fallback. */
export const getErrorMessage = (err: unknown, fallback = 'Something went wrong.'): string => {
  const data = (err as AxiosError<{ message?: string; errors?: Array<{ field: string; message: string }> }>)?.response?.data;
  if (Array.isArray(data?.errors) && data.errors.length) return data.errors.map((e) => `${e.field}: ${e.message}`).join(', ');
  return data?.message || fallback;
};

export default api;
