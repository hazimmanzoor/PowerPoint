import type { QueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { setSigningOut } from './api';
import { clearBillDrafts } from './drafts';
import { authService } from './services';
import { useStore } from './store';

/**
 * Removes everything this browser holds about the signed-in person: loaded records, unfinished bills
 * and the saved profile. The next person to sign in on a shared counter starts clean.
 */
export function clearLocalSession(queryClient: QueryClient) {
  clearBillDrafts();
  useStore.getState().logout();
  queryClient.clear();
}

/**
 * Ends the session on the server first, because the browser cannot remove the sign-in cookie itself.
 * If the server can't be reached the person is still signed in, so this throws instead of pretending.
 */
export async function signOut(queryClient: QueryClient, end: () => Promise<unknown> = authService.logout, next = '/login') {
  setSigningOut(true);
  try {
    await end();
  } catch (error) {
    const alreadyEnded = axios.isAxiosError(error) && error.response?.status === 401;
    if (!alreadyEnded) {
      setSigningOut(false);
      throw error;
    }
  }
  clearLocalSession(queryClient);
  window.location.replace(next);
}

/** Only same-site paths may follow a sign-in. "//host" and "/\host" both leave the site. */
export function safeRedirect(target: string | null | undefined, fallback = '/dashboard') {
  if (!target || !target.startsWith('/')) return fallback;
  try {
    const url = new URL(target, window.location.origin);
    if (url.origin !== window.location.origin) return fallback;
    if (/^\/(login|register|forgot-password|reset-password)(\/|$)/.test(url.pathname)) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
