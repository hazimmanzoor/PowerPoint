'use client';

import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ExportMenu, PagedTable, ReportBar, ReportNote, type ExportColumn } from '@/components/report-parts';
import { PageHeader, PeriodPicker, QueryError, RecordLink, SearchInput, Toolbar } from '@/components/shared';
import { Button, Card, EmptyState, Select, Stat, StatGrid, type TableColumn } from '@/components/ui';
import { useSearchText, useUrlState } from '@/lib/hooks';
import { describePeriod, periodFor } from '@/lib/period';
import { reportFilename } from '@/lib/reports';
import { reportService } from '@/lib/services';
import { cn, formatNumber, getId, shortDate } from '@/lib/utils';
import type { StockMovementEntry } from '@/lib/types';

const signed = (entry: StockMovementEntry) => `${entry.direction === 'IN' ? '+' : '−'}${formatNumber(entry.quantity)}`;
const kind = (entry: StockMovementEntry) => (entry.source === 'SALE' ? 'Sale' : 'Purchase');

const EXPORT: ExportColumn<StockMovementEntry>[] = [
  { header: 'Date', value: (entry) => entry.date, as: 'date' },
  { header: 'Item', value: (entry) => entry.itemName },
  { header: 'SKU', value: (entry) => entry.sku },
  { header: 'Entry', value: kind },
  { header: 'Number', value: (entry) => entry.reference },
  { header: 'Party', value: (entry) => entry.party },
  { header: 'Quantity', value: (entry) => (entry.direction === 'IN' ? entry.quantity : -entry.quantity), as: 'number' },
  { header: 'Unit', value: (entry) => entry.unit },
];
const SORTS: Record<string, (a: StockMovementEntry, b: StockMovementEntry) => number> = {
  newest: (a, b) => b.date.localeCompare(a.date),
  oldest: (a, b) => a.date.localeCompare(b.date),
  item: (a, b) => a.itemName.localeCompare(b.itemName),
  quantity: (a, b) => b.quantity - a.quantity,
};

const COLUMNS: TableColumn<StockMovementEntry>[] = [
  {
    key: 'item',
    header: 'Item',
    fill: true,
    cell: (entry) => (
      <>
        <p className="truncate font-medium">{entry.itemName}</p>
        <p className="truncate text-13 text-ink-3">
          <span className="md:hidden">
            {shortDate(entry.date)} · {entry.reference}
          </span>
          <span className="hidden md:inline">{entry.sku || entry.barcode}</span>
        </p>
      </>
    ),
  },
  { key: 'date', header: 'Date', mobile: 'hidden', cell: (entry) => <span className="whitespace-nowrap text-ink-2">{shortDate(entry.date)}</span> },
  {
    key: 'bill',
    header: 'Bill',
    mobile: 'hidden',
    cell: (entry) => (
      <RecordLink href={`${entry.source === 'SALE' ? '/sales' : '/purchases'}/${getId(entry).split(':')[0]}`} detail={<span className="inline-block max-w-48 truncate align-bottom">{entry.party}</span>}>
        {entry.reference}
      </RecordLink>
    ),
  },
  {
    key: 'quantity',
    header: 'Quantity',
    align: 'right',
    mobile: 'value',
    cell: (entry) => (
      <>
        <span className={cn('font-medium', entry.direction === 'IN' && 'text-success')}>{signed(entry)}</span> <span className="text-ink-3">{entry.unit}</span>
      </>
    ),
  },
];

export default function StockMovementsPage() {
  const [{ from, to, search, sort }, setState] = useUrlState({ search: '', sort: 'newest', ...periodFor('month') });
  const [text, setText] = useSearchText(search, (value) => setState({ search: value }));
  const params = { from, to, search: search || undefined };
  const query = useQuery({ queryKey: ['reports', 'stock-movements', params], queryFn: () => reportService.stockMovements(params), placeholderData: keepPreviousData });
  const { data } = query;
  const entries = useMemo(() => [...(data?.entries || [])].sort(SORTS[sort] || SORTS.newest), [data, sort]);
  return (
    <>
      <PageHeader title="Stock movements" description="What came in with each purchase and went out with each sale." />
      <ReportBar
        action={
          <ExportMenu
            title="Stock movements"
            subtitle={[describePeriod({ from, to }), search && `"${search}"`].filter(Boolean).join(' · ')}
            filename={reportFilename('stock-movements', { from, to })}
            columns={EXPORT}
            rows={entries}
            disabled={!data}
            summary={[
              ['Came in', formatNumber(data?.totals.stockIn)],
              ['Went out', formatNumber(data?.totals.stockOut)],
            ]}
          />
        }
      >
        <PeriodPicker value={{ from, to }} onChange={setState} />
      </ReportBar>
      <StatGrid columns={3} className="mb-5">
        <Stat label="Came in" loading={query.isLoading} value={formatNumber(data?.totals.stockIn)} />
        <Stat label="Went out" loading={query.isLoading} value={formatNumber(data?.totals.stockOut)} />
        <Stat label="Entries" loading={query.isLoading} value={formatNumber(data?.totals.count)} />
      </StatGrid>
      <Card className="overflow-hidden">
        <Toolbar>
          <SearchInput value={text} onChange={setText} placeholder="Item, barcode, bill or party" className="min-w-0 flex-1 basis-40 sm:max-w-md" />
          <Select
            aria-label="Order"
            containerClassName="w-40 sm:ml-auto"
            value={sort}
            onChange={(event) => setState({ sort: event.target.value })}
            options={[
              { value: 'newest', label: 'Newest first' },
              { value: 'oldest', label: 'Oldest first' },
              { value: 'item', label: 'Item A to Z' },
              { value: 'quantity', label: 'Largest first' },
            ]}
          />
        </Toolbar>
        {query.error ? (
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        ) : (
          <PagedTable
            caption="Stock movements"
            columns={COLUMNS}
            data={entries}
            keyExtractor={getId}
            loading={query.isLoading}
            refreshing={query.isPlaceholderData}
            empty={
              search ? (
                <EmptyState
                  compact
                  title={`Nothing for "${search}" in these dates`}
                  description="Try other words, or a longer period."
                  action={
                    <Button size="sm" variant="secondary" onClick={() => setState(periodFor('year'))}>
                      Look at the whole year
                    </Button>
                  }
                />
              ) : (
                <EmptyState compact title="No stock moved in these dates" description="Completed purchases and sales appear here, item by item." />
              )
            }
          />
        )}
      </Card>
      <ReportNote>Only completed bills are listed. Opening stock and counts changed on the item page are not.</ReportNote>
    </>
  );
}
