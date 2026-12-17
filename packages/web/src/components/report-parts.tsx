'use client';

import { Children, useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { ChevronDown, Download, FileSpreadsheet, FileText, Loader2, Printer } from 'lucide-react';
import { buttonClass, DropdownMenu, Pagination, Table, type DropdownItem } from './ui';
import { downloadCsv, type CsvCell } from '@/lib/csv';
import { useStore } from '@/lib/store';
import { usePdf, type PdfSource } from '@/lib/use-pdf';
import { asNumber, cn, formatCurrency, formatDate, formatNumber, toDateInput } from '@/lib/utils';

/** The period first, then filters and export, above the figures they change. On a phone the filters get a line of their own. */
export function ReportBar({ children, action, className = 'mb-5' }: { children: ReactNode; action?: ReactNode; className?: string }) {
  const [period, ...filters] = Children.toArray(children);
  return (
    <div className={cn('no-print flex flex-wrap items-center gap-2', className)}>
      <div className="min-w-0 max-sm:flex-1">{period}</div>
      {filters.length > 0 && <div className="flex flex-wrap items-center gap-2 max-sm:order-1 max-sm:w-full">{filters}</div>}
      {action && <div className="ml-auto">{action}</div>}
    </div>
  );
}

/** The same button wherever something can be saved as a file. */
export function ExportButton({ items, loading = false }: { items: DropdownItem[]; loading?: boolean }) {
  return (
    <DropdownMenu
      label="Export"
      triggerClassName={buttonClass('secondary', 'md', 'max-sm:!px-3.5')}
      trigger={
        <>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
          <span className="max-sm:hidden">Export</span>
          <ChevronDown className="h-4 w-4 text-ink-3 max-sm:hidden" aria-hidden="true" />
        </>
      }
      items={items}
    />
  );
}

export interface ExportColumn<T> {
  header: string;
  value: (row: T) => CsvCell;
  /** How the PDF writes the value. The spreadsheet always gets the plain number or date. */
  as?: 'money' | 'number' | 'percent' | 'date';
}
const WRITTEN = {
  money: (value: CsvCell) => formatCurrency(asNumber(value)),
  number: (value: CsvCell) => formatNumber(asNumber(value)),
  percent: (value: CsvCell) => `${formatNumber(asNumber(value))}%`,
  date: (value: CsvCell) => formatDate(String(value)),
};
const isEmpty = (value: CsvCell) => value === undefined || value === null || value === '';

/** Saves what is on screen as a PDF or a spreadsheet, from one list of columns. */
export function ExportMenu<T>({
  title,
  subtitle,
  filename,
  columns,
  rows,
  summary,
  disabled = false,
}: {
  title: string;
  subtitle?: string;
  filename: string;
  columns: ExportColumn<T>[];
  rows: T[];
  summary?: Array<[string, string]>;
  disabled?: boolean;
}) {
  const pdf = usePdf();
  const shop = useStore((state) => state.shop);
  const headers = columns.map((column) => column.header);
  const source: PdfSource = {
    filename,
    create: (module) =>
      module.createTablePdf({
        title,
        subtitle,
        shop,
        headers,
        rows: rows.map((row) =>
          columns.map(({ value, as }) => {
            const cell = value(row);
            return isEmpty(cell) ? '' : as ? WRITTEN[as](cell) : cell;
          }),
        ),
        summary,
      }),
  };
  const spreadsheet = () =>
    downloadCsv(filename, [
      headers,
      ...rows.map((row) =>
        columns.map(({ value, as }) => {
          const cell = value(row);
          return as === 'date' && !isEmpty(cell) ? toDateInput(String(cell)) : cell;
        }),
      ),
    ]);
  return (
    <ExportButton
      loading={!!pdf.busy}
      items={[
        { label: 'PDF', icon: <FileText />, disabled, onClick: () => void pdf.download(source) },
        { label: 'Print', icon: <Printer />, disabled, onClick: () => void pdf.print(source) },
        { label: 'Spreadsheet (CSV)', icon: <FileSpreadsheet />, disabled: disabled || !rows.length, onClick: spreadsheet },
      ]}
    />
  );
}

const PAGE_SIZE = 50;
/** A table of rows that have all arrived already. Showing a page at a time keeps a whole year quick. */
export function PagedTable<T>({ data, ...table }: ComponentProps<typeof Table<T>>) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(data.length / PAGE_SIZE));
  useEffect(() => setPage(1), [data]);
  const shown = Math.min(page, totalPages);
  return (
    <>
      <Table {...table} data={data.slice((shown - 1) * PAGE_SIZE, shown * PAGE_SIZE)} />
      <Pagination
        page={shown}
        totalPages={totalPages}
        total={data.length}
        limit={PAGE_SIZE}
        onPageChange={(next) => {
          setPage(next);
          window.scrollTo({ top: 0 });
        }}
      />
    </>
  );
}

/** A share of the largest amount in a list, drawn under its name. The amount itself is always written beside it. */
export function ShareBar({ share, className }: { share: number; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('block h-1.5 overflow-hidden rounded-r-sm bg-[rgb(var(--chart-track))]', className)}>
      <span className="block h-full rounded-r-sm bg-[rgb(var(--chart))]" style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }} />
    </span>
  );
}

/** What a report counts and what it leaves out. */
export function ReportNote({ children }: { children: ReactNode }) {
  return <p className="mt-4 max-w-3xl text-13 leading-5 text-ink-3">{children}</p>;
}
