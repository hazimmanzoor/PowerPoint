'use client';

import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ExportMenu, PagedTable, ReportBar, ReportNote, type ExportColumn } from '@/components/report-parts';
import { PageHeader, PeriodPicker, QueryError, RecordLink } from '@/components/shared';
import { Card, EmptyState, Select, Stat, StatGrid, type TableColumn } from '@/components/ui';
import { paymentModeLabel, PAYMENT_MODES } from '@/lib/constants';
import { useUrlState } from '@/lib/hooks';
import { describePeriod, periodFor } from '@/lib/period';
import { reportFilename } from '@/lib/reports';
import { reportService } from '@/lib/services';
import { formatCurrency, getId, shortDate } from '@/lib/utils';
import type { CashBookEntry } from '@/lib/types';

const received = (entry: CashBookEntry) => (entry.direction === 'RECEIPT' ? entry.amount : null);
const paid = (entry: CashBookEntry) => (entry.direction === 'PAYMENT' ? entry.amount : null);
const signed = (amount: number) => formatCurrency(amount).replace('-', '−');

const EXPORT: ExportColumn<CashBookEntry>[] = [
  { header: 'Date', value: (entry) => entry.date, as: 'date' },
  { header: 'Particulars', value: (entry) => entry.particulars },
  { header: 'Mode', value: (entry) => paymentModeLabel(entry.paymentMode) },
  { header: 'Reference', value: (entry) => entry.reference },
  { header: 'In', value: received, as: 'money' },
  { header: 'Out', value: paid, as: 'money' },
  { header: 'Balance', value: (entry) => entry.movementBalance, as: 'money' },
];

const COLUMNS: TableColumn<CashBookEntry>[] = [
  {
    key: 'particulars',
    header: 'Particulars',
    fill: true,
    cell: (entry) => {
      const detail = (
        <>
          <span className="md:hidden">
            {shortDate(entry.date)} · {paymentModeLabel(entry.paymentMode)}
          </span>
          <span className="hidden md:inline">{[entry.kind === 'EXPENSE' && 'Expense', entry.reference].filter(Boolean).join(' · ')}</span>
        </>
      );
      if (entry.kind === 'TRANSACTION') {
        return (
          <RecordLink href={`/payments/${getId(entry)}`} detail={detail}>
            {entry.particulars}
          </RecordLink>
        );
      }
      return (
        <>
          <p className="truncate font-medium">{entry.particulars}</p>
          <p className="truncate text-13 text-ink-3">{detail}</p>
        </>
      );
    },
  },
  { key: 'date', header: 'Date', mobile: 'hidden', cell: (entry) => <span className="whitespace-nowrap text-ink-2">{shortDate(entry.date)}</span> },
  { key: 'mode', header: 'Mode', mobile: 'hidden', cell: (entry) => <span className="whitespace-nowrap text-ink-2">{paymentModeLabel(entry.paymentMode)}</span> },
  { key: 'in', header: 'In', align: 'right', mobile: 'hidden', cell: (entry) => (entry.direction === 'RECEIPT' ? formatCurrency(entry.amount) : '') },
  { key: 'out', header: 'Out', align: 'right', mobile: 'hidden', cell: (entry) => (entry.direction === 'PAYMENT' ? formatCurrency(entry.amount) : '') },
  {
    key: 'balance',
    header: 'Balance',
    align: 'right',
    mobile: 'value',
    cell: (entry) => (
      <>
        <span className="block font-medium md:hidden">{entry.direction === 'RECEIPT' ? `+${formatCurrency(entry.amount)}` : signed(-entry.amount)}</span>
        <span className="text-xs text-ink-3 md:text-sm md:font-medium md:text-ink">{signed(entry.movementBalance)}</span>
      </>
    ),
  },
];

export default function CashBookPage() {
  const [{ from, to, mode }, setState] = useUrlState({ mode: '', ...periodFor('month') });
  const params = { from, to, paymentMode: mode || undefined };
  const query = useQuery({ queryKey: ['reports', 'cashbook', params], queryFn: () => reportService.cashBook(params), placeholderData: keepPreviousData });
  const { data } = query;
  const totals = data?.totals;
  // Newest first on screen. The exports run from the first day, like the book itself.
  const entries = useMemo(() => [...(data?.entries || [])].reverse(), [data]);
  return (
    <>
      <PageHeader title="Cash book" description="Money in and out, in cash and through the bank." />
      <ReportBar
        action={
          <ExportMenu
            title="Cash book"
            subtitle={[describePeriod({ from, to }), mode && paymentModeLabel(mode)].filter(Boolean).join(' · ')}
            filename={reportFilename('cash-book', { from, to })}
            columns={EXPORT}
            rows={data?.entries || []}
            disabled={!data}
            summary={[
              ['Money in', formatCurrency(totals?.receipts)],
              ['Money out', formatCurrency(totals?.payments)],
              ['Difference', signed(totals?.netMovement || 0)],
            ]}
          />
        }
      >
        <PeriodPicker value={{ from, to }} onChange={setState} />
        <Select
          aria-label="Payment mode"
          containerClassName="w-40"
          value={mode}
          onChange={(event) => setState({ mode: event.target.value })}
          options={[{ value: '', label: 'All modes' }, ...PAYMENT_MODES]}
        />
      </ReportBar>
      <StatGrid columns={3} className="mb-5">
        <Stat label="Money in" loading={query.isLoading} value={formatCurrency(totals?.receipts)} />
        <Stat label="Money out" loading={query.isLoading} value={formatCurrency(totals?.payments)} />
        <Stat label="Difference" loading={query.isLoading} value={signed(totals?.netMovement || 0)} tone={(totals?.netMovement || 0) < 0 ? 'danger' : undefined} />
      </StatGrid>
      <Card className="overflow-hidden">
        {query.error ? (
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        ) : (
          <PagedTable
            caption="Cash book"
            columns={COLUMNS}
            data={entries}
            keyExtractor={getId}
            loading={query.isLoading}
            refreshing={query.isPlaceholderData}
            empty={<EmptyState compact title="No money moved in these dates" description="Payments received, payments made and expenses appear here." />}
          />
        )}
      </Card>
      <ReportNote>The balance starts at zero on the first day shown, because the app does not hold your opening cash or bank balance. Unpaid bills are not included.</ReportNote>
    </>
  );
}
