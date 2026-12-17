'use client';

import { useStore } from './store';

const ALL = ['ADMIN', 'MANAGER', 'STAFF', 'ACCOUNTANT'];

/** What each role may do. These lists mirror the API, which makes the final decision. */
export const PERMISSIONS = {
  view: ALL,
  /** Sales, sales orders, adding and editing customers. */
  sell: ['ADMIN', 'MANAGER', 'STAFF'],
  /** Purchases and purchase orders. */
  buy: ['ADMIN', 'MANAGER', 'ACCOUNTANT'],
  /** Payments, expenses, suppliers, cash book. */
  finance: ['ADMIN', 'MANAGER', 'ACCOUNTANT'],
  /** Items, prices, stock, credit limits, shop details, backups. */
  manage: ['ADMIN', 'MANAGER'],
  /** Team members and restoring a backup. */
  own: ['ADMIN'],
} as const;
export type Permission = keyof typeof PERMISSIONS;

export function roleCan(role: string | undefined, permission: Permission) {
  return (PERMISSIONS[permission] as readonly string[]).includes((role || '').toUpperCase());
}

export function useCan(): Record<Permission, boolean> {
  const role = useStore((state) => state.user?.role);
  return {
    view: roleCan(role, 'view'),
    sell: roleCan(role, 'sell'),
    buy: roleCan(role, 'buy'),
    finance: roleCan(role, 'finance'),
    manage: roleCan(role, 'manage'),
    own: roleCan(role, 'own'),
  };
}
