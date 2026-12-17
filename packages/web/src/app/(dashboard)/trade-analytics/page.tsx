'use client';

import type { ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ExportMenu, ReportBar, ReportNote, ShareBar, type ExportColumn } from '@/components/report-parts';
import { PageHeader, PeriodPicker, QueryError } from '@/components/shared';
import { Card, CardHeader, CardTitle, EmptyState, Stat, StatGrid, Table, Tabs, type TableColumn } from '@/components/ui';
import { useUrlState } from '@/lib/hooks';
import { describePeriod, periodFor } from '@/lib/period';
import { reportFilename } from '@/lib/reports';
import { reportService } from '@/lib/services';
import { formatCurrency, formatNumber, plural } from '@/lib/utils';
import type { TradeAnalyticsSide } from '@/lib/types';

type Party = TradeAnalyticsSide['parties'][number];
type Item = TradeAnalyticsSide['items'][number];
type Row = { group: string; name: string; bills?: number; quantity?: number; value: number; unpaid?: number };

const EXPORT: ExportColumn<Row>[] = [
  { header: 'List', value: (row) => row.group },
  { header: 'Name', value: (row) => row.name },
  { header: 'Bills', value: (row) => row.bills, as: 'number' },
  { header: 'Quantity', value: (row) => row.quantity, as: 'number' },
  { header: 'Value', value: (row) => row.value, as: 'money' },
  { header: 'Unpaid', value: (row) => row.unpaid, as: 'money' },
];

/** A name over a bar, which is measured against the first and largest row. */
function Ranked({ name, detail, value, most }: { name: string; detail: ReactNode; value: number; most: number }) {
  return (
    <>
      <p className="truncate font-medium">{name}</p>
      <ShareBar share={most ? value / most : 0} className="my-1.5 max-w-64" />
      <p className="text-13 text-ink-3">{detail}</p>
    </>
  );
}

export default function TradeAnalyticsPage() {
  const [{ tab, from, to }, setState] = useUrlState({ tab: 'sales', ...periodFor('month') });
  const query = useQuery({ queryKey: ['reports', 'sales-purchases', from, to], queryFn: () => reportService.salesPurchases({ from, to }), placeholderData: keepPreviousData });
  const isSales = tab !== 'purchases';
  const data = isSales ? query.data?.sales : query.data?.purchases;
  const totals = data?.totals;
  const loading = query.isLoading;
  const parties = isSales ? 'customers' : 'suppliers';

  const amount = <T extends { value: number }>(): TableColumn<T> => ({
    key: 'value',
    header: 'Value',
    align: 'right',
    mobile: 'value',
    cell: (row) => <span className="font-medium">{formatCurrency(row.value)}</span>,
  });
  const partyColumns: TableColumn<Party>[] = [
    { key: 'name', header: isSales ? 'Customer' : 'Supplier', fill: true, cell: (row) => <Ranked name={row.name} detail={plural(row.documents, 'bill')} value={row.value} most={data?.parties[0]?.value || 0} /> },
    { key: 'unpaid', header: 'Unpaid', align: 'right', cell: (row) => (row.outstanding ? formatCurrency(row.outstanding) : <span className="text-ink-3">—</span>) },
    amount<Party>(),
  ];
  const itemColumns: TableColumn<Item>[] = [
    { key: 'name', header: 'Item', fill: true, cell: (row) => <Ranked name={row.name} detail={`${formatNumber(row.quantity)} ${isSales ? 'sold' : 'bought'}`} value={row.value} most={data?.items[0]?.value || 0} /> },
    amount<Item>(),
  ];
  const rows: Row[] = [
    ...(data?.parties || []).map((row) => ({ group: isSales ? 'Customer' : 'Supplier', name: row.name, bills: row.documents, value: row.value, unpaid: row.outstanding })),
    ...(data?.items || []).map((row) => ({ group: 'Item', name: row.name, quantity: row.quantity, value: row.value })),
  ];
  const empty = <EmptyState compact title={`No ${isSales ? 'sales' : 'purchases'} in these dates`} description="Choose a longer period to compare more." />;

  return (
    <>
      <PageHeader title="Trade analytics" description="Who and what your business depends on most." />
      <Tabs
        label="Trade"
        className="mb-5"
        value={isSales ? 'sales' : 'purchases'}
        onChange={(next) => setState({ tab: next })}
        items={[
          { value: 'sales', label: 'Sales' },
          { value: 'purchases', label: 'Purchases' },
        ]}
      />
      <ReportBar
        action={
          <ExportMenu
            title={isSales ? 'Sales analytics' : 'Purchase analytics'}
            subtitle={describePeriod({ from, to })}
            filename={reportFilename(`${isSales ? 'sales' : 'purchase'}-analytics`, { from, to })}
            columns={EXPORT}
            rows={rows}
            disabled={!data}
            summary={[
              ['Bills', formatNumber(totals?.documents)],
              ['Total', formatCurrency(totals?.value)],
              ['Paid', formatCurrency(totals?.paid)],
              ['Unpaid', formatCurrency(totals?.outstanding)],
            ]}
          />
        }
      >
        <PeriodPicker value={{ from, to }} onChange={setState} />
      </ReportBar>
      {query.error ? (
        <Card>
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        </Card>
      ) : (
        <>
          <StatGrid className="mb-5">
            <Stat label={isSales ? 'Invoices' : 'Bills'} loading={loading} value={formatNumber(totals?.documents)} />
            <Stat label="Total" loading={loading} value={formatCurrency(totals?.value)} caption={`${formatCurrency(totals?.tax)} of it GST`} />
            <Stat label="Paid" loading={loading} value={formatCurrency(totals?.paid)} />
            <Stat label="Unpaid" loading={loading} value={formatCurrency(totals?.outstanding)} />
          </StatGrid>
          <div className="grid items-start gap-5 xl:grid-cols-2">
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle>Top {parties}</CardTitle>
              </CardHeader>
              <Table
                caption={`Top ${parties}`}
                columns={partyColumns}
                data={data?.parties || []}
                keyExtractor={(row) => `${row.name}-${row.documents}-${row.value}`}
                loading={loading}
                refreshing={query.isPlaceholderData}
                empty={empty}
              />
            </Card>
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle>Top items</CardTitle>
              </CardHeader>
              <Table
                caption="Top items"
                columns={itemColumns}
                data={data?.items || []}
                keyExtractor={(row) => `${row.name}-${row.quantity}-${row.value}`}
                loading={loading}
                refreshing={query.isPlaceholderData}
                empty={empty}
              />
            </Card>
          </div>
          <ReportNote>The 20 largest of each, from completed bills. Values include GST.</ReportNote>
        </>
      )}
    </>
  );
}
