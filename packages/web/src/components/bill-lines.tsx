'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Camera, ChevronDown, Minus, PackagePlus, Plus, ReceiptText, Search, X } from 'lucide-react';
import { BarcodeCamera } from './barcode-camera';
import { Combobox } from './combobox';
import { Button, ButtonLink, Card, CardHeader, CardTitle, EmptyState, NumberField, Select } from './ui';
import { beep, prepareBeep } from '@/lib/beep';
import { gstRateOptions } from '@/lib/constants';
import { getErrorMessage } from '@/lib/errors';
import { useDebouncedValue } from '@/lib/hooks';
import { useCan } from '@/lib/permissions';
import { itemService } from '@/lib/services';
import { asNumber, cn, formatCurrency, formatNumber, getId, plural, round, type BillLine, type BillTotals } from '@/lib/utils';
import type { Item } from '@/lib/types';

type Mode = 'sale' | 'purchase';

/** Adds an item, or one more of it when it is already on the bill. */
export function addItemLine(lines: BillLine[], item: Item, mode: Mode): BillLine[] {
  const itemId = getId(item);
  const at = lines.findIndex((line) => line.itemId === itemId && !line.custom);
  if (at >= 0) return lines.map((line, index) => (index === at ? { ...line, quantity: round(line.quantity + 1, 3) } : line));
  return [
    ...lines,
    {
      itemId,
      name: item.name,
      hsnCode: item.hsnCode || '',
      unit: item.unit || 'PCS',
      quantity: 1,
      rate: asNumber(mode === 'sale' ? item.sellingPrice : item.purchasePrice),
      discount: 0,
      gstRate: asNumber(item.gstRate),
      stock: asNumber(item.stock),
    },
  ];
}

/** What stops a line from being saved, in words. */
export function lineProblem(line: BillLine, limitStock: boolean) {
  if (!(line.quantity > 0)) return 'Enter a quantity';
  if (line.rate < 0) return 'The rate cannot be negative';
  if (line.discount < 0) return 'The discount cannot be negative';
  if (line.discount > round(line.quantity * line.rate)) return 'The discount is more than this line';
  if (limitStock && line.stock !== undefined && line.quantity > line.stock) {
    return line.stock > 0 ? `Only ${formatNumber(line.stock)} ${line.unit} in stock` : 'Out of stock';
  }
  return '';
}

/** Finds items by name or code. A barcode scanner types and presses Enter faster than the list loads, so that goes straight to the item. */
function ItemPicker({ mode, onAdd, onCustom }: { mode: Mode; onAdd: (item: Item) => void; onCustom?: (name: string) => void }) {
  const can = useCan();
  const fieldRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [camera, setCamera] = useState(false);
  const [problem, setProblem] = useState('');
  const typed = text.trim();
  const search = useDebouncedValue(typed);
  const query = useQuery({
    queryKey: ['items', 'picker', search],
    queryFn: () => itemService.list({ limit: 20, status: 'ACTIVE', search: search || undefined }),
    enabled: open,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
  const items = query.data?.items || [];
  const settled = search === typed && !!query.data && !query.isPlaceholderData;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'F2' || document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      fieldRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const looksLikeCode = (value: string) => /^\S*\d{4,}\S*$/.test(value);
  const addByCode = async (code: string) => {
    setProblem('');
    // Emptied before the answer comes back, because a scanner may already be sending the next code.
    if (looksLikeCode(code)) setText('');
    try {
      const item = await itemService.findByBarcode(code);
      if (item?.status === 'ACTIVE') {
        beep();
        onAdd(item);
        setText((current) => (current.trim() === code ? '' : current));
      } else if (looksLikeCode(code)) {
        setProblem(`No item has the barcode ${code}.`);
      }
    } catch (error) {
      setProblem(getErrorMessage(error));
    }
  };

  return (
    <div className="space-y-3 p-4 sm:p-5">
      <div className="flex items-start gap-2">
        <Combobox
          inputRef={fieldRef}
          ariaLabel="Search or scan an item"
          placeholder="Search or scan an item"
          listTestId="inventory-results"
          text={text}
          onTextChange={(value) => {
            setText(value);
            setProblem('');
          }}
          onOpenChange={setOpen}
          loading={query.isFetching}
          stale={!settled}
          error={problem || undefined}
          leftIcon={<Search className="h-4 w-4" />}
          rightElement={
            text ? (
              <button type="button" onClick={() => setText('')} aria-label="Clear search" className="rounded p-1.5 text-ink-3 transition-colors hover:text-ink">
                <X className="h-4 w-4" />
              </button>
            ) : (
              <kbd className="mr-1.5 hidden rounded-sm border border-line-strong px-1.5 py-0.5 font-sans text-2xs text-ink-3 lg:block">F2</kbd>
            )
          }
          onEnter={() => {
            if (!typed || (settled && items.length > 0)) return;
            void addByCode(typed);
            return looksLikeCode(typed) ? 'close' : 'keep';
          }}
          options={items.map((item) => ({
            key: getId(item),
            onSelect: () => {
              onAdd(item);
              setText('');
              setProblem('');
            },
            content: (
              <span className="flex items-start justify-between gap-4">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{item.name}</span>
                  <span className="block truncate text-13 text-ink-3">
                    {item.sku && `${item.sku} · `}
                    {asNumber(item.stock) > 0 ? `${formatNumber(item.stock)} ${item.unit} in stock` : <span className="text-warning">Out of stock</span>}
                  </span>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="block">{formatCurrency(mode === 'sale' ? item.sellingPrice : item.purchasePrice)}</span>
                  <span className="block text-13 text-ink-3">{asNumber(item.gstRate)}% GST</span>
                </span>
              </span>
            ),
          }))}
          empty={
            query.isError ? (
              'Items could not be loaded. Check your connection.'
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>No item matches “{typed}”</span>
                <span className="flex gap-2">
                  {onCustom && (
                    <Button size="sm" variant="secondary" onClick={() => onCustom(typed)}>
                      Add as custom item
                    </Button>
                  )}
                  {can.manage && (
                    <ButtonLink size="sm" variant="secondary" href="/items/new">
                      Create item
                    </ButtonLink>
                  )}
                </span>
              </div>
            )
          }
        />
        <Button
          variant="secondary"
          size="icon"
          aria-label={camera ? 'Close camera' : 'Scan with camera'}
          aria-pressed={camera}
          onClick={() => {
            prepareBeep();
            setCamera((on) => !on);
          }}
        >
          <Camera className="h-4 w-4" />
        </Button>
      </div>
      {camera && <BarcodeCamera onCode={(code) => void addByCode(code)} onClose={() => setCamera(false)} />}
    </div>
  );
}

const COLUMNS = 'md:grid-cols-[minmax(0,1fr)_4.75rem_6.5rem_5rem_4.75rem_6.75rem_1.75rem]';

function LineRow({
  line,
  amount,
  gstEnabled,
  problem,
  onChange,
  onRemove,
}: {
  line: BillLine;
  amount: number;
  gstEnabled: boolean;
  problem: string;
  onChange: (patch: Partial<BillLine>) => void;
  onRemove: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const stockProblem = / stock$/.test(problem);
  const meta = [
    line.custom && 'Custom',
    line.hsnCode && `HSN ${line.hsnCode}`,
    line.stock === undefined ? line.unit : !stockProblem && `${formatNumber(line.stock)} ${line.unit} in stock`,
  ]
    .filter(Boolean)
    .join(' · ');
  const step = (by: number) => onChange({ quantity: Math.max(1, round(line.quantity + by, 3)) });
  const stepButton = 'flex h-full w-10 shrink-0 items-center justify-center text-ink-2 transition-colors hover:bg-hover hover:text-ink md:hidden';
  const badQuantity = !(line.quantity > 0) || stockProblem;

  return (
    <li className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-4 md:gap-x-2.5 md:px-5 md:py-3', COLUMNS)}>
      <div className="row-start-1 min-w-0 md:row-start-auto">
        <p className="text-sm font-medium">{line.name}</p>
        {meta && <p className="truncate text-13 text-ink-3">{meta}</p>}
        {problem && <p className="text-13 font-medium text-danger">{problem}</p>}
      </div>

      <div className="row-start-2 flex h-11 w-fit items-center overflow-hidden rounded border border-field md:row-start-auto md:block md:h-auto md:w-auto md:overflow-visible md:border-0">
        <button type="button" aria-label={`Decrease quantity for ${line.name}`} onClick={() => step(-1)} className={stepButton}>
          <Minus className="h-4 w-4" />
        </button>
        <NumberField
          value={line.quantity}
          onChange={(quantity) => onChange({ quantity })}
          aria-label={`Quantity for ${line.name}`}
          aria-invalid={badQuantity || undefined}
          containerClassName="!w-16 md:!w-full"
          className="!h-full !border-0 !px-1 text-center focus:!shadow-none md:!h-9 md:!border md:!px-2 md:text-right md:focus:!shadow-[0_0_0_1px_rgb(var(--ring))]"
        />
        <button type="button" aria-label={`Increase quantity for ${line.name}`} onClick={() => step(1)} className={stepButton}>
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((open) => !open)}
        className="col-span-full row-start-3 -my-1 flex min-h-8 items-center gap-1.5 text-left text-13 text-ink-2 md:hidden"
      >
        <span className="min-w-0 truncate">
          {formatCurrency(line.rate)} / {line.unit}
          {line.discount > 0 && ` · ${formatCurrency(line.discount)} off`}
          {gstEnabled && ` · ${line.gstRate}% GST`}
        </span>
        <span className="sr-only">Change rate, discount or GST</span>
        <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 transition-transform', expanded && 'rotate-180')} aria-hidden="true" />
      </button>

      <div className={cn('col-span-full row-start-4 grid-cols-3 gap-2.5 md:contents', expanded ? 'grid' : 'hidden')}>
        <LineField label="Rate">
          <NumberField money value={line.rate} onChange={(rate) => onChange({ rate })} aria-label={`Rate for ${line.name}`} className="md:!h-9 md:!pr-2 md:text-right" />
        </LineField>
        <LineField label="Discount">
          <NumberField
            money
            value={line.discount}
            onChange={(discount) => onChange({ discount })}
            aria-label={`Discount for ${line.name}`}
            aria-invalid={/discount/.test(problem) || undefined}
            className="md:!h-9 md:!pr-2 md:text-right"
          />
        </LineField>
        <LineField label="GST">
          <Select
            value={gstEnabled ? line.gstRate : ''}
            disabled={!gstEnabled}
            onChange={(event) => onChange({ gstRate: asNumber(event.target.value) })}
            aria-label={`GST for ${line.name}`}
            options={gstEnabled ? gstRateOptions(line.gstRate) : [{ value: '', label: 'None' }]}
            className="md:!h-9 md:!pl-2 md:!pr-7"
          />
        </LineField>
      </div>

      <p className="col-start-2 row-start-2 text-right text-sm font-medium tabular-nums md:col-start-auto md:row-start-auto">{formatCurrency(amount)}</p>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${line.name}`}
        className="col-start-2 row-start-1 -mr-2 -mt-1 flex h-9 w-9 items-center justify-center self-start justify-self-end rounded text-ink-3 transition-colors hover:bg-hover hover:text-danger md:col-start-auto md:row-start-auto md:m-0 md:h-7 md:w-7 md:self-center"
      >
        <X className="h-4 w-4" />
      </button>
    </li>
  );
}

function LineField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-xs text-ink-3 md:hidden" aria-hidden="true">
        {label}
      </p>
      {children}
    </div>
  );
}

/** The items on a bill or an order: search, scan, then change quantity, rate, discount and GST in place. */
export function BillLines({
  mode,
  lines,
  setLines,
  totals,
  gstEnabled,
  limitStock = false,
  onCustom,
  error,
  document = 'bill',
}: {
  mode: Mode;
  lines: BillLine[];
  setLines: (update: (lines: BillLine[]) => BillLine[]) => void;
  totals: BillTotals;
  gstEnabled: boolean;
  /** Point out lines that ask for more than there is. */
  limitStock?: boolean;
  /** Opens the dialog for something that isn't in the catalogue. */
  onCustom?: (name: string) => void;
  error?: string;
  document?: 'bill' | 'order';
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-baseline gap-2.5">
          <CardTitle>Items</CardTitle>
          {lines.length > 0 && <span className="text-13 text-ink-3">{plural(lines.length, 'line')}</span>}
        </div>
        {onCustom && (
          <Button size="sm" variant="secondary" onClick={() => onCustom('')} leftIcon={<PackagePlus className="h-4 w-4" />}>
            Custom item
          </Button>
        )}
      </CardHeader>
      <ItemPicker mode={mode} onAdd={(item) => setLines((current) => addItemLine(current, item, mode))} onCustom={onCustom} />
      {error && (
        <p role="alert" className="px-4 pb-4 text-13 text-danger sm:px-5">
          {error}
        </p>
      )}
      {lines.length ? (
        <>
          <div aria-hidden="true" className={cn('hidden gap-x-2.5 border-t border-line px-5 py-2 text-2xs font-medium uppercase tracking-caps text-ink-3 md:grid', COLUMNS)}>
            <span>Item</span>
            <span className="text-right">Qty</span>
            <span className="text-right">Rate</span>
            <span className="text-right">Discount</span>
            <span>GST</span>
            <span className="text-right">Amount</span>
            <span />
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {lines.map((line, index) => (
              <LineRow
                key={`${line.itemId}-${index}`}
                line={line}
                amount={totals.lines[index]?.amount || 0}
                gstEnabled={gstEnabled}
                problem={lineProblem(line, limitStock)}
                onChange={(patch) => setLines((current) => current.map((entry, at) => (at === index ? { ...entry, ...patch } : entry)))}
                onRemove={() => setLines((current) => current.filter((_, at) => at !== index))}
              />
            ))}
          </ul>
        </>
      ) : (
        <div className="border-t border-line">
          <EmptyState icon={<ReceiptText />} title={`Your ${document} is empty`} description="Search for an item above, or scan its barcode." compact />
        </div>
      )}
    </Card>
  );
}
