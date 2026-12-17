'use client';

import type { ReactNode } from 'react';
import { BrandEmblem } from './brand-emblem';
import { useStore } from '@/lib/store';
import { cn } from '@/lib/utils';

/** A bill or receipt on paper: the shop's letterhead, then the contents. Stays white in dark mode, like the printout. */
export function DocumentSheet({ title, number, stamp, children, className }: { title: string; number: string; stamp?: string; children: ReactNode; className?: string }) {
  const shop = useStore((state) => state.shop);
  const address = [shop?.address, shop?.city, [shop?.state, shop?.pincode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const contact = [shop?.phone, shop?.email].filter(Boolean).join(' · ');
  return (
    <article className={cn('paper print-sheet overflow-hidden rounded-md border border-line bg-surface text-ink', className)}>
      <header className="flex flex-col justify-between gap-6 p-5 sm:flex-row sm:gap-10 sm:p-8">
        <div className="flex min-w-0 gap-4">
          {shop?.logoUrl ? (
            <BrandEmblem size={52} alt="" />
          ) : (
            <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded bg-nav print:hidden">
              <BrandEmblem size={36} alt="" />
            </span>
          )}
          <div className="min-w-0 text-13 leading-5 text-ink-2">
            <p className="mb-1 font-display text-xl font-medium leading-6 text-ink">{shop?.name || 'Power Point Electricals'}</p>
            {address && <p>{address}</p>}
            {contact && <p>{contact}</p>}
            {(shop?.gstin || shop?.pan) && <p>{[shop?.gstin && `GSTIN ${shop.gstin}`, shop?.pan && `PAN ${shop.pan}`].filter(Boolean).join(' · ')}</p>}
          </div>
        </div>
        <div className="shrink-0 sm:max-w-[50%] sm:text-right">
          <p className="font-display text-[1.625rem] leading-8">{title}</p>
          <p className="mt-0.5 text-sm font-medium">{number}</p>
          {stamp && <p className="mt-3 inline-block rounded-sm border border-current px-2 py-0.5 text-2xs font-semibold uppercase tracking-caps text-danger">{stamp}</p>}
        </div>
      </header>
      {children}
    </article>
  );
}

/** Label above a value, set the way forms print them. */
export function SheetField({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-2xs font-medium uppercase tracking-caps text-ink-3">{label}</dt>
      <dd className="mt-1 text-sm">{children}</dd>
    </div>
  );
}

/** A line in the totals of a sheet. */
export function SumRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4', strong ? 'mt-2 border-t border-ink pt-3 font-semibold' : 'text-13')}>
      <dt className={strong ? 'text-sm' : 'text-ink-2'}>{label}</dt>
      <dd className={cn('tabular-nums', strong && 'text-xl tracking-[-0.01em]')}>{value}</dd>
    </div>
  );
}
