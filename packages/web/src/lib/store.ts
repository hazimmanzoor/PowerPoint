'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AppNotification, Shop, User } from './types';

export type Theme = 'light' | 'dark' | 'system';

const MAX_TOASTS = 4;
const MAX_ACTIVITY = 20;

interface StoreState {
  token: string | null;
  user: User | null;
  shop: Shop | null;
  setAuth: (token: string, user: User, shop: Shop) => void;
  updateUser: (user: User) => void;
  updateShop: (shop: Shop) => void;
  logout: () => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  /** Toasts on screen now. */
  notifications: AppNotification[];
  /** Everything reported since the app was opened, newest first. */
  activity: AppNotification[];
  unread: number;
  notify: (notification: Omit<AppNotification, 'id' | 'createdAt'>) => void;
  dismissNotification: (id: string) => void;
  markActivityRead: () => void;
}

export const useStore = create<StoreState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      shop: null,
      setAuth: (token, user, shop) => set({ token, user, shop }),
      updateUser: (user) => set({ user }),
      updateShop: (shop) => set({ shop }),
      logout: () => set({ token: null, user: null, shop: null, notifications: [], activity: [], unread: 0 }),
      theme: 'light',
      setTheme: (theme) => set({ theme }),
      sidebarOpen: false,
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      notifications: [],
      activity: [],
      unread: 0,
      notify: (notification) => {
        const entry: AppNotification = {
          ...notification,
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          createdAt: Date.now(),
        };
        set((state) => ({
          notifications: [...state.notifications.slice(-(MAX_TOASTS - 1)), entry],
          activity: [entry, ...state.activity].slice(0, MAX_ACTIVITY),
          unread: state.unread + 1,
        }));
        if (typeof window === 'undefined') return;
        // Errors stay longer, because they usually need to be read and acted on.
        const duration = notification.type === 'error' || notification.type === 'warning' ? 9000 : 4500;
        window.setTimeout(() => set((state) => ({ notifications: state.notifications.filter((item) => item.id !== entry.id) })), duration);
      },
      dismissNotification: (id) => set((state) => ({ notifications: state.notifications.filter((item) => item.id !== id) })),
      markActivityRead: () => set({ unread: 0 }),
    }),
    {
      name: 'electric-shop-store',
      partialize: (state) => ({ user: state.user, shop: state.shop, theme: state.theme }),
      // Only known settings are restored, so values saved by older versions are dropped.
      merge: (saved, current) => {
        const { user, shop, theme } = (saved || {}) as Partial<StoreState>;
        return { ...current, user: user ?? null, shop: shop ?? null, theme: theme ?? current.theme };
      },
    },
  ),
);
