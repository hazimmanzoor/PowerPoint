'use client';

import { ReactNode, Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { Home, LayoutGrid, LogOut, Menu, Monitor, Moon, Package, Plus, ReceiptText, Search, ShoppingBag, Store, Sun, UserRound, Users, X } from 'lucide-react';
import { BrandEmblem } from './brand-emblem';
import { CommandPalette } from './command-palette';
import { allowedGroups, isActivePath, SETTINGS_NAV, type NavItem } from './navigation';
import { NotificationBell, PageLoader } from './shared';
import { SignOutDialog } from './sign-out';
import { Button, buttonClass, ButtonLink, DropdownMenu, Skeleton } from './ui';
import { roleLabel } from '@/lib/constants';
import { getErrorMessage } from '@/lib/errors';
import { useCan } from '@/lib/permissions';
import { authService } from '@/lib/services';
import { useStore, type Theme } from '@/lib/store';
import { cn, initials } from '@/lib/utils';

const THEMES: Array<{ value: Theme; label: string; icon: ReactNode }> = [
  { value: 'light', label: 'Light', icon: <Sun /> },
  { value: 'dark', label: 'Dark', icon: <Moon /> },
  { value: 'system', label: 'System', icon: <Monitor /> },
];

/** Icon button on the ink bar. */
const inkButton =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded text-nav-muted transition-colors hover:bg-nav-hover hover:text-nav-ink focus-visible:outline-nav-ink';

function NavLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActivePath(pathname, item.href);
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-11 items-center gap-3 rounded px-3 text-sm font-medium transition-colors focus-visible:outline-nav-ink lg:h-[34px] lg:text-13',
        active ? 'bg-nav-active text-nav-active-ink' : 'text-nav-muted hover:bg-nav-hover hover:text-nav-ink',
      )}
    >
      <item.icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

function ShopLink({ size, className }: { size: number; className?: string }) {
  const name = useStore((state) => state.shop?.name) || 'Power Point';
  return (
    <Link href="/dashboard" aria-label={`${name}, dashboard`} className="flex min-w-0 items-center gap-3 rounded focus-visible:outline-nav-ink">
      <BrandEmblem size={size} alt="" />
      <span className={cn('min-w-0 font-display text-nav-ink', className)}>{name}</span>
    </Link>
  );
}

function Sections({ pathname }: { pathname: string }) {
  const can = useCan();
  return (
    <nav aria-label="Sections" className="safe-bottom flex min-h-0 flex-1 flex-col">
      <div className="scrollbar-none min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
        {allowedGroups(can).map((group, index) => (
          <div key={group.label || index} className={cn(index > 0 && 'mt-5')}>
            {group.label && <p className="px-3 pb-1.5 text-2xs font-medium uppercase tracking-caps text-nav-muted/80">{group.label}</p>}
            <div className="space-y-px">
              {group.items.map((item) => (
                <NavLink key={item.href} item={item} pathname={pathname} />
              ))}
            </div>
          </div>
        ))}
      </div>
      {can[SETTINGS_NAV.permission] && (
        <div className="border-t border-nav-line px-3 py-2.5">
          <NavLink item={SETTINGS_NAV} pathname={pathname} />
        </div>
      )}
    </nav>
  );
}

/** The menu on phones and tablets. It only exists while open, so the keyboard can't wander into it off-screen. */
function NavigationDrawer({ pathname, onClose }: { pathname: string; onClose: () => void }) {
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.querySelector<HTMLElement>('[data-drawer-close]')?.focus();
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      const focusable = Array.from(document.querySelectorAll<HTMLElement>('#navigation-drawer a[href], #navigation-drawer button'));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', keyboard);
    return () => {
      window.removeEventListener('keydown', keyboard);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[900] lg:hidden">
      <div aria-hidden="true" className="absolute inset-0 animate-fade bg-black/55" onClick={onClose} />
      <aside id="navigation-drawer" aria-label="Navigation" className="safe-top relative flex h-full w-[min(19rem,86vw)] animate-drawer flex-col border-r border-nav-line bg-nav">
        <div className="flex shrink-0 items-center justify-between gap-2 py-4 pl-6 pr-3">
          <ShopLink size={34} className="line-clamp-2 text-[1.0625rem] leading-[1.2]" />
          <button type="button" data-drawer-close onClick={onClose} aria-label="Close navigation" className={inkButton}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <Sections pathname={pathname} />
      </aside>
    </div>
  );
}

function AccountMenu({ onSignOut, withTheme = false, className, children }: { onSignOut: () => void; withTheme?: boolean; className?: string; children: ReactNode }) {
  const router = useRouter();
  const can = useCan();
  const { user, theme, setTheme } = useStore();
  return (
    <DropdownMenu
      label="Account"
      triggerClassName={className}
      trigger={children}
      header={
        <>
          <p className="truncate text-sm font-semibold text-ink">{user?.name}</p>
          <p className="truncate text-13 text-ink-3">{roleLabel(user?.role)}</p>
        </>
      }
      items={[
        ...(withTheme
          ? THEMES.map((option) => ({ label: `${option.label} theme`, icon: option.icon, selected: theme === option.value, onClick: () => setTheme(option.value) }))
          : []),
        { label: 'Shop settings', icon: <Store />, hidden: !can.finance, onClick: () => router.push('/settings') },
        { label: 'Your account', icon: <UserRound />, onClick: () => router.push('/sessions') },
        { label: 'Sign out', icon: <LogOut />, onClick: onSignOut },
      ]}
    />
  );
}

function ThemeMenu() {
  const { theme, setTheme } = useStore();
  return (
    <DropdownMenu
      label="Choose color theme"
      triggerClassName={buttonClass('ghost', 'icon')}
      trigger={<span className="[&>svg]:h-[18px] [&>svg]:w-[18px]">{THEMES.find((option) => option.value === theme)?.icon}</span>}
      items={THEMES.map((option) => ({ label: option.label, icon: option.icon, selected: theme === option.value, onClick: () => setTheme(option.value) }))}
    />
  );
}

function BottomNav({ pathname }: { pathname: string }) {
  const can = useCan();
  const tabs = [
    { label: 'Home', href: '/dashboard', icon: Home, show: true },
    { label: 'Sales', href: '/sales', icon: ReceiptText, show: can.sell },
    { label: 'Purchases', href: '/purchases', icon: ShoppingBag, show: !can.sell },
    { label: 'Items', href: '/items', icon: Package, show: true },
    { label: 'Customers', href: '/customers', icon: Users, show: true },
    { label: 'More', href: '/more', icon: LayoutGrid, show: true },
  ].filter((tab) => tab.show);
  return (
    <nav aria-label="Primary" className="no-print safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface lg:hidden">
      <ul className="mx-auto flex max-w-xl">
        {tabs.map((tab) => {
          const active = isActivePath(pathname, tab.href);
          return (
            <li key={tab.href} className="min-w-0 flex-1">
              <Link
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex h-[3.75rem] flex-col items-center justify-center gap-1 text-2xs font-medium transition-colors focus-visible:outline-offset-[-3px]',
                  'before:absolute before:inset-x-[22%] before:top-[-1px] before:h-0.5',
                  active ? 'text-ink before:bg-primary' : 'text-ink-3',
                )}
              >
                <tab.icon className="h-5 w-5" strokeWidth={active ? 2 : 1.6} aria-hidden="true" />
                <span className="max-w-full truncate">{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ContentSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-6">
      <div className="space-y-3">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

function SessionError({ error, onRetry, retrying }: { error: unknown; onRetry: () => void; retrying: boolean }) {
  return (
    <div className="flex min-h-[100svh] flex-col items-center justify-center bg-canvas p-6 text-center">
      <h1 className="font-display text-2xl text-ink">Could not verify your session</h1>
      <p className="mt-2 max-w-sm text-sm text-ink-2">{getErrorMessage(error)}</p>
      <Button className="mt-6" loading={retrying} onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/** A bill in progress must never be lost to a shortcut key. */
const isForm = (pathname: string) => /\/(new|edit)$/.test(pathname);

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const can = useCan();
  const { token, user, setAuth, sidebarOpen, setSidebarOpen } = useStore();
  const [hydrated, setHydrated] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const closeDrawer = useCallback(() => setSidebarOpen(false), [setSidebarOpen]);

  useEffect(() => {
    setHydrated(useStore.persist.hasHydrated());
    return useStore.persist.onFinishHydration(() => setHydrated(true));
  }, []);
  useEffect(() => {
    setSidebarOpen(false);
    setSearchOpen(false);
  }, [pathname, setSidebarOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((open) => !open);
      } else if (event.key === 'F2' && can.sell && !isForm(pathname) && !document.querySelector('[role="dialog"]')) {
        event.preventDefault();
        router.push('/sales/new');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pathname, router, can.sell]);

  const session = useQuery({ queryKey: ['session'], queryFn: authService.me, enabled: hydrated, staleTime: 30_000, retry: false });
  useEffect(() => {
    if (session.data) setAuth(session.data.token, session.data.user, session.data.shop);
  }, [session.data, setAuth]);

  // An expired session is sent to the sign-in page by the API client. Until that loads, keep the loader up.
  const expired = axios.isAxiosError(session.error) && session.error.response?.status === 401;
  if (!token && session.isError && !expired) {
    return <SessionError error={session.error} retrying={session.isFetching} onRetry={() => void session.refetch()} />;
  }
  // A returning visitor sees the frame straight away. Records wait until the server confirms the session.
  if (!hydrated || (!token && (!user || expired))) return <PageLoader />;

  const creatingSale = pathname === '/sales/new';
  // These forms keep their own total and save button at the bottom of small screens.
  const writingBill = /^\/(sales|purchases|sales-orders|purchase-orders)\/(new|[^/]+\/edit)$/.test(pathname);
  return (
    <div className="min-h-[100dvh]">
      <a href="#content" className="sr-only z-[1200] rounded bg-primary px-4 py-3 text-sm font-medium text-on-primary focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>

      <aside aria-label="Navigation" className="no-print fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-nav-line bg-nav lg:flex">
        <div className="shrink-0 px-6 pb-6 pt-5">
          <ShopLink size={34} className="line-clamp-2 text-[1.0625rem] leading-[1.2]" />
        </div>
        <Sections pathname={pathname} />
      </aside>
      {sidebarOpen && <NavigationDrawer pathname={pathname} onClose={closeDrawer} />}

      <div className="flex min-h-[100dvh] min-w-0 flex-col lg:pl-60 print:!pl-0">
        {/* Phones and tablets */}
        <header className="no-print safe-top sticky top-0 z-30 bg-nav lg:hidden">
          <div className="flex h-14 items-center gap-0.5 px-1.5 sm:px-3">
            <button type="button" onClick={() => setSidebarOpen(true)} aria-label="Open navigation" aria-expanded={sidebarOpen} className={inkButton}>
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1 px-1">
              <ShopLink size={26} className="truncate text-base" />
            </div>
            <button type="button" onClick={() => setSearchOpen(true)} aria-label="Search" className={inkButton}>
              <Search className="h-5 w-5" />
            </button>
            <NotificationBell className={inkButton} />
            <AccountMenu withTheme onSignOut={() => setSignOutOpen(true)} className={inkButton}>
              <span className="grid h-7 w-7 place-items-center rounded-full border border-nav-muted/50 text-2xs font-semibold text-nav-ink">{initials(user?.name)}</span>
            </AccountMenu>
          </div>
        </header>

        {/* Desktop */}
        <header className="no-print sticky top-0 z-30 hidden border-b border-line bg-surface lg:block">
          <div className="mx-auto flex h-16 w-full max-w-page items-center gap-3 px-8">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-10 w-full max-w-md items-center gap-3 rounded border border-line-strong bg-canvas px-3 text-left text-sm text-ink-3 transition-colors hover:border-ink/40"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="flex-1 truncate">Search bills, items, customers</span>
              <kbd className="rounded-sm border border-line-strong bg-surface px-1.5 py-0.5 font-sans text-2xs">Ctrl K</kbd>
            </button>
            <div className="ml-auto flex items-center gap-1">
              <NotificationBell />
              <ThemeMenu />
              {can.sell && !creatingSale && (
                <ButtonLink href="/sales/new" className="ml-2" leftIcon={<Plus className="h-4 w-4" />} title="New sale (F2)">
                  New sale
                </ButtonLink>
              )}
              <AccountMenu onSignOut={() => setSignOutOpen(true)} className="ml-2 rounded-full">
                <span className="grid h-9 w-9 place-items-center rounded-full border border-line-strong bg-canvas text-xs font-semibold text-ink transition-colors hover:border-ink/50">
                  {initials(user?.name)}
                </span>
              </AccountMenu>
            </div>
          </div>
        </header>

        <main id="content" tabIndex={-1} className={cn('dashboard-main flex-1 outline-none', writingBill ? 'pb-24 min-[1360px]:pb-12' : 'pb-28 lg:pb-12')}>
          <div className="dashboard-page mx-auto w-full max-w-page px-4 py-6 sm:px-6 sm:py-8 lg:px-8">{token ? <Suspense fallback={<ContentSkeleton />}>{children}</Suspense> : <ContentSkeleton />}</div>
        </main>
      </div>

      {!writingBill && <BottomNav pathname={pathname} />}
      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
      <SignOutDialog open={signOutOpen} onClose={() => setSignOutOpen(false)} />
    </div>
  );
}
