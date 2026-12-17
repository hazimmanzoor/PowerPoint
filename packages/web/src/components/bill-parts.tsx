'use client';

import { useEffect, useId, useState, type ReactNode, type RefObject } from 'react';
import { NumberField, Segmented, Switch } from './ui';
import { PAYMENT_MODES } from '@/lib/constants';
import { cn, formatCurrency, plural, round, type BillTotals } from '@/lib/utils';
import type { GstType, PaymentMode } from '@/lib/types';

/** Two columns only where the lines still have room beside the totals. Below that the totals follow the lines. */
export const BILL_LAYOUT = 'grid items-start gap-5 min-[1360px]:grid-cols-[minmax(0,1fr)_20rem]';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-ink-2">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

export const discountProblem = (discount: number, totals: BillTotals) =>
  discount < 0 ? 'The discount cannot be negative.' : discount > round(totals.subTotal - totals.lineDiscount) ? 'The discount is more than the bill.' : '';

/** Running totals while a bill or order is being written. */
export function BillSummary({ totals, gstType, discount, onDiscountChange }: { totals: BillTotals; gstType: GstType; discount: number; onDiscountChange: (discount: number) => void }) {
  const id = useId();
  const problem = discountProblem(discount, totals);
  return (
    <dl className="space-y-2 text-sm">
      <Row label="Subtotal" value={formatCurrency(totals.subTotal)} />
      {totals.lineDiscount > 0 && <Row label="Line discounts" value={`−${formatCurrency(totals.lineDiscount)}`} />}
      <div className="flex items-center justify-between gap-4">
        <dt>
          <label htmlFor={id} className="text-ink-2">
            Extra discount
          </label>
        </dt>
        <dd className="w-28">
          <NumberField id={id} money value={discount} onChange={onDiscountChange} aria-invalid={!!problem || undefined} className="!h-9 text-right" />
        </dd>
      </div>
      {problem && <p className="text-right text-13 text-danger">{problem}</p>}
      <Row label="Taxable value" value={formatCurrency(totals.taxableAmount)} />
      {gstType === 'INTER_STATE' ? (
        <Row label="IGST" value={formatCurrency(totals.igst)} />
      ) : (
        <>
          <Row label="CGST" value={formatCurrency(totals.cgst)} />
          <Row label="SGST" value={formatCurrency(totals.sgst)} />
        </>
      )}
      {totals.roundOff !== 0 && <Row label="Round off" value={totals.roundOff < 0 ? `−${formatCurrency(-totals.roundOff)}` : formatCurrency(totals.roundOff)} />}
      <div className="!mt-3 flex items-baseline justify-between gap-4 border-t border-line pt-3">
        <dt className="font-medium">Total</dt>
        <dd className="text-2xl font-semibold tabular-nums tracking-[-0.02em]">{formatCurrency(totals.grandTotal)}</dd>
      </div>
    </dl>
  );
}

/** GST on or off, and which kind. Turning it off keeps each line's rate, so turning it back on restores them. */
export function GstControls({
  enabled,
  onEnabledChange,
  type,
  onTypeChange,
  hint,
}: {
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  type: GstType;
  onTypeChange: (type: GstType) => void;
  hint?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line px-4 py-3.5 sm:px-5">
      <Switch checked={enabled} onChange={onEnabledChange} label="Apply GST" />
      <Segmented
        label="GST type"
        hideLabel
        value={type}
        onChange={onTypeChange}
        className="w-full sm:w-auto sm:min-w-[19rem]"
        options={[
          { value: 'INTRA_STATE', label: 'CGST + SGST', disabled: !enabled },
          { value: 'INTER_STATE', label: 'IGST, other state', disabled: !enabled },
        ]}
      />
      {hint && enabled && <p className="w-full text-13 text-ink-2">{hint}</p>}
    </div>
  );
}

/** Every way to pay in one tap. */
export function PaymentModes({ value, onChange, label = 'Payment mode' }: { value: PaymentMode; onChange: (mode: PaymentMode) => void; label?: string }) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-13 font-medium text-ink">{label}</legend>
      <div className="grid grid-cols-3 gap-1.5">
        {PAYMENT_MODES.map((mode) => (
          <label key={mode.value} className="relative cursor-pointer">
            <input type="radio" name={name} value={mode.value} checked={value === mode.value} onChange={() => onChange(mode.value)} className="peer sr-only" />
            <span
              className={cn(
                'flex h-10 items-center justify-center whitespace-nowrap rounded border border-line-strong px-1 text-13 font-medium text-ink-2 transition-colors sm:h-9',
                'hover:border-ink/40 hover:text-ink peer-checked:border-primary peer-checked:bg-primary peer-checked:text-on-primary',
                'peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[rgb(var(--ring))]',
              )}
            >
              {mode.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The total and the main button, kept in reach on phones and small laptops until the real ones scroll into view. */
export function SaveBar({ total, count, action, until }: { total: number; count: number; action: ReactNode; until: RefObject<HTMLElement> }) {
  const [reached, setReached] = useState(false);
  useEffect(() => {
    if (!until.current) return;
    const observer = new IntersectionObserver(([entry]) => setReached(entry.isIntersecting));
    observer.observe(until.current);
    return () => observer.disconnect();
  }, [until]);
  if (!count || reached) return null;
  return (
    <div className="no-print safe-bottom fixed inset-x-0 bottom-0 z-30 animate-fade border-t border-line bg-surface lg:left-60 min-[1360px]:hidden">
      <div className="mx-auto flex max-w-page items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <div className="min-w-0">
          <p className="text-xs text-ink-3">{plural(count, 'line')}</p>
          <p className="truncate text-lg font-semibold tabular-nums tracking-[-0.01em]">{formatCurrency(total)}</p>
        </div>
        {action}
      </div>
    </div>
  );
}
