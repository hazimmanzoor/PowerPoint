'use client';

import { useMemo, useState, type ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Table2 } from 'lucide-react';
import { SalesChart } from './sales-chart';
import { QueryError } from './shared';
import { Button, Card, CardHeader, CardTitle, EmptyState, Skeleton } from './ui';
import type { Period } from '@/lib/period';
import { useCan } from '@/lib/permissions';
import { addDays, cn, formatCurrency, formatDate, plural, today } from '@/lib/utils';
import type { DashboardData } from '@/lib/types';

interface Step {
  date: string;
  value: number;
  profit: number;
}
/** More days than this are added up by month, so the bars stay wide enough to read. */
const MOST_DAYS = 62;

/** The API lists only days with sales. A quiet day or month still belongs on the chart, as a gap. */
function fillGaps(series: DashboardData['revenueSeries'], period: Period): { byMonth: boolean; steps: Step[] } {
  const to = period.to || today();
  const from = period.from || series[0]?.date || to;
  const byMonth = addDays(from, MOST_DAYS) <= to;
  const key = (date: string) => (byMonth ? `${date.slice(0, 7)}-01` : date);
  const next = (date: string) => (byMonth ? key(addDays(date, 31)) : addDays(date, 1));

  const totals = new Map<string, Step>();
  for (const day of series) {
    const date = key(day.date);
    const step = totals.get(date) || { date, value: 0, profit: 0 };
    totals.set(date, { date, value: step.value + day.revenue, profit: step.profit + (day.profit || 0) });
  }
  const steps: Step[] = [];
  for (let date = key(from); date <= to && steps.length < 400; date = next(date)) steps.push(totals.get(date) || { date, value: 0, profit: 0 });
  return { byMonth, steps };
}

/** Completed sales over a period, as a chart or as a table. */
export function SalesTrend({
  period,
  query,
  control,
  withTotal = false,
}: {
  period: Period;
  query: UseQueryResult<DashboardData>;
  control?: ReactNode;
  /** Writes the total above the chart, where no other figure on the page says it. */
  withTotal?: boolean;
}) {
  const can = useCan();
  const [asTable, setAsTable] = useState(false);
  const { data } = query;
  const { byMonth, steps } = useMemo(() => fillGaps(data?.revenueSeries || [], { from: period.from, to: period.to }), [data, period.from, period.to]);
  const hasSales = steps.some((step) => step.value > 0);
  const name = (date: string) => formatDate(date, byMonth ? { month: 'long', year: 'numeric' } : { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <Card className="flex min-w-0 flex-col">
      <CardHeader className="flex-wrap">
        <CardTitle>Sales by {byMonth ? 'month' : 'day'}</CardTitle>
        <div className="-my-1 flex items-center gap-1">
          <Button variant="ghost" size="icon" className="!h-9 !w-9" aria-pressed={asTable} aria-label={asTable ? 'Show as chart' : 'Show as table'} onClick={() => setAsTable((value) => !value)}>
            <Table2 className={cn('h-4 w-4', asTable && 'text-ink')} />
          </Button>
          {control}
        </div>
      </CardHeader>
      {query.error ? (
        <QueryError error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <div className="flex flex-1 flex-col gap-5 p-4 sm:p-5">
          {withTotal && (
            <div>
              {data ? (
                <>
                  <p className="text-2xl font-semibold tracking-[-0.02em]">{formatCurrency(data.periodSales)}</p>
                  <p className="mt-0.5 text-13 text-ink-3">{plural(data.periodSalesCount, 'bill')}, GST included</p>
                </>
              ) : (
                <Skeleton className="h-12 w-44" />
              )}
            </div>
          )}
          {query.isLoading ? (
            <Skeleton className="h-[232px] w-full" />
          ) : !hasSales ? (
            <EmptyState compact title="No sales in these dates" description={`Completed bills appear here, ${byMonth ? 'month by month' : 'day by day'}.`} />
          ) : asTable ? (
            <div className="max-h-[232px] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-surface">
                  <tr className="border-b border-line text-left text-13 text-ink-3">
                    <th className="py-2 font-medium">{byMonth ? 'Month' : 'Day'}</th>
                    <th className="py-2 text-right font-medium">Sales</th>
                    {can.finance && <th className="py-2 text-right font-medium">Gross profit</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums">
                  {[...steps].reverse().map((step) => (
                    <tr key={step.date}>
                      <td className="py-2">{name(step.date)}</td>
                      <td className="py-2 text-right">{formatCurrency(step.value)}</td>
                      {can.finance && <td className="py-2 text-right text-ink-2">{formatCurrency(step.profit)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <SalesChart data={steps} unit={byMonth ? 'month' : 'day'} dimmed={query.isPlaceholderData} />
          )}
        </div>
      )}
    </Card>
  );
}
