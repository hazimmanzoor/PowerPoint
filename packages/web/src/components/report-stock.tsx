'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ReportProps } from './report-gst';
import { ExportMenu, PagedTable, ReportBar, ReportNote, type ExportColumn } from './report-parts';
import { PeriodPicker, QueryError, RecordLink, SearchInput, Toolbar } from './shared';
import { Card, EmptyState, type TableColumn } from './ui';
import { describePeriod } from '@/lib/period';
import { useCan } from '@/lib/permissions';
import { reportFilename, REPORTS } from '@/lib/reports';
import { formatCurrency, formatNumber, getId, matchesSearch } from '@/lib/utils';
import type { Item, StockReportRow } from '@/lib/types';

/** What the search boxes of the stock reports look through. */
export const itemWords = (item: Item) => [item.name, item.sku, item.barcode, item.hsnCode, item.brand, item.category];
/** Managers open the item itself. Everybody else finds it in the list. */
export const itemHref = (item: Item, canEdit: boolean) => (canEdit ? `/items/${getId(item)}/edit` : `/items?search=${encodeURIComponent(item.name)}`);

const STOCK_EXPORT: ExportColumn<StockReportRow>[] = [
  { header: 'SKU', value: ({ item }) => item.sku },
  { header: 'Item', value: ({ item }) => item.name },
  { header: 'Opening', value: (row) => row.openingStock, as: 'number' },
  { header: 'In', value: (row) => row.stockIn, as: 'number' },
  { header: 'Out', value: (row) => row.stockOut, as: 'number' },
  { header: 'Closing', value: (row) => row.closingStock, as: 'number' },
  { header: 'Unit', value: ({ item }) => item.unit },
  { header: 'Value at cost', value: (row) => row.stockValue, as: 'money' },
];

/** Stock at the start and end of the period, and what moved in between. */
export function StockReport({ period, onPeriod }: ReportProps) {
  const can = useCan();
  const [search, setSearch] = useState('');
  const query = useQuery(REPORTS.stock(period));
  const rows = useMemo(() => (query.data || []).filter((row) => matchesSearch(itemWords(row.item), search)), [query.data, search]);
  const moved = (amount: number, sign: string) => (amount ? `${sign}${formatNumber(amount)}` : <span className="text-ink-3">0</span>);

  const columns: TableColumn<StockReportRow>[] = [
    {
      key: 'item',
      header: 'Item',
      fill: true,
      cell: ({ item }) => (
        <RecordLink href={itemHref(item, can.manage)} detail={item.sku || item.hsnCode}>
          {item.name}
        </RecordLink>
      ),
    },
    { key: 'opening', header: 'Opening', align: 'right', cell: (row) => formatNumber(row.openingStock) },
    { key: 'in', header: 'In', align: 'right', cell: (row) => moved(row.stockIn, '+') },
    { key: 'out', header: 'Out', align: 'right', cell: (row) => moved(row.stockOut, '−') },
    {
      key: 'closing',
      header: 'Closing',
      align: 'right',
      mobile: 'value',
      cell: (row) => (
        <>
          <span className="font-medium">{formatNumber(row.closingStock)}</span> <span className="text-ink-3">{row.item.unit}</span>
        </>
      ),
    },
    { key: 'value', header: 'Value at cost', align: 'right', cell: (row) => formatCurrency(row.stockValue) },
  ];

  return (
    <>
      <ReportBar
        action={
          <ExportMenu title="Stock report" subtitle={describePeriod(period)} filename={reportFilename('stock', period)} columns={STOCK_EXPORT} rows={rows} disabled={!query.data} />
        }
      >
        <PeriodPicker value={period} onChange={onPeriod} />
      </ReportBar>
      <Card className="overflow-hidden">
        <Toolbar>
          <SearchInput value={search} onChange={setSearch} placeholder="Item, SKU, HSN, barcode or brand" className="sm:max-w-md sm:flex-1" />
        </Toolbar>
        {query.error ? (
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        ) : (
          <PagedTable
            caption="Stock report"
            columns={columns}
            data={rows}
            keyExtractor={(row) => getId(row.item)}
            loading={query.isLoading}
            refreshing={query.isPlaceholderData}
            empty={<EmptyState compact title={search ? 'No matching items' : 'No items yet'} description={search ? 'Try other words.' : 'Items appear here once they are added.'} />}
          />
        )}
      </Card>
      <ReportNote>Worked back from the stock you have now, using completed sales and purchases. A count changed by hand on the item page shows up in the opening figure.</ReportNote>
    </>
  );
}
