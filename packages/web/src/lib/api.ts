import axios, { AxiosError, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { useStore } from './store';

export const API_URL = process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === 'production' ? '/api' : 'http://localhost:4000/api');
/** Pages that open without signing in. A refused request there must not send the visitor to the sign-in page. */
const PUBLIC_PAGE = /^\/(?:login|register|forgot-password|reset-password|offline)?\/?$/;
let csrfToken: string | null = null;
let signingOut = false;
export function setCsrfToken(value: string | null) { csrfToken = value; }
/** Requests still running during a sign-out are refused too. They must not be reported as an expired session. */
export function setSigningOut(value: boolean) { signingOut = value; }
function getClientDeviceId() {
  try {
    const key = 'power-point-client-device-id';
    let id = window.localStorage.getItem(key);
    if (!id) {
      id = window.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
      window.localStorage.setItem(key, id);
    }
    return id;
  } catch { return undefined; }
}
export const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  withCredentials: true,
});
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (csrfToken && ['post', 'put', 'patch', 'delete'].includes((config.method || 'get').toLowerCase())) config.headers['X-CSRF-Token'] = csrfToken;
  if (typeof Intl !== 'undefined') {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timeZone) config.headers['X-Client-Timezone'] = timeZone;
  }
  if (typeof window !== 'undefined') {
    const deviceId = getClientDeviceId();
    if (deviceId) config.headers['X-Client-Device-ID'] = deviceId;
  }
  return config;
});
api.interceptors.response.use((response: AxiosResponse) => {
  const body = response.data as { success?: boolean; data?: unknown } | unknown;
  if (body && typeof body === 'object' && 'success' in body && (body as { success: boolean }).success && 'data' in body) {
    response.data = (body as { data: unknown }).data;
  }
  return response;
}, (error: AxiosError) => {
  if (typeof window !== 'undefined' && error.response?.status === 401 && !signingOut && !PUBLIC_PAGE.test(window.location.pathname)) {
    const path = window.location.pathname + window.location.search;
    setCsrfToken(null);
    useStore.getState().logout();
    window.location.replace(`/login?session=expired&redirect=${encodeURIComponent(path)}`);
  }
  return Promise.reject(error);
});
export default api;
