'use client';

import { useQuery } from '@tanstack/react-query';
import type { ReportProps } from './report-gst';
import { ExportMenu, ReportBar, ReportNote, ShareBar } from './report-parts';
import { SalesTrend } from './sales-trend';
import { PeriodPicker, QueryError } from './shared';
import { Card, CardContent, CardHeader, CardTitle, EmptyState, Skeleton, Stat, StatGrid } from './ui';
import { expenseCategoryLabel } from '@/lib/constants';
import { describePeriod } from '@/lib/period';
import { reportFilename, REPORTS } from '@/lib/reports';
import { cn, formatCurrency, formatNumber, plural } from '@/lib/utils';

const signed = (amount?: number) => formatCurrency(amount).replace('-', '−');
/** "23.4% of sales", or nothing when there were none. */
const ofSales = (amount: number, sales: number) => (sales > 0 ? `${formatNumber((amount / sales) * 100, 1).replace('-', '−')}% of sales` : undefined);

/** The main figures of any period, with sales day by day. */
export function OverviewReport({ period, onPeriod }: ReportProps) {
  const query = useQuery(REPORTS.overview(period));
  const { data } = query;
  const loading = query.isLoading;
  return (
    <>
      <ReportBar
        action={
          <ExportMenu
            title="Business overview"
            subtitle={describePeriod(period)}
            filename={reportFilename('overview', period)}
            columns={[
              { header: 'Date', value: (day) => day.date, as: 'date' },
              { header: 'Sales', value: (day) => day.revenue, as: 'money' },
              { header: 'Gross profit', value: (day) => day.profit, as: 'money' },
            ]}
            rows={data?.revenueSeries || []}
            disabled={!data}
            summary={[
              ['Sales, GST included', formatCurrency(data?.periodSales)],
              ['Purchases', formatCurrency(data?.periodPurchases)],
              ['Expenses', formatCurrency(data?.expenses)],
              ['Net profit', signed(data?.netProfit)],
            ]}
          />
        }
      >
        <PeriodPicker value={period} onChange={onPeriod} />
      </ReportBar>
      {query.error ? (
        <Card>
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        </Card>
      ) : (
        <>
          <StatGrid className="mb-5">
            <Stat label="Sales" loading={loading} value={formatCurrency(data?.periodSales)} caption={`${plural(data?.periodSalesCount || 0, 'bill')}, GST included`} />
            <Stat label="Purchases" loading={loading} value={formatCurrency(data?.periodPurchases)} caption="GST included" />
            <Stat label="Expenses" loading={loading} value={formatCurrency(data?.expenses)} />
            <Stat
              label="Net profit"
              loading={loading}
              value={signed(data?.netProfit)}
              tone={(data?.netProfit || 0) < 0 ? 'danger' : undefined}
              caption={ofSales(data?.netProfit || 0, data?.taxableSales || 0)}
            />
          </StatGrid>
          <SalesTrend period={period} query={query} />
        </>
      )}
    </>
  );
}

interface Line {
  label: string;
  amount: number;
  /** Taken away from the line above it. */
  minus?: boolean;
  /** A result, not an entry. */
  total?: boolean;
  detail?: string;
}

/** Profit and loss, written as the sum it is. */
export function ProfitReport({ period, onPeriod }: ReportProps) {
  const query = useQuery(REPORTS.profit(period));
  const { data } = query;
  const sales = data?.revenue || 0;
  const lines: Line[] = [
    { label: 'Sales before GST', amount: sales },
    { label: 'Cost of goods sold', amount: data?.costOfGoodsSold || 0, minus: true },
    { label: 'Gross profit', amount: data?.grossProfit || 0, total: true, detail: ofSales(data?.grossProfit || 0, sales) },
    { label: 'Expenses', amount: data?.expenses || 0, minus: true },
    { label: 'Net profit', amount: data?.netProfit || 0, total: true, detail: ofSales(data?.netProfit || 0, sales) },
  ];
  const expenses = [...(data?.expenseBreakdown || [])].sort((a, b) => b.amount - a.amount);

  return (
    <>
      <ReportBar
        action={
          <ExportMenu
            title="Profit and loss"
            subtitle={describePeriod(period)}
            filename={reportFilename('profit-and-loss', period)}
            columns={[
              { header: 'Particulars', value: (line: Line) => line.label },
              { header: 'Amount', value: (line: Line) => (line.minus ? -line.amount : line.amount), as: 'money' },
            ]}
            rows={[
              ...lines.slice(0, 3),
              ...expenses.map((entry) => ({ label: `Expense: ${expenseCategoryLabel(entry.category)}`, amount: entry.amount, minus: true })),
              ...lines.slice(4),
            ]}
            disabled={!data}
          />
        }
      >
        <PeriodPicker value={period} onChange={onPeriod} />
      </ReportBar>
      {query.error ? (
        <Card>
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        </Card>
      ) : (
        <>
          <div className={cn('grid items-start gap-5 transition-opacity lg:grid-cols-2', query.isPlaceholderData && 'opacity-60')}>
            <Card>
              <CardHeader>
                <CardTitle>Profit and loss</CardTitle>
              </CardHeader>
              <CardContent>
                <dl>
                  {lines.map((line, index) => (
                    <div
                      key={line.label}
                      className={cn(
                        'flex items-baseline justify-between gap-4 py-3',
                        line.total && 'border-t border-line-strong font-semibold',
                        index === lines.length - 1 && 'border-ink pb-0 text-lg tracking-[-0.01em]',
                      )}
                    >
                      <dt className={cn(!line.total && 'text-sm text-ink-2')}>{line.label}</dt>
                      <dd className="text-right tabular-nums">
                        {query.isLoading ? (
                          <Skeleton className="h-5 w-24" />
                        ) : (
                          <>
                            <span className={cn(!line.total && 'text-sm', line.total && line.amount < 0 && 'text-danger')}>
                              {line.minus && line.amount > 0 && '−'}
                              {signed(line.amount)}
                            </span>
                            {line.detail && <span className="block text-xs font-normal tracking-normal text-ink-3">{line.detail}</span>}
                          </>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Expenses by category</CardTitle>
              </CardHeader>
              {query.isLoading ? (
                <CardContent className="space-y-5">
                  {Array.from({ length: 4 }, (_, index) => (
                    <Skeleton key={index} className="h-8 w-full" />
                  ))}
                </CardContent>
              ) : expenses.length ? (
                <CardContent>
                  <ul className="space-y-4">
                    {expenses.map((entry) => (
                      <li key={entry.category}>
                        <p className="mb-1.5 flex items-baseline justify-between gap-4 text-sm">
                          <span>{expenseCategoryLabel(entry.category)}</span>
                          <span className="tabular-nums">
                            {formatCurrency(entry.amount)}
                            <span className="ml-2 inline-block w-11 text-right text-ink-3">{formatNumber((entry.amount / data!.expenses) * 100, 0)}%</span>
                          </span>
                        </p>
                        <ShareBar share={entry.amount / expenses[0].amount} />
                      </li>
                    ))}
                  </ul>
                </CardContent>
              ) : (
                <EmptyState compact title="No expenses in these dates" description="Rent, salaries and other costs appear here by category." />
              )}
            </Card>
          </div>
          <ReportNote>Cost of goods is what each item cost on the day it was sold. Drafts and cancelled bills are left out.</ReportNote>
        </>
      )}
    </>
  );
}
