'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExportMenu, PagedTable, ReportNote, type ExportColumn } from '@/components/report-parts';
import { itemHref, itemWords } from '@/components/report-stock';
import { PageHeader, QueryError, RecordLink, SearchInput, Toolbar } from '@/components/shared';
import { Card, EmptyState, Select, Stat, StatGrid, type TableColumn } from '@/components/ui';
import { useSearchText, useUrlState } from '@/lib/hooks';
import { useCan } from '@/lib/permissions';
import { REPORTS } from '@/lib/reports';
import { formatCurrency, formatDate, formatNumber, getId, matchesSearch, round, today } from '@/lib/utils';
import type { StockReportRow } from '@/lib/types';

const isLow = ({ item, closingStock }: StockReportRow) => item.status === 'ACTIVE' && !!item.lowStockThreshold && closingStock <= item.lowStockThreshold;

const EXPORT: ExportColumn<StockReportRow>[] = [
  { header: 'SKU', value: ({ item }) => item.sku },
  { header: 'Item', value: ({ item }) => item.name },
  { header: 'In stock', value: (row) => row.closingStock, as: 'number' },
  { header: 'Unit', value: ({ item }) => item.unit },
  { header: 'Cost price', value: ({ item }) => item.purchasePrice, as: 'money' },
  { header: 'Value at cost', value: (row) => row.stockValue, as: 'money' },
  { header: 'Value at selling price', value: (row) => row.retailValue, as: 'money' },
];
const SORTS: Record<string, (a: StockReportRow, b: StockReportRow) => number> = {
  name: (a, b) => a.item.name.localeCompare(b.item.name),
  value: (a, b) => b.stockValue - a.stockValue,
  most: (a, b) => b.closingStock - a.closingStock,
  least: (a, b) => a.closingStock - b.closingStock,
};

export default function StockValuationPage() {
  const can = useCan();
  const [{ search, sort }, setState] = useUrlState({ search: '', sort: 'name' });
  const [text, setText] = useSearchText(search, (value) => setState({ search: value }));
  const query = useQuery(REPORTS.stock({ from: today(), to: today() }));
  const rows = useMemo(
    () => (query.data || []).filter((row) => matchesSearch(itemWords(row.item), search)).sort(SORTS[sort] || SORTS.name),
    [query.data, search, sort],
  );
  const cost = round(rows.reduce((sum, row) => sum + row.stockValue, 0));
  const retail = round(rows.reduce((sum, row) => sum + row.retailValue, 0));
  const low = rows.filter(isLow).length;

  const columns: TableColumn<StockReportRow>[] = [
    {
      key: 'item',
      header: 'Item',
      fill: true,
      cell: ({ item }) => (
        <RecordLink href={itemHref(item, can.manage)} detail={[item.sku || item.hsnCode, item.status === 'INACTIVE' && 'Inactive'].filter(Boolean).join(' · ')}>
          {item.name}
        </RecordLink>
      ),
    },
    {
      key: 'stock',
      header: 'In stock',
      align: 'right',
      cell: (row) => (
        <>
          <span className={isLow(row) ? 'font-medium text-warning' : undefined}>{formatNumber(row.closingStock)}</span> <span className="text-ink-3">{row.item.unit}</span>
        </>
      ),
    },
    { key: 'price', header: 'Cost price', align: 'right', mobile: 'hidden', cell: ({ item }) => <span className="text-ink-2">{formatCurrency(item.purchasePrice)}</span> },
    { key: 'value', header: 'Value at cost', align: 'right', mobile: 'value', cell: (row) => <span className="font-medium">{formatCurrency(row.stockValue)}</span> },
    { key: 'retail', header: 'At selling price', align: 'right', hideBelow: 'lg', cell: (row) => formatCurrency(row.retailValue) },
  ];

  return (
    <>
      <PageHeader
        title="Stock valuation"
        description="What the goods on your shelves are worth today."
        actions={
          <ExportMenu
            title="Stock valuation"
            subtitle={formatDate(today())}
            filename={`stock-valuation-${today()}`}
            columns={EXPORT}
            rows={rows}
            disabled={!query.data}
            summary={[
              ['Items', formatNumber(rows.length)],
              ['Value at cost', formatCurrency(cost)],
              ['Value at selling price', formatCurrency(retail)],
            ]}
          />
        }
      />
      <StatGrid className="mb-5">
        <Stat label="Value at cost" loading={query.isLoading} value={formatCurrency(cost)} />
        <Stat label="Value at selling price" loading={query.isLoading} value={formatCurrency(retail)} caption="Before GST" />
        <Stat label="Items" loading={query.isLoading} value={formatNumber(rows.length)} />
        <Stat label="Running low" loading={query.isLoading} href="/items?tab=low" value={formatNumber(low)} />
      </StatGrid>
      <Card className="overflow-hidden">
        <Toolbar>
          <SearchInput value={text} onChange={setText} placeholder="Item, SKU, HSN, barcode or brand" className="min-w-0 flex-1 basis-40 sm:max-w-md" />
          <Select
            aria-label="Order"
            containerClassName="w-40 sm:ml-auto"
            value={sort}
            onChange={(event) => setState({ sort: event.target.value })}
            options={[
              { value: 'name', label: 'Name A to Z' },
              { value: 'value', label: 'Highest value' },
              { value: 'most', label: 'Most stock' },
              { value: 'least', label: 'Least stock' },
            ]}
          />
        </Toolbar>
        {query.error ? (
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        ) : (
          <PagedTable
            caption="Stock valuation"
            columns={columns}
            data={rows}
            keyExtractor={(row) => getId(row.item)}
            loading={query.isLoading}
            empty={<EmptyState compact title={search ? 'No matching items' : 'No items yet'} description={search ? 'Try other words, or clear the search.' : 'Add your first item to see what your stock is worth.'} />}
          />
        )}
      </Card>
      <ReportNote>Every unit is counted at the item&apos;s present cost price, even if an older batch cost more or less.</ReportNote>
    </>
  );
}
