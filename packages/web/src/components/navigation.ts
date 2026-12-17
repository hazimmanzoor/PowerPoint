import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Boxes,
  ClipboardCheck,
  ClipboardList,
  FileSpreadsheet,
  Gauge,
  LayoutDashboard,
  Package,
  ReceiptText,
  Settings,
  ShoppingBag,
  Truck,
  Users,
  Wallet,
  WalletCards,
  type LucideIcon,
} from 'lucide-react';
import type { Permission } from '@/lib/permissions';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  permission: Permission;
  hint: string;
}
export interface NavGroup {
  label?: string;
  items: NavItem[];
}

/** The order follows the shop's day: sell, check stock, buy, settle money, review. */
export const NAV_GROUPS: NavGroup[] = [
  { items: [{ label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, permission: 'view', hint: 'Today at a glance' }] },
  {
    label: 'Sell',
    items: [
      { label: 'Sales', href: '/sales', icon: ReceiptText, permission: 'sell', hint: 'GST invoices and counter sales' },
      { label: 'Sales orders', href: '/sales-orders', icon: ClipboardList, permission: 'sell', hint: 'Orders waiting to be supplied' },
      { label: 'Customers', href: '/customers', icon: Users, permission: 'view', hint: 'Balances and statements' },
    ],
  },
  {
    label: 'Stock',
    items: [
      { label: 'Items', href: '/items', icon: Package, permission: 'view', hint: 'Prices, GST rates and stock' },
      { label: 'Stock movements', href: '/stock-movements', icon: ArrowLeftRight, permission: 'finance', hint: 'What came in and went out' },
      { label: 'Stock valuation', href: '/stock-valuation', icon: Boxes, permission: 'finance', hint: 'What your stock is worth' },
    ],
  },
  {
    label: 'Buy',
    items: [
      { label: 'Purchases', href: '/purchases', icon: ShoppingBag, permission: 'buy', hint: 'Supplier bills' },
      { label: 'Purchase orders', href: '/purchase-orders', icon: ClipboardCheck, permission: 'buy', hint: 'Orders placed with suppliers' },
      { label: 'Suppliers', href: '/suppliers', icon: Truck, permission: 'finance', hint: 'Contacts and what you owe' },
    ],
  },
  {
    label: 'Money',
    items: [
      { label: 'Payments', href: '/payments', icon: WalletCards, permission: 'finance', hint: 'Money received and paid' },
      { label: 'Expenses', href: '/expenses', icon: Wallet, permission: 'finance', hint: 'Rent, salaries and other costs' },
      { label: 'Cash book', href: '/cashbook', icon: BookOpen, permission: 'finance', hint: 'Cash and bank, day by day' },
      { label: 'Day book', href: '/daybook', icon: FileSpreadsheet, permission: 'finance', hint: 'Every entry, day by day' },
    ],
  },
  {
    label: 'Review',
    items: [
      { label: 'Reports & GST', href: '/reports', icon: Gauge, permission: 'finance', hint: 'GSTR-1, GSTR-3B, profit and stock' },
      { label: 'Trade analytics', href: '/trade-analytics', icon: BarChart3, permission: 'finance', hint: 'Top customers, suppliers and items' },
    ],
  },
];

export const SETTINGS_NAV: NavItem = { label: 'Settings', href: '/settings', icon: Settings, permission: 'finance', hint: 'Shop details, team and backups' };

export function allowedGroups(can: Record<Permission, boolean>): NavGroup[] {
  return NAV_GROUPS.map((group) => ({ ...group, items: group.items.filter((item) => can[item.permission]) })).filter((group) => group.items.length);
}

export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
