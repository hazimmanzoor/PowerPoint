'use client';

import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ExportMenu, PagedTable, ReportBar, ReportNote, type ExportColumn } from '@/components/report-parts';
import { PageHeader, PeriodPicker, QueryError, RecordLink } from '@/components/shared';
import { Card, EmptyState, Stat, StatGrid, type TableColumn } from '@/components/ui';
import { paymentModeLabel } from '@/lib/constants';
import { useUrlState } from '@/lib/hooks';
import { describePeriod, periodFor } from '@/lib/period';
import { reportFilename } from '@/lib/reports';
import { reportService } from '@/lib/services';
import { formatCurrency, getId, shortDate, titleCase } from '@/lib/utils';
import type { DayBookEntry } from '@/lib/types';

const PAGES: Partial<Record<DayBookEntry['type'], string>> = { SALE: '/sales', PURCHASE: '/purchases', RECEIPT: '/payments', PAYMENT: '/payments', ADJUSTMENT: '/payments' };
const mode = (entry: DayBookEntry) => (entry.paymentMode && entry.type !== 'ADJUSTMENT' ? paymentModeLabel(entry.paymentMode) : '');

const EXPORT: ExportColumn<DayBookEntry>[] = [
  { header: 'Date', value: (entry) => entry.date, as: 'date' },
  { header: 'Entry', value: (entry) => titleCase(entry.type) },
  { header: 'Particulars', value: (entry) => entry.party },
  { header: 'Reference', value: (entry) => entry.reference },
  { header: 'Mode', value: mode },
  { header: 'Amount', value: (entry) => entry.amount, as: 'money' },
];

const COLUMNS: TableColumn<DayBookEntry>[] = [
  {
    key: 'party',
    header: 'Particulars',
    fill: true,
    cell: (entry) => {
      const page = PAGES[entry.type];
      const detail = (
        <>
          <span className="md:hidden">
            {shortDate(entry.date)} · {titleCase(entry.type)}
          </span>
          <span className="hidden md:inline">{[entry.reference, mode(entry)].filter(Boolean).join(' · ')}</span>
        </>
      );
      return page ? (
        <RecordLink href={`${page}/${getId(entry)}`} detail={detail}>
          {entry.party}
        </RecordLink>
      ) : (
        <>
          <p className="truncate font-medium">{entry.party}</p>
          <p className="truncate text-13 text-ink-3">{detail}</p>
        </>
      );
    },
  },
  { key: 'type', header: 'Entry', mobile: 'hidden', cell: (entry) => <span className="text-ink-2">{titleCase(entry.type)}</span> },
  { key: 'date', header: 'Date', mobile: 'hidden', cell: (entry) => <span className="whitespace-nowrap text-ink-2">{shortDate(entry.date)}</span> },
  { key: 'amount', header: 'Amount', align: 'right', mobile: 'value', cell: (entry) => <span className="font-medium">{formatCurrency(entry.amount).replace('-', '−')}</span> },
];

export default function DayBookPage() {
  const [{ from, to }, setState] = useUrlState({ ...periodFor('month') });
  const query = useQuery({ queryKey: ['reports', 'daybook', from, to], queryFn: () => reportService.dayBook({ from, to }), placeholderData: keepPreviousData });
  const { data } = query;
  const totals = data?.totals;
  const entries = useMemo(() => [...(data?.entries || [])].reverse(), [data]);
  const figures: Array<[string, number | undefined]> = [
    ['Sales', totals?.sales],
    ['Purchases', totals?.purchases],
    ['Received', totals?.receipts],
    ['Paid', totals?.payments],
    ['Expenses', totals?.expenses],
  ];
  return (
    <>
      <PageHeader title="Day book" description="Every bill, payment and expense in the order it happened." />
      <ReportBar
        action={
          <ExportMenu
            title="Day book"
            subtitle={describePeriod({ from, to })}
            filename={reportFilename('day-book', { from, to })}
            columns={EXPORT}
            rows={data?.entries || []}
            disabled={!data}
            summary={figures.map(([label, amount]) => [label, formatCurrency(amount)])}
          />
        }
      >
        <PeriodPicker value={{ from, to }} onChange={setState} />
      </ReportBar>
      <StatGrid columns={5} className="mb-5">
        {figures.map(([label, amount]) => (
          <Stat key={label} label={label} loading={query.isLoading} value={formatCurrency(amount)} />
        ))}
      </StatGrid>
      <Card className="overflow-hidden">
        {query.error ? (
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        ) : (
          <PagedTable
            caption="Day book"
            columns={COLUMNS}
            data={entries}
            keyExtractor={(entry) => `${entry.type}-${getId(entry)}`}
            loading={query.isLoading}
            refreshing={query.isPlaceholderData}
            empty={<EmptyState compact title="Nothing recorded in these dates" description="Choose other dates, or come back once the first bill is saved." />}
          />
        )}
      </Card>
      <ReportNote>A bill and its payment are two entries, so the amounts are not meant to be added up. The cash book shows money only.</ReportNote>
    </>
  );
}
