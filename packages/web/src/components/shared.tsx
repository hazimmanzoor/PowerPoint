'use client';

import { ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ArrowLeft, Bell, CalendarDays, Check, CheckCircle2, ChevronDown, Info, RefreshCw, Search, X, XCircle } from 'lucide-react';
import { BrandMark } from './brand-emblem';
import { Badge, Button, buttonClass, EmptyState, Input, Modal, Popover, type BadgeVariant } from './ui';
import { asNumber, cn, formatCurrency, formatDate, titleCase } from '@/lib/utils';
import { billStatus } from '@/lib/bills';
import { useStore } from '@/lib/store';
import { getErrorMessage } from '@/lib/errors';
import { listAddress } from '@/lib/hooks';
import { describePeriod, PERIOD_PRESETS, periodFor, presetOf, type Period } from '@/lib/period';
import type { AppNotification, Purchase, Sale } from '@/lib/types';

/** Title block at the top of every page. Also names the browser tab. */
export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  badge,
  back,
}: {
  title: string;
  description?: ReactNode;
  eyebrow?: string;
  actions?: ReactNode;
  badge?: ReactNode;
  back?: { href: string; label: string };
}) {
  const shopName = useStore((state) => state.shop?.name);
  useEffect(() => {
    document.title = `${title} | ${shopName || 'Power Point Electricals'}`;
  }, [title, shopName]);

  return (
    <header className="mb-6 sm:mb-8">
      {back && (
        <Link href={listAddress(back.href)} className="no-print -ml-1 mb-3 inline-flex h-8 items-center gap-1.5 rounded px-1 text-13 font-medium text-ink-3 transition-colors hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-col justify-between gap-4 sm:gap-5 lg:flex-row lg:items-end">
        <div className="min-w-0">
          {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="min-w-0 font-display text-[1.75rem] font-medium leading-[1.15] tracking-[-0.01em] text-ink sm:text-[2.125rem]">{title}</h1>
            {badge}
          </div>
          {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-2">{description}</p>}
        </div>
        {actions && <div className="no-print flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search',
  className,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  label?: string;
}) {
  return (
    <Input
      type="search"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      aria-label={label || placeholder}
      leftIcon={<Search className="h-4 w-4" />}
      rightElement={
        value ? (
          <button type="button" onClick={() => onChange('')} aria-label="Clear search" className="rounded p-1.5 text-ink-3 transition-colors hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        ) : undefined
      }
      containerClassName={cn('w-full sm:w-80', className)}
    />
  );
}

/** Search and filters above a list. */
export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('no-print flex flex-wrap items-center gap-2 border-b border-line p-3 sm:px-5 sm:py-3.5', className)}>{children}</div>;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  loading = false,
  danger = true,
  children,
  disabled = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  danger?: boolean;
  children?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={loading ? () => undefined : onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading} data-autofocus>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={loading} disabled={disabled} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-sm leading-6 text-ink-2">{description}</div>
      {children && <div className="mt-4">{children}</div>}
    </Modal>
  );
}

const NOTICE_ICONS = { success: CheckCircle2, error: XCircle, warning: AlertTriangle, info: Info };

export function Notifications() {
  const notifications = useStore((state) => state.notifications);
  const dismissNotification = useStore((state) => state.dismissNotification);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(
    <div aria-live="polite" className="toast-container pointer-events-none fixed z-[2000] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2">
      <AnimatePresence>
        {notifications.map((notification) => {
          const Icon = NOTICE_ICONS[notification.type];
          return (
            <motion.div
              key={notification.id}
              layout="position"
              role={notification.type === 'error' ? 'alert' : undefined}
              drag="y"
              dragSnapToOrigin
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.8, bottom: 0.05 }}
              onDragEnd={(_, { offset, velocity }) => {
                if (offset.y < -40 || velocity.y < -480) dismissNotification(notification.id);
              }}
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -24, transition: { duration: 0.14 } }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto flex touch-pan-x items-start gap-3 rounded-md border border-nav-line bg-[#141412] p-4 text-white shadow-pop"
            >
              <Icon
                aria-hidden="true"
                className={cn('mt-0.5 h-4 w-4 shrink-0', { success: 'text-[#7cc99a]', error: 'text-[#f2948d]', warning: 'text-[#efb668]', info: 'text-[#93b9ea]' }[notification.type])}
              />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">{notification.title}</p>
                {notification.message && <p className="mt-0.5 text-white/70">{notification.message}</p>}
              </div>
              <button
                type="button"
                onClick={() => dismissNotification(notification.id)}
                className="-m-1.5 rounded p-1.5 text-white/60 transition-colors hover:text-white focus-visible:outline-white"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>,
    document.body,
  );
}

function ActivityRow({ item }: { item: AppNotification }) {
  const Icon = NOTICE_ICONS[item.type];
  return (
    <li className="flex gap-3 px-4 py-3">
      <Icon aria-hidden="true" className={cn('mt-0.5 h-4 w-4 shrink-0', { success: 'text-success', error: 'text-danger', warning: 'text-warning', info: 'text-info' }[item.type])} />
      <div className="min-w-0 flex-1 text-13">
        <p className="font-medium text-ink">{item.title}</p>
        {item.message && <p className="mt-0.5 text-ink-3">{item.message}</p>}
      </div>
      <time className="shrink-0 text-xs tabular-nums text-ink-3">{formatDate(new Date(item.createdAt), { hour: 'numeric', minute: '2-digit' })}</time>
    </li>
  );
}

/** Keeps messages after they leave the screen, so one that was missed can still be read. */
export function NotificationBell({ className }: { className?: string }) {
  const activity = useStore((state) => state.activity);
  const unread = useStore((state) => state.unread);
  const markActivityRead = useStore((state) => state.markActivityRead);
  return (
    <Popover
      label={unread ? `Notifications, ${unread} new` : 'Notifications'}
      onOpenChange={(open) => open && markActivityRead()}
      triggerClassName={cn('relative', className ?? buttonClass('ghost', 'icon'))}
      trigger={
        <>
          <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
          {unread > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-accent-mark" aria-hidden="true" />}
        </>
      }
    >
      <p className="border-b border-line px-4 py-3 text-sm font-semibold">Notifications</p>
      {activity.length ? (
        <ul className="divide-y divide-line">
          {activity.map((item) => (
            <ActivityRow key={item.id} item={item} />
          ))}
        </ul>
      ) : (
        <p className="px-4 py-8 text-center text-13 text-ink-3">Saved bills, payments and errors from this visit appear here.</p>
      )}
    </Popover>
  );
}

/** For a page that belongs to other roles. The menu doesn't offer it, but an old link may lead there. */
export function NotYourRole() {
  return <EmptyState title="This is not part of your role" description="Ask the owner of the shop if you need to see it." />;
}

export function QueryError({ error, onRetry, title = 'This could not be loaded' }: { error: unknown; onRetry?: () => void; title?: string }) {
  if (axios.isAxiosError(error) && error.response?.status === 403) return <NotYourRole />;
  return (
    <div className="flex flex-col items-center px-5 py-14 text-center" role="alert">
      <h3 className="text-15 font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-ink-3">{getErrorMessage(error)}</p>
      {onRetry && (
        <Button className="mt-5" variant="secondary" size="sm" onClick={onRetry} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function PageLoader({ label = 'Opening your shop' }: { label?: string }) {
  return (
    <div className="flex min-h-[100svh] flex-col items-center justify-center gap-7 bg-canvas" role="status" aria-live="polite">
      <span className="grid h-20 w-20 place-items-center rounded-xl bg-nav">
        <BrandMark size={52} />
      </span>
      <div className="text-center">
        <p className="text-sm text-ink-2">{label}</p>
        <span className="mx-auto mt-4 block h-px w-32 overflow-hidden bg-line-strong" aria-hidden="true">
          <span className="block h-full w-2/5 animate-progress bg-primary" />
        </span>
      </div>
    </div>
  );
}

/** The first cell of a list row. A real link, so it opens in a new tab and works from the keyboard. */
export function RecordLink({ href, children, detail, className }: { href: string; children: ReactNode; detail?: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <Link href={href} className="inline-block max-w-full truncate align-top font-medium text-ink underline-offset-4 hover:underline">
        {children}
      </Link>
      {detail && <p className="truncate text-13 text-ink-3">{detail}</p>}
    </div>
  );
}

const STATUS: Record<string, { label?: string; variant: BadgeVariant }> = {
  ACTIVE: { variant: 'success' },
  INACTIVE: { variant: 'default' },
  COMPLETED: { variant: 'success' },
  FULFILLED: { variant: 'success' },
  PAID: { variant: 'success' },
  RECEIVED: { variant: 'success' },
  DRAFT: { variant: 'default' },
  CONFIRMED: { variant: 'info' },
  PARTIALLY_FULFILLED: { label: 'Part fulfilled', variant: 'warning' },
  PARTIAL: { label: 'Part paid', variant: 'warning' },
  UNPAID: { label: 'Unpaid', variant: 'warning' },
  PENDING: { variant: 'warning' },
  OVERDUE: { variant: 'danger' },
  CANCELLED: { variant: 'danger' },
};
export function StatusBadge({ status }: { status?: string }) {
  const value = (status || '').toUpperCase();
  if (!value) return null;
  const { label, variant } = STATUS[value] || { variant: 'default' as const };
  return (
    <Badge variant={variant} dot>
      {label || titleCase(value)}
    </Badge>
  );
}

/** The total of a bill in a list, with what is still owed when part of it is paid. Phones show the status here too. */
export function BillTotal({ bill }: { bill: Sale | Purchase }) {
  const total = asNumber(bill.grandTotal ?? bill.totalAmount);
  const due = asNumber(bill.balanceAmount);
  return (
    <>
      <span className={cn('font-medium', bill.status === 'CANCELLED' && 'text-ink-3 line-through')}>{formatCurrency(total)}</span>
      {bill.status === 'COMPLETED' && due > 0 && due < total && <span className="block text-xs text-ink-3">{formatCurrency(due)} due</span>}
      <span className="mt-1.5 block md:hidden">
        <StatusBadge status={billStatus(bill)} />
      </span>
    </>
  );
}

/** Presets first, because most reports are for one of them. A custom range sits below. */
export function PeriodPicker({ value, onChange, allowAll = false }: { value: Period; onChange: (period: Period) => void; allowAll?: boolean }) {
  const all = !value.from && !value.to;
  const selected = all ? undefined : presetOf(value);
  const presetLabel = all ? 'All dates' : PERIOD_PRESETS.find((preset) => preset.value === selected)?.label;
  const option = (label: string, active: boolean, choose: () => void) => (
    <button
      key={label}
      type="button"
      onClick={choose}
      aria-pressed={active}
      className="flex min-h-10 w-full items-center justify-between px-4 py-2 text-left text-sm text-ink transition-colors hover:bg-hover sm:min-h-9"
    >
      {label}
      {active && <Check className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
  return (
    <Popover
      align="left"
      label={`Period: ${presetLabel ? `${presetLabel}, ` : ''}${describePeriod(value)}`}
      className="w-[min(18rem,calc(100vw-1rem))]"
      triggerClassName={buttonClass('secondary', 'md', 'max-w-full !px-3.5')}
      trigger={
        <>
          <CalendarDays className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
          <span className="truncate">
            {presetLabel || 'Custom'}
            {!all && <span className="ml-2 font-normal text-ink-3">{describePeriod(value)}</span>}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
        </>
      }
    >
      {(close) => (
        <>
          <div className="py-1.5">
            {allowAll && option('All dates', all, () => { onChange({ from: '', to: '' }); close(); })}
            {PERIOD_PRESETS.map((preset) =>
              option(preset.label, preset.value === selected, () => {
                onChange(periodFor(preset.value));
                close();
              }),
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 border-t border-line p-4">
            <Input label="From" type="date" value={value.from} max={value.to || undefined} onChange={(event) => onChange({ ...value, from: event.target.value })} className="!px-2" />
            <Input label="To" type="date" value={value.to} min={value.from || undefined} onChange={(event) => onChange({ ...value, to: event.target.value })} className="!px-2" />
          </div>
        </>
      )}
    </Popover>
  );
}
