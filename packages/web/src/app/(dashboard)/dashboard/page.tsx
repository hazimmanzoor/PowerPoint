'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { BillTotal, PageHeader, QueryError, RecordLink, StatusBadge } from '@/components/shared';
import { SalesTrend } from '@/components/sales-trend';
import { ButtonLink, Card, CardHeader, CardTitle, EmptyState, Segmented, Skeleton, Stat, StatGrid, Table, type TableColumn } from '@/components/ui';
import { billStatus, customerName, purchaseNumber } from '@/lib/bills';
import { useCan } from '@/lib/permissions';
import { dashboardService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { addDays, cn, formatCurrency, formatDate, formatNumber, getId, plural, shortDate, today } from '@/lib/utils';
import type { DashboardData, Purchase, Sale } from '@/lib/types';

/** The last week or month of sales. */
function RecentTrend() {
  const [days, setDays] = useState<'7' | '30'>('7');
  const period = useMemo(() => ({ from: addDays(today(), 1 - Number(days)), to: today() }), [days]);
  const query = useQuery({ queryKey: ['dashboard', period], queryFn: () => dashboardService.get(period), placeholderData: keepPreviousData });
  return (
    <SalesTrend
      withTotal
      period={period}
      query={query}
      control={
        <Segmented
          label="Period"
          hideLabel
          size="sm"
          value={days}
          onChange={setDays}
          options={[
            { value: '7', label: '7 days' },
            { value: '30', label: '30 days' },
          ]}
        />
      }
    />
  );
}

/** The month as a short statement, so every figure can be followed to the next. */
function MonthStatement({ data, loading }: { data?: DashboardData; loading: boolean }) {
  const month = formatDate(new Date(), { month: 'long' });
  const rows: Array<{ label: string; value: number; minus?: boolean; total?: boolean }> = [
    { label: 'Sales before GST', value: data?.taxableSales ?? 0 },
    { label: 'Cost of goods sold', value: data?.costOfGoods ?? 0, minus: true },
    { label: 'Gross profit', value: data?.grossProfit ?? 0, total: true },
    { label: 'Expenses', value: data?.expenses ?? 0, minus: true },
  ];
  const net = data?.netProfit ?? 0;
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle>{month} so far</CardTitle>
        <Link href="/reports?tab=profit" className="text-link text-13">
          Full report
        </Link>
      </CardHeader>
      <dl className="flex flex-1 flex-col p-4 text-sm sm:p-5">
        {rows.map((row) => (
          <div key={row.label} className={cn('flex flex-wrap items-baseline justify-between gap-x-4 py-2.5', row.total && 'border-t border-line-strong font-semibold')}>
            <dt className={row.total ? undefined : 'text-ink-2'}>{row.label}</dt>
            <dd className="ml-auto tabular-nums">{loading ? <Skeleton className="h-4 w-20" /> : `${row.minus && row.value ? '−' : ''}${formatCurrency(row.value)}`}</dd>
          </div>
        ))}
        <div className="mt-auto border-t border-ink pt-4">
          <dt className="text-13 text-ink-2">Net profit</dt>
          <dd className={cn('mt-1 text-2xl font-semibold tracking-[-0.02em]', net < 0 && 'text-danger')}>
            {loading ? <Skeleton className="h-8 w-32" /> : formatCurrency(net).replace('-', '−')}
          </dd>
        </div>
      </dl>
    </Card>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const can = useCan();
  const user = useStore((state) => state.user);
  const query = useQuery({ queryKey: ['dashboard'], queryFn: () => dashboardService.get() });
  const data = query.data;
  const loading = query.isLoading;
  const firstName = user?.name?.trim().split(/\s+/)[0];
  const lowStock = data?.lowStockItems || [];

  const saleColumns: TableColumn<Sale>[] = [
    {
      key: 'invoice',
      header: 'Invoice',
      cell: (sale) => (
        <RecordLink href={`/sales/${getId(sale)}`} detail={<span className="md:hidden">{customerName(sale)} · {shortDate(sale.invoiceDate)}</span>}>
          {sale.invoiceNumber}
        </RecordLink>
      ),
    },
    { key: 'customer', header: 'Customer', mobile: 'hidden', fill: true, cell: customerName },
    { key: 'date', header: 'Date', hideBelow: '2xl', mobile: 'hidden', cell: (sale) => <span className="whitespace-nowrap text-ink-2">{shortDate(sale.invoiceDate)}</span> },
    { key: 'status', header: 'Status', mobile: 'hidden', cell: (sale) => <StatusBadge status={billStatus(sale)} /> },
    ...(can.own
      ? [
          {
            key: 'profit',
            header: 'Profit',
            align: 'right' as const,
            hideBelow: 'xl' as const,
            cell: (sale: Sale) => <span className="text-ink-2">{sale.status === 'COMPLETED' ? formatCurrency(sale.grossProfit) : '—'}</span>,
          },
        ]
      : []),
    { key: 'total', header: 'Amount', align: 'right', mobile: 'value', cell: (sale) => <BillTotal bill={sale} /> },
  ];
  const purchaseColumns: TableColumn<Purchase>[] = [
    {
      key: 'bill',
      header: 'Bill',
      cell: (purchase) => (
        <RecordLink href={`/purchases/${getId(purchase)}`} detail={<span className="md:hidden">{purchase.supplier?.name} · {shortDate(purchase.invoiceDate)}</span>}>
          {purchaseNumber(purchase)}
        </RecordLink>
      ),
    },
    { key: 'supplier', header: 'Supplier', mobile: 'hidden', fill: true, cell: (purchase) => purchase.supplier?.name || '—' },
    { key: 'date', header: 'Date', mobile: 'hidden', cell: (purchase) => <span className="whitespace-nowrap text-ink-2">{shortDate(purchase.invoiceDate)}</span> },
    { key: 'status', header: 'Status', mobile: 'hidden', cell: (purchase) => <StatusBadge status={billStatus(purchase)} /> },
    { key: 'total', header: 'Amount', align: 'right', mobile: 'value', cell: (purchase) => <BillTotal bill={purchase} /> },
  ];

  return (
    <>
      <PageHeader
        eyebrow={formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })}
        title={`Good to see you${firstName ? `, ${firstName}` : ''}`}
        actions={
          <>
            {can.sell && (
              <ButtonLink href="/sales/new" className="lg:hidden" leftIcon={<Plus className="h-4 w-4" />}>
                New sale
              </ButtonLink>
            )}
            {can.buy && (
              <ButtonLink href="/purchases/new" variant="secondary">
                New purchase
              </ButtonLink>
            )}
            {can.manage && (
              <ButtonLink href="/items/new" variant="secondary">
                Add item
              </ButtonLink>
            )}
          </>
        }
      />

      {query.error ? (
        <Card>
          <QueryError error={query.error} onRetry={() => query.refetch()} title="Your dashboard could not be loaded" />
        </Card>
      ) : (
        <div className="space-y-5 sm:space-y-6">
          <StatGrid>
            <Stat label="Today's sales" loading={loading} href={can.sell ? '/sales' : undefined} value={formatCurrency(data?.todaySales)} caption={plural(data?.todaySalesCount || 0, 'bill')} />
            {can.finance ? (
              <Stat label="Today's purchases" loading={loading} href="/purchases" value={formatCurrency(data?.todayPurchases)} caption={plural(data?.todayPurchasesCount || 0, 'bill')} />
            ) : (
              <Stat label="Items in stock" loading={loading} href="/items" value={formatNumber(data?.totalItems)} caption={`${formatNumber(data?.lowStockCount)} running low`} />
            )}
            <Stat label="To collect" loading={loading} href="/customers?tab=due" value={formatCurrency(data?.totalReceivables)} caption="Owed by customers" />
            {can.finance ? (
              <Stat label="To pay" loading={loading} href="/suppliers?tab=due" value={formatCurrency(data?.totalPayables)} caption="Owed to suppliers" />
            ) : (
              <Stat label="Sales this month" loading={loading} value={formatCurrency(data?.periodSales)} caption={plural(data?.periodSalesCount || 0, 'bill')} />
            )}
          </StatGrid>

          <div className={cn('grid gap-5 sm:gap-6', can.finance && 'xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]')}>
            <RecentTrend />
            {can.finance && <MonthStatement data={data} loading={loading} />}
          </div>

          <div className="grid gap-5 sm:gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card className="min-w-0 overflow-hidden">
              <CardHeader>
                <CardTitle>Recent sales</CardTitle>
                {can.sell && (
                  <Link href="/sales" className="text-link text-13">
                    View all
                  </Link>
                )}
              </CardHeader>
              <Table
                caption="Recent sales"
                columns={saleColumns}
                data={data?.recentSales || []}
                keyExtractor={getId}
                loading={loading}
                onRowClick={(sale) => router.push(`/sales/${getId(sale)}`)}
                empty={
                  <EmptyState
                    compact
                    title="No sales yet"
                    description="Your latest bills will be listed here."
                    action={
                      can.sell && (
                        <ButtonLink href="/sales/new" size="sm">
                          Make your first sale
                        </ButtonLink>
                      )
                    }
                  />
                }
              />
            </Card>

            <Card className="flex flex-col">
              <CardHeader>
                <CardTitle>Low stock alert</CardTitle>
                {can.buy && lowStock.length > 0 && (
                  <Link href="/purchase-orders/new" className="text-link text-13">
                    Order more
                  </Link>
                )}
              </CardHeader>
              {loading ? (
                <div className="space-y-4 p-4 sm:p-5">
                  {Array.from({ length: 4 }, (_, index) => (
                    <Skeleton key={index} className="h-9 w-full" />
                  ))}
                </div>
              ) : lowStock.length ? (
                <>
                  <ul className="divide-y divide-line">
                    {lowStock.slice(0, 6).map((item) => (
                      <li key={getId(item)} className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5">
                        <RecordLink href={can.manage ? `/items/${getId(item)}/edit` : `/items?search=${encodeURIComponent(item.name)}`} detail={item.sku || item.hsnCode}>
                          {item.name}
                        </RecordLink>
                        <p className="shrink-0 text-right text-sm tabular-nums">
                          <span className={cn('font-semibold', item.stock <= 0 ? 'text-danger' : 'text-warning')}>{formatNumber(item.stock)}</span> <span className="text-ink-3">{item.unit}</span>
                          <span className="block text-xs text-ink-3">of {formatNumber(item.lowStockThreshold)} minimum</span>
                        </p>
                      </li>
                    ))}
                  </ul>
                  {(data?.lowStockCount || 0) > 6 && (
                    <Link href="/items?tab=low" className="mt-auto border-t border-line px-5 py-3 text-13 font-medium text-ink-2 transition-colors hover:text-ink">
                      See all {formatNumber(data?.lowStockCount)}
                    </Link>
                  )}
                </>
              ) : (
                <EmptyState compact title="Nothing is running low" description="Items that reach their minimum level are listed here." />
              )}
            </Card>
          </div>

          {can.finance && (
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle>Recent purchases</CardTitle>
                <Link href="/purchases" className="text-link text-13">
                  View all
                </Link>
              </CardHeader>
              <Table
                caption="Recent purchases"
                columns={purchaseColumns}
                data={data?.recentPurchases || []}
                keyExtractor={getId}
                loading={loading}
                skeletonRows={4}
                onRowClick={(purchase) => router.push(`/purchases/${getId(purchase)}`)}
                empty={
                  <EmptyState
                    compact
                    title="No purchases yet"
                    description="Supplier bills will be listed here."
                    action={
                      <ButtonLink href="/purchases/new" size="sm" variant="secondary">
                        Record a purchase
                      </ButtonLink>
                    }
                  />
                }
              />
            </Card>
          )}
        </div>
      )}
    </>
  );
}
