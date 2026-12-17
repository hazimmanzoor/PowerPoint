'use client';

import React, {
  ButtonHTMLAttributes,
  forwardRef,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { buttonClass, type ButtonSize, type ButtonVariant } from './button-class';
import { cn } from '@/lib/utils';

/* ---------------------------------------------------------------- Buttons */

export { buttonClass };

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'primary', size = 'md', loading, leftIcon, rightIcon, children, disabled, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass(variant, size, className)}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </button>
  );
});

export function ButtonLink({
  href,
  variant,
  size,
  leftIcon,
  rightIcon,
  className,
  children,
  ...props
}: React.ComponentProps<typeof Link> & Pick<ButtonProps, 'variant' | 'size' | 'leftIcon' | 'rightIcon'>) {
  return (
    <Link href={href} className={buttonClass(variant, size, className as string)} {...props}>
      {leftIcon}
      {children}
      {rightIcon}
    </Link>
  );
}

/* ----------------------------------------------------------------- Fields */

interface FieldBase {
  label?: string;
  error?: string;
  hint?: ReactNode;
  containerClassName?: string;
  required?: boolean;
}

function Field({ id, label, required, error, hint, containerClassName, children }: FieldBase & { id: string; children: ReactNode }) {
  return (
    <div className={cn('min-w-0 w-full', containerClassName)}>
      {label && (
        <label
          htmlFor={id}
          className={cn('mb-1.5 block text-13 font-medium text-ink', required && "after:ml-0.5 after:text-danger after:content-['*']")}
        >
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 flex items-start gap-1.5 text-13 text-danger">
          <AlertCircle className="mt-[3px] h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1.5 text-xs leading-5 text-ink-3">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
const describedBy = (id: string, error?: string, hint?: ReactNode) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);

export interface InputProps extends InputHTMLAttributes<HTMLInputElement>, FieldBase {
  leftIcon?: ReactNode;
  rightElement?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, containerClassName, className, leftIcon, rightElement, required, id, type, onWheel, ...props },
  ref,
) {
  const generated = useId();
  const inputId = id || generated;
  return (
    <Field id={inputId} label={label} required={required} error={error} hint={hint} containerClassName={containerClassName}>
      <div className="relative">
        {leftIcon && (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-ink-3" aria-hidden="true">
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          type={type}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(inputId, error, hint)}
          // Scrolling over a focused number field would otherwise change the amount.
          onWheel={onWheel ?? (type === 'number' ? (event) => event.currentTarget.blur() : undefined)}
          inputMode={type === 'number' ? 'decimal' : undefined}
          className={cn('control h-10 px-3', leftIcon && 'pl-9', rightElement && 'pr-10', className)}
          {...props}
        />
        {rightElement && <span className="absolute inset-y-0 right-1.5 flex items-center">{rightElement}</span>}
      </div>
    </Field>
  );
});

type NumberFieldProps = Omit<InputProps, 'type' | 'value' | 'onChange'> & { value: number; onChange: (value: number) => void; money?: boolean };
/**
 * A number typed by hand. The text stays as typed, so clearing the field doesn't put a zero in the way.
 * Zero shows as an empty field.
 */
export const NumberField = forwardRef<HTMLInputElement, NumberFieldProps>(function NumberField({ value, onChange, money = false, className, ...props }, ref) {
  const [text, setText] = useState(value ? String(value) : '');
  // Follows changes made elsewhere, such as scanning the same item twice.
  useEffect(() => setText((current) => (Number(current || 0) === value ? current : value ? String(value) : '')), [value]);
  return (
    <Input
      ref={ref}
      type="number"
      min="0"
      step="any"
      placeholder="0"
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        onChange(Number(event.target.value) || 0);
      }}
      leftIcon={money ? '₹' : undefined}
      className={cn('tabular-nums', money && '!pl-7', className)}
      {...props}
    />
  );
});

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement>, FieldBase {
  options?: Array<{ value: string | number; label: string; disabled?: boolean }>;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, error, hint, containerClassName, className, options, children, required, id, ...props },
  ref,
) {
  const generated = useId();
  const selectId = id || generated;
  return (
    <Field id={selectId} label={label} required={required} error={error} hint={hint} containerClassName={containerClassName}>
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(selectId, error, hint)}
          className={cn('control h-10 appearance-none truncate pl-3 pr-9', className)}
          {...props}
        >
          {options?.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
      </div>
    </Field>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, FieldBase {}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, error, hint, containerClassName, className, required, id, rows = 3, ...props },
  ref,
) {
  const generated = useId();
  const inputId = id || generated;
  return (
    <Field id={inputId} label={label} required={required} error={error} hint={hint} containerClassName={containerClassName}>
      <textarea
        ref={ref}
        id={inputId}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(inputId, error, hint)}
        className={cn('control resize-y px-3 py-2.5', className)}
        {...props}
      />
    </Field>
  );
});

export function Checkbox({ label, hideLabel = false, className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string; hideLabel?: boolean }) {
  return (
    <label className={cn('inline-flex cursor-pointer items-center gap-2.5 text-sm text-ink', props.disabled && 'cursor-not-allowed opacity-60', className)}>
      <input type="checkbox" className="h-4 w-4 shrink-0 cursor-[inherit] rounded-sm" {...props} aria-label={hideLabel ? label : undefined} />
      {!hideLabel && label}
    </label>
  );
}

/** A short set of choices shown side by side. Built on radio buttons, so arrow keys work. */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  hideLabel = false,
  size = 'md',
  className,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: ReactNode; disabled?: boolean }>;
  hideLabel?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={cn('min-w-0', className)}>
      <legend className={hideLabel ? 'sr-only' : 'mb-1.5 text-13 font-medium text-ink'}>{label}</legend>
      <div className="flex rounded border border-line-strong bg-surface p-0.5">
        {options.map((option) => (
          // Equal parts in a form. In a toolbar, without a label, each is as wide as its words.
          <label key={option.value} className={cn('relative min-w-0', hideLabel ? 'flex-auto' : 'flex-1', option.disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer')}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              className="peer sr-only"
            />
            <span
              className={cn(
                'flex items-center justify-center truncate rounded-sm px-3 text-13 font-medium text-ink-2 transition-colors',
                'hover:text-ink peer-checked:bg-primary peer-checked:text-on-primary',
                'peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[rgb(var(--ring))]',
                size === 'sm' ? 'h-7' : 'h-9 sm:h-8',
              )}
            >
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className={cn('flex items-center gap-3', disabled && 'opacity-60')}>
      <button
        type="button"
        id={id}
        role="switch"
        aria-checked={checked}
        aria-label={label}
        aria-describedby={description ? `${id}-description` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-10 shrink-0 rounded-full border transition-colors duration-150',
          checked ? 'border-primary bg-primary' : 'border-field bg-sunken',
        )}
      >
        <span
          className={cn(
            'absolute left-[3px] top-[3px] h-4 w-4 rounded-full transition-transform duration-150 ease-out',
            checked ? 'translate-x-4 bg-on-primary' : 'bg-ink-3',
          )}
        />
      </button>
      <label htmlFor={id} className={cn('min-w-0', !disabled && 'cursor-pointer')}>
        <span className="block text-sm font-medium text-ink">{label}</span>
        {description && (
          <span id={`${id}-description`} className="block text-13 text-ink-3">
            {description}
          </span>
        )}
      </label>
    </div>
  );
}

/* ---------------------------------------------------------------- Surfaces */

export function Card({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('panel', className)} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('flex min-h-14 items-center justify-between gap-4 border-b border-line px-4 py-2.5 sm:px-5', className)} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ className, children, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2 className={cn('text-15 font-semibold tracking-[-0.005em] text-ink', className)} {...props}>
      {children}
    </h2>
  );
}

export function CardContent({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('p-4 sm:p-5', className)} {...props}>
      {children}
    </div>
  );
}

/** Figures in one block, separated by hairlines. */
export function StatGrid({ children, className, columns = 4 }: { children: ReactNode; className?: string; columns?: 2 | 3 | 4 | 5 }) {
  const layout = {
    2: 'sm:grid-cols-2',
    3: 'sm:grid-cols-3',
    4: 'grid-cols-2 xl:grid-cols-4',
    5: 'grid-cols-2 [&>:last-child]:col-span-2 xl:grid-cols-5 xl:[&>:last-child]:col-span-1',
  }[columns];
  return <dl className={cn('grid gap-px overflow-hidden rounded-md border border-line bg-line', layout, className)}>{children}</dl>;
}

export function Stat({
  label,
  value,
  caption,
  tone,
  loading = false,
  href,
  className,
}: {
  label: string;
  value: ReactNode;
  caption?: ReactNode;
  tone?: 'success' | 'warning' | 'danger';
  loading?: boolean;
  href?: string;
  className?: string;
}) {
  const color = tone ? { success: 'text-success', warning: 'text-warning', danger: 'text-danger' }[tone] : 'text-ink';
  return (
    <div className={cn('relative min-w-0 bg-surface p-4 sm:p-5', href && 'transition-colors hover:bg-hover', className)}>
      <dt className="text-13 text-ink-2">
        {href ? (
          <Link href={href} className="after:absolute after:inset-0">
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className="mt-2">
        {loading ? (
          <Skeleton className="h-7 w-28" />
        ) : (
          // Crores are set smaller on phones, to keep the amount on one line.
          <span className={cn('block font-semibold tracking-[-0.02em] sm:text-2xl', typeof value === 'string' && value.length > 13 ? 'text-base' : 'text-xl max-[359px]:text-base', color)}>{value}</span>
        )}
        {caption && <span className="mt-1 block text-xs text-ink-3">{loading ? ' ' : caption}</span>}
      </dd>
    </div>
  );
}

/** A label and value pair, used for record details. */
export function Detail({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="mt-0.5 text-sm text-ink">{children || '—'}</dd>
    </div>
  );
}

export type BadgeVariant = 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
const BADGE_VARIANTS: Record<BadgeVariant, string> = {
  default: 'bg-sunken text-ink-2',
  primary: 'bg-accent-soft text-accent',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
};
export function Badge({ children, variant = 'default', className, dot = false }: { children: ReactNode; variant?: BadgeVariant; className?: string; dot?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm px-2 py-0.5 text-xs font-medium', BADGE_VARIANTS[variant], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}

export function Alert({
  children,
  title,
  variant = 'info',
  className,
  onClose,
  action,
}: {
  children?: ReactNode;
  title?: string;
  variant?: 'info' | 'success' | 'warning' | 'danger';
  className?: string;
  onClose?: () => void;
  action?: ReactNode;
}) {
  const { style, Icon } = {
    info: { style: 'bg-info-soft text-info', Icon: Info },
    success: { style: 'bg-success-soft text-success', Icon: CheckCircle2 },
    warning: { style: 'bg-warning-soft text-warning', Icon: AlertTriangle },
    danger: { style: 'bg-danger-soft text-danger', Icon: AlertCircle },
  }[variant];
  return (
    <div role={variant === 'danger' ? 'alert' : 'status'} className={cn('flex items-start gap-3 rounded p-3.5 text-sm', style, className)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-ink">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && 'mt-0.5 text-ink-2')}>{children}</div>}
      </div>
      {action}
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Dismiss" className="-m-1 rounded p-1 text-ink-2 transition-colors hover:text-ink">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} aria-hidden="true" />;
}

export function EmptyState({
  icon,
  title = 'Nothing here yet',
  description,
  action,
  compact = false,
}: {
  icon?: ReactNode;
  title?: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cn('flex flex-col items-center px-5 text-center', compact ? 'py-10' : 'py-16')}>
      {icon && <div className="mb-4 text-ink-3 [&>svg]:h-6 [&>svg]:w-6 [&>svg]:stroke-[1.5]">{icon}</div>}
      <h3 className="text-15 font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1 max-w-sm whitespace-normal text-sm text-ink-3">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------- Table */

export interface TableColumn<T> {
  key: string;
  header: string;
  cell: (row: T, index: number) => ReactNode;
  align?: 'left' | 'right';
  className?: string;
  /** Takes the width the other columns leave over and shortens long text, so figures are never pushed out of view. */
  fill?: boolean;
  /** Left out on narrower desktops. The record's own page always shows it. */
  hideBelow?: 'lg' | 'xl' | '2xl';
  /**
   * How phones show the column: the heading of the card, the figure beside it, a line of detail, or not at all.
   * The first column is the heading and a column without a header is the menu.
   */
  mobile?: 'title' | 'value' | 'detail' | 'hidden';
}

const HIDE_BELOW = { lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell', '2xl': 'hidden 2xl:table-cell' };
/** Clicks on a control inside a row belong to that control. */
const fromControl = (event: React.MouseEvent) => !!(event.target as HTMLElement).closest('a,button,input,select,label,[role="menu"]');

export function Table<T>({
  columns,
  data,
  keyExtractor,
  loading = false,
  refreshing = false,
  empty,
  onRowClick,
  skeletonRows = 6,
  selectedKeys,
  onSelectionChange,
  rowLabel,
  caption,
  footer,
  rowClassName,
}: {
  columns: TableColumn<T>[];
  data: T[];
  keyExtractor: (row: T) => string;
  loading?: boolean;
  /** New rows are on the way. The old ones stay in view, dimmed, so the page doesn't jump. */
  refreshing?: boolean;
  empty?: ReactNode;
  onRowClick?: (row: T) => void;
  skeletonRows?: number;
  selectedKeys?: string[];
  onSelectionChange?: (keys: string[]) => void;
  /** Names a row for screen readers when it can be selected. */
  rowLabel?: (row: T) => string;
  caption?: string;
  /** Totals for the desktop table, as table rows. */
  footer?: ReactNode;
  rowClassName?: (row: T) => string | undefined;
}) {
  const [selecting, setSelecting] = useState(false);
  const selectable = !!selectedKeys && !!onSelectionChange;
  const pageKeys = data.map(keyExtractor);
  const selectedOnPage = pageKeys.filter((key) => selectedKeys?.includes(key));
  const allSelected = pageKeys.length > 0 && selectedOnPage.length === pageKeys.length;
  const toggleAll = () =>
    onSelectionChange?.(allSelected ? selectedKeys!.filter((key) => !pageKeys.includes(key)) : [...new Set([...selectedKeys!, ...pageKeys])]);
  const toggle = (key: string) =>
    onSelectionChange?.(selectedKeys!.includes(key) ? selectedKeys!.filter((value) => value !== key) : [...selectedKeys!, key]);
  const labelFor = (row: T) => rowLabel?.(row) || 'row';

  const menuColumns = columns.filter((column) => !column.header && column.mobile !== 'hidden');
  const titleColumn = columns.find((column) => column.mobile === 'title') || columns[0];
  const valueColumns = columns.filter((column) => column.mobile === 'value');
  const detailColumns = columns.filter(
    (column) => column !== titleColumn && !valueColumns.includes(column) && !menuColumns.includes(column) && column.mobile !== 'hidden',
  );

  return (
    <div className={cn('w-full transition-opacity duration-150', refreshing && !loading && 'opacity-60')} aria-busy={loading || refreshing || undefined}>
      {/* Phones: one card per record */}
      <div className="md:hidden">
        {selectable && data.length > 0 && (
          <div className="flex items-center justify-between border-b border-line px-4 py-2 text-13 text-ink-3">
            <span>{selecting ? `${selectedOnPage.length} selected` : `${data.length} on this page`}</span>
            <div className="flex gap-1">
              {selecting && (
                <Button size="sm" variant="ghost" onClick={toggleAll}>
                  {allSelected ? 'Clear' : 'Select all'}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  if (selecting) onSelectionChange?.([]);
                  setSelecting((value) => !value);
                }}
              >
                {selecting ? 'Done' : 'Select'}
              </Button>
            </div>
          </div>
        )}
        {loading ? (
          <div className="divide-y divide-line">
            {Array.from({ length: Math.min(skeletonRows, 5) }).map((_, index) => (
              <div key={index} className="space-y-3 p-4">
                <div className="flex justify-between gap-8">
                  <Skeleton className="h-4 w-2/5" />
                  <Skeleton className="h-4 w-20" />
                </div>
                <Skeleton className="h-3 w-3/5" />
              </div>
            ))}
          </div>
        ) : data.length ? (
          <ul className="divide-y divide-line">
            {data.map((row, index) => {
              const key = keyExtractor(row);
              return (
                <li
                  key={key}
                  onClick={onRowClick ? (event) => !fromControl(event) && onRowClick(row) : undefined}
                  className={cn('flex gap-3 p-4', onRowClick && 'cursor-pointer active:bg-hover', selectedKeys?.includes(key) && 'bg-accent-soft', rowClassName?.(row))}
                >
                  {selectable && selecting && (
                    <Checkbox label={`Select ${labelFor(row)}`} hideLabel checked={selectedKeys!.includes(key)} onChange={() => toggle(key)} className="h-6 self-start" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">{titleColumn.cell(row, index)}</div>
                      {valueColumns.length > 0 && (
                        <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                          {valueColumns.map((column) => (
                            <div key={column.key} className="tabular-nums">
                              {column.cell(row, index)}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    {detailColumns.length > 0 && (
                      <dl className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-13">
                        {detailColumns.map((column) => (
                          <div key={column.key} className="flex min-w-0 items-baseline gap-1.5">
                            <dt className="shrink-0 text-ink-3">{column.header}</dt>
                            <dd className="min-w-0 text-ink-2">{column.cell(row, index)}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                  {menuColumns.length > 0 && (
                    <div className="-mr-2 -mt-2 flex shrink-0 items-start">
                      {menuColumns.map((column) => (
                        <React.Fragment key={column.key}>{column.cell(row, index)}</React.Fragment>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          empty || <EmptyState compact />
        )}
      </div>

      {/* Everything wider: a real table. Relative, so its hidden labels scroll with it instead of widening the page. */}
      <div className="relative hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="border-b border-line">
              {selectable && (
                <th scope="col" className="w-10 py-2.5 pl-5 pr-0">
                  <Checkbox label="Select all rows on this page" hideLabel checked={allSelected} disabled={!data.length} onChange={toggleAll} className="!flex" />
                </th>
              )}
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={cn(
                    'whitespace-nowrap px-3 py-2.5 text-2xs font-medium uppercase tracking-caps text-ink-3 first:pl-5 last:pr-5',
                    column.align === 'right' && 'text-right',
                    column.fill && 'w-full',
                    column.hideBelow && HIDE_BELOW[column.hideBelow],
                  )}
                >
                  {column.header || <span className="sr-only">Actions</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {loading ? (
              Array.from({ length: skeletonRows }).map((_, row) => (
                <tr key={row}>
                  {selectable && <td className="w-10" />}
                  {columns.map((column, index) => (
                    <td key={column.key} className={cn('px-3 py-4 first:pl-5 last:pr-5', column.hideBelow && HIDE_BELOW[column.hideBelow])}>
                      {column.header && <Skeleton className={cn('h-4', index === 0 ? 'w-32' : 'w-16', column.align === 'right' && 'ml-auto')} />}
                    </td>
                  ))}
                </tr>
              ))
            ) : data.length ? (
              data.map((row, index) => {
                const key = keyExtractor(row);
                const selected = selectedKeys?.includes(key);
                return (
                  <tr
                    key={key}
                    onClick={onRowClick ? (event) => !fromControl(event) && onRowClick(row) : undefined}
                    className={cn('transition-colors duration-100', selected ? 'bg-accent-soft' : 'hover:bg-hover', onRowClick && 'cursor-pointer', rowClassName?.(row))}
                  >
                    {selectable && (
                      <td className="w-10 py-3 pl-5 pr-0 align-middle">
                        <Checkbox label={`Select ${labelFor(row)}`} hideLabel checked={!!selected} onChange={() => toggle(key)} className="!flex" />
                      </td>
                    )}
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={cn(
                          'px-3 py-3 align-middle first:pl-5 last:pr-5',
                          column.align === 'right' ? 'whitespace-nowrap text-right tabular-nums' : column.header && 'truncate',
                          column.fill ? 'w-full max-w-0' : 'max-w-60',
                          column.hideBelow && HIDE_BELOW[column.hideBelow],
                          column.className,
                        )}
                      >
                        {column.cell(row, index)}
                      </td>
                    ))}
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={columns.length + (selectable ? 1 : 0)}>{empty || <EmptyState compact />}</td>
              </tr>
            )}
          </tbody>
          {footer && data.length > 0 && !loading && <tfoot className="border-t border-line-strong font-semibold tabular-nums">{footer}</tfoot>}
        </table>
      </div>
    </div>
  );
}

export function BulkActionBar({ count, onClear, children }: { count: number; onClear: () => void; children: ReactNode }) {
  if (!count) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-accent-soft px-4 py-2.5 sm:px-5">
      <p className="text-sm font-medium text-ink">{count} selected</p>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        <Button size="sm" variant="ghost" onClick={onClear}>
          Clear
        </Button>
      </div>
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  total,
  limit = 20,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  limit?: number;
  onPageChange: (page: number) => void;
}) {
  if (!total) return null;
  const first = Math.max(1, Math.min(page - 2, totalPages - 4));
  const pages = Array.from({ length: Math.min(5, totalPages) }, (_, index) => first + index);
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
      <p className="text-13 tabular-nums text-ink-3">
        {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}
      </p>
      {totalPages > 1 && (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="!h-9 !w-9 sm:!h-8 sm:!w-8" disabled={page <= 1} onClick={() => onPageChange(page - 1)} aria-label="Previous page">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          {pages.map((number) => (
            <button
              key={number}
              type="button"
              aria-label={`Page ${number}`}
              aria-current={number === page ? 'page' : undefined}
              onClick={() => onPageChange(number)}
              className={cn(
                'hidden h-8 min-w-8 rounded px-2 text-13 tabular-nums transition-colors sm:block',
                number === page ? 'bg-primary font-medium text-on-primary' : 'text-ink-2 hover:bg-hover hover:text-ink',
              )}
            >
              {number}
            </button>
          ))}
          <Button variant="ghost" size="icon" className="!h-9 !w-9 sm:!h-8 sm:!w-8" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} aria-label="Next page">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </nav>
  );
}

/* ---------------------------------------------------------------- Overlays */

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Open dialogs, oldest first. Only the one on top reacts to Escape and Tab. */
const dialogStack: symbol[] = [];

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  hideHeader = false,
  align = 'center',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  hideHeader?: boolean;
  align?: 'center' | 'top';
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [portalReady, setPortalReady] = useState(false);
  const titleId = useId();
  const descriptionId = useId();
  useEffect(() => setPortalReady(true), []);

  useEffect(() => {
    if (!open) return;
    const token = Symbol('dialog');
    dialogStack.push(token);
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => {
      const dialog = dialogRef.current;
      if (!dialog || dialog.contains(document.activeElement)) return;
      (dialog.querySelector<HTMLElement>('[autofocus], [data-autofocus]') || dialog).focus();
    });
    const listener = (event: KeyboardEvent) => {
      if (dialogStack.at(-1) !== token) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((element) => element.offsetParent !== null);
      if (!focusable.length) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', listener);
    return () => {
      dialogStack.splice(dialogStack.indexOf(token), 1);
      cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', listener);
      previousFocus?.focus();
    };
  }, [open]);

  if (!portalReady) return null;
  const sizes = { sm: 'sm:max-w-md', md: 'sm:max-w-xl', lg: 'sm:max-w-3xl', xl: 'sm:max-w-5xl' };
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className={cn('fixed inset-0 z-[1000] flex justify-center sm:p-6', align === 'top' ? 'items-start p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-[12vh]' : 'items-end sm:items-center')}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
        >
          <div aria-hidden="true" className="absolute inset-0 bg-black/55" onClick={onClose} />
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descriptionId : undefined}
            className={cn(
              'relative flex max-h-[92dvh] w-full flex-col overflow-hidden border-line bg-surface shadow-pop outline-none sm:rounded-lg sm:border',
              align === 'top' ? 'rounded-lg border' : 'rounded-t-xl border-t',
              sizes[size],
            )}
            initial={{ y: 16 }}
            animate={{ y: 0 }}
            exit={{ y: 12 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className={cn(hideHeader ? 'sr-only' : 'flex items-start justify-between gap-4 border-b border-line py-4 pl-5 pr-3 sm:pl-6 sm:pr-4')}>
              <div className="min-w-0 pt-1">
                <h2 id={titleId} className="text-lg font-semibold leading-6 tracking-[-0.01em] text-ink">
                  {title}
                </h2>
                {description && (
                  <p id={descriptionId} className="mt-1 text-sm text-ink-3">
                    {description}
                  </p>
                )}
              </div>
              {!hideHeader && (
                <Button variant="ghost" size="icon" className="!h-9 !w-9" onClick={onClose} aria-label="Close">
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
            {children && <div className={cn('min-h-0 overflow-y-auto overscroll-contain', !hideHeader && 'p-5 sm:p-6', !footer && 'safe-bottom')}>{children}</div>}
            {footer && (
              <div className="flex flex-col-reverse gap-2 border-t border-line bg-surface px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:gap-3 sm:px-6">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** A panel attached to a button. Stays inside the window and above everything else. */
function useAnchoredPanel(open: boolean, close: () => void, align: 'left' | 'right') {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const closeRef = useRef(close);
  closeRef.current = close;

  const place = useCallback(() => {
    const anchor = triggerRef.current?.getBoundingClientRect();
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const width = panel.offsetWidth, height = panel.offsetHeight;
    let top = anchor.bottom + 6;
    if (top + height > window.innerHeight - 8) top = Math.max(8, anchor.top - height - 6);
    const left = align === 'right' ? anchor.right - width : anchor.left;
    setPosition({ top, left: Math.max(8, Math.min(left, window.innerWidth - width - 8)) });
  }, [align]);

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !panelRef.current?.contains(target)) closeRef.current();
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      closeRef.current();
      triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', keyboard, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', keyboard, true);
    };
  }, [open]);

  const style: React.CSSProperties = position ? { top: position.top, left: position.left } : { top: 0, left: 0, visibility: 'hidden' };
  return { triggerRef, panelRef, style };
}

export function Popover({
  trigger,
  label,
  children,
  align = 'right',
  className,
  triggerClassName,
  onOpenChange,
}: {
  trigger: ReactNode;
  label: string;
  children: ReactNode | ((close: () => void) => ReactNode);
  align?: 'left' | 'right';
  className?: string;
  triggerClassName?: string;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const change = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };
  const { triggerRef, panelRef, style } = useAnchoredPanel(open, () => change(false), align);
  return (
    <>
      <button ref={triggerRef} type="button" aria-label={label} aria-expanded={open} aria-haspopup="dialog" onClick={() => change(!open)} className={triggerClassName}>
        {trigger}
      </button>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={label}
            style={style}
            className={cn('fixed z-[1100] max-h-[min(80vh,36rem)] w-[min(20rem,calc(100vw-1rem))] animate-fade overflow-y-auto rounded-md border border-line bg-surface shadow-pop', className)}
          >
            {typeof children === 'function' ? children(() => change(false)) : children}
          </div>,
          document.body,
        )}
    </>
  );
}

export function FilterPopover({ children, activeCount = 0, onReset }: { children: ReactNode; activeCount?: number; onReset?: () => void }) {
  return (
    <Popover
      label="Filters"
      triggerClassName={buttonClass('secondary', 'md', '!px-3.5')}
      trigger={
        <>
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Filters</span>
          {activeCount > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-2xs font-semibold text-on-primary">{activeCount}</span>
          )}
        </>
      }
    >
      {(close) => (
        <>
          <div className="grid gap-4 p-4">{children}</div>
          <div className="flex justify-between gap-2 border-t border-line p-3">
            <Button size="sm" variant="ghost" disabled={!activeCount || !onReset} onClick={onReset}>
              Clear filters
            </Button>
            <Button size="sm" onClick={close}>
              Done
            </Button>
          </div>
        </>
      )}
    </Popover>
  );
}

export interface DropdownItem {
  label: string;
  icon?: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  hidden?: boolean;
  /** Given for options where one is in use, such as the color themes. */
  selected?: boolean;
}

const MENU_ITEMS = '[role^="menuitem"]:not([disabled])';

export function DropdownMenu({
  trigger,
  items,
  align = 'right',
  label = 'Actions',
  triggerClassName,
  header,
}: {
  trigger: ReactNode;
  items: DropdownItem[];
  align?: 'left' | 'right';
  label?: string;
  triggerClassName?: string;
  header?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { triggerRef, panelRef, style } = useAnchoredPanel(open, () => setOpen(false), align);
  const visible = items.filter((item) => !item.hidden);

  useEffect(() => {
    if (open) panelRef.current?.querySelector<HTMLElement>(MENU_ITEMS)?.focus({ preventScroll: true });
  }, [open, panelRef]);

  if (!visible.length) return null;
  const move = (event: React.KeyboardEvent) => {
    if (event.key === 'Tab') setOpen(false);
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const options = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(MENU_ITEMS) || []);
    const current = options.indexOf(document.activeElement as HTMLElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    options[next]?.focus();
  };
  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={triggerClassName ?? 'inline-flex h-10 w-10 items-center justify-center rounded text-ink-3 transition-colors hover:bg-hover hover:text-ink sm:h-8 sm:w-8'}
      >
        {trigger}
      </button>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="menu"
            aria-label={label}
            style={style}
            onKeyDown={move}
            className="fixed z-[1100] min-w-52 max-w-[calc(100vw-1rem)] animate-fade overflow-hidden rounded-md border border-line bg-surface py-1 shadow-pop"
          >
            {header && <div className="mb-1 border-b border-line px-3.5 py-2.5">{header}</div>}
            {visible.map((item) => (
              <button
                type="button"
                role={item.selected === undefined ? 'menuitem' : 'menuitemradio'}
                aria-checked={item.selected}
                key={item.label}
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  triggerRef.current?.focus();
                  item.onClick?.();
                }}
                className={cn(
                  'flex min-h-10 w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm transition-colors hover:bg-hover focus:bg-hover focus:outline-none disabled:opacity-40 sm:min-h-9 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0',
                  item.danger ? 'text-danger' : 'text-ink [&>svg]:text-ink-3',
                )}
              >
                {item.icon}
                <span className="flex-1">{item.label}</span>
                {item.selected && <Check className="!text-ink" aria-hidden="true" />}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

/* -------------------------------------------------------------------- Tabs */

export function Tabs({
  items,
  value,
  onChange,
  className,
  onPrefetch,
  label,
}: {
  items: Array<{ value: string; label: string; count?: number }>;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  onPrefetch?: (value: string) => void;
  label?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Keep the chosen tab in view on phones, without scrolling the page itself.
    const list = listRef.current, tab = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (list && tab) list.scrollTo({ left: tab.offsetLeft - (list.clientWidth - tab.clientWidth) / 2, behavior: 'smooth' });
  }, [value]);
  const move = (event: React.KeyboardEvent) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const index = items.findIndex((item) => item.value === value);
    const next = items[(index + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length];
    onChange(next.value);
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
  };
  return (
    <div ref={listRef} role="tablist" aria-label={label} onKeyDown={move} className={cn('scrollbar-none relative flex gap-6 overflow-x-auto border-b border-line', className)}>
      {items.map((item) => {
        const active = value === item.value;
        return (
          <button
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            key={item.value}
            onPointerEnter={() => onPrefetch?.(item.value)}
            onFocus={() => onPrefetch?.(item.value)}
            onClick={() => onChange(item.value)}
            className={cn(
              'relative flex h-11 shrink-0 items-center gap-2 text-sm font-medium transition-colors focus-visible:outline-offset-[-2px]',
              'after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:transition-colors',
              active ? 'text-ink after:bg-primary' : 'text-ink-3 after:bg-transparent hover:text-ink',
            )}
          >
            {item.label}
            {item.count !== undefined && <span className="text-xs tabular-nums text-ink-3">{item.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
