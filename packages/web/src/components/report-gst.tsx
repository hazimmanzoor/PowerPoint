'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExportMenu, PagedTable, ReportBar, ReportNote, type ExportColumn } from './report-parts';
import { PeriodPicker, QueryError, RecordLink } from './shared';
import { Card, EmptyState, Segmented, Stat, StatGrid, Table, type TableColumn } from './ui';
import { describePeriod, type Period } from '@/lib/period';
import { reportFilename, REPORTS } from '@/lib/reports';
import { cn, formatCurrency, formatNumber, round, shortDate } from '@/lib/utils';
import type { GstReportRow, TaxTotals } from '@/lib/types';

export interface ReportProps {
  period: Period;
  onPeriod: (period: Period) => void;
}
const sum = <T,>(rows: T[], value: (row: T) => number) => round(rows.reduce((total, row) => total + value(row), 0));

const GSTR1_EXPORT: ExportColumn<GstReportRow>[] = [
  { header: 'GSTIN', value: (row) => row.gstin },
  { header: 'Party', value: (row) => row.partyName },
  { header: 'Invoice', value: (row) => row.invoiceNumber },
  { header: 'Date', value: (row) => row.invoiceDate, as: 'date' },
  { header: 'Invoice value', value: (row) => row.invoiceValue, as: 'money' },
  { header: 'Place of supply', value: (row) => row.placeOfSupply },
  { header: 'Rate', value: (row) => row.gstRate, as: 'percent' },
  { header: 'Taxable', value: (row) => row.taxable, as: 'money' },
  { header: 'CGST', value: (row) => row.cgst, as: 'money' },
  { header: 'SGST', value: (row) => row.sgst, as: 'money' },
  { header: 'IGST', value: (row) => row.igst, as: 'money' },
];

/** Sales invoice by invoice, one line for each GST rate, the way GSTR-1 asks for them. */
export function Gstr1Report({ period, onPeriod }: ReportProps) {
  const [kind, setKind] = useState<'all' | 'b2b' | 'b2c'>('all');
  const query = useQuery(REPORTS.gstr1(period));
  const rows = useMemo(() => (query.data || []).filter((row) => kind === 'all' || !!row.gstin === (kind === 'b2b')), [query.data, kind]);
  const totals = useMemo(() => {
    // An invoice with two rates is on two lines, but counts once.
    const invoices = [...new Map(rows.map((row) => [row.invoiceId, row])).values()];
    return {
      invoices: invoices.length,
      value: sum(invoices, (row) => row.invoiceValue),
      taxable: sum(rows, (row) => row.taxable),
      cgst: sum(rows, (row) => row.cgst),
      sgst: sum(rows, (row) => row.sgst),
      igst: sum(rows, (row) => row.igst),
    };
  }, [rows]);
  const tax = round(totals.cgst + totals.sgst + totals.igst);

  const amount = (key: string, header: string, value: (row: GstReportRow) => number, extra?: Partial<TableColumn<GstReportRow>>): TableColumn<GstReportRow> => ({
    key,
    header,
    align: 'right',
    cell: (row) => <span className={cn(!value(row) && 'text-ink-3')}>{formatCurrency(value(row))}</span>,
    ...extra,
  });
  const columns: TableColumn<GstReportRow>[] = [
    {
      key: 'invoice',
      header: 'Invoice',
      cell: (row) => (
        <RecordLink
          href={`/sales/${row.invoiceId}`}
          detail={
            <>
              {shortDate(row.invoiceDate)}
              <span className="md:hidden"> · {row.partyName}</span>
            </>
          }
        >
          {row.invoiceNumber}
        </RecordLink>
      ),
    },
    {
      key: 'party',
      header: 'Party',
      fill: true,
      mobile: 'hidden',
      cell: (row) => (
        <>
          <p className="truncate">{row.partyName}</p>
          <p className="truncate text-13 text-ink-3">{row.gstin || 'No GSTIN'}</p>
        </>
      ),
    },
    { key: 'place', header: 'Place of supply', hideBelow: '2xl', mobile: 'hidden', cell: (row) => <span className="text-ink-2">{row.placeOfSupply || '—'}</span> },
    { key: 'rate', header: 'Rate', align: 'right', cell: (row) => `${formatNumber(row.gstRate)}%` },
    amount('taxable', 'Taxable', (row) => row.taxable),
    amount('cgst', 'CGST', (row) => row.cgst, { hideBelow: 'xl' }),
    amount('sgst', 'SGST', (row) => row.sgst, { hideBelow: 'xl' }),
    amount('igst', 'IGST', (row) => row.igst, { hideBelow: 'xl' }),
    amount('value', 'Invoice value', (row) => row.invoiceValue, { mobile: 'value', className: 'font-medium' }),
  ];

  return (
    <>
      <ReportBar
        action={
          <ExportMenu
            title="GSTR-1 sales"
            subtitle={describePeriod(period)}
            filename={reportFilename('gstr-1', period)}
            columns={GSTR1_EXPORT}
            rows={rows}
            disabled={!query.data}
            summary={[
              ['Invoices', formatNumber(totals.invoices)],
              ['Taxable value', formatCurrency(totals.taxable)],
              ['GST', formatCurrency(tax)],
              ['Invoice value', formatCurrency(totals.value)],
            ]}
          />
        }
      >
        <PeriodPicker value={period} onChange={onPeriod} />
        <Segmented
          label="Customers"
          hideLabel
          value={kind}
          onChange={setKind}
          options={[
            { value: 'all', label: 'All' },
            { value: 'b2b', label: 'With GSTIN' },
            { value: 'b2c', label: 'Without' },
          ]}
        />
      </ReportBar>
      <StatGrid className="mb-5">
        <Stat label="Invoices" loading={query.isLoading} value={formatNumber(totals.invoices)} />
        <Stat label="Taxable value" loading={query.isLoading} value={formatCurrency(totals.taxable)} />
        <Stat label="GST" loading={query.isLoading} value={formatCurrency(tax)} />
        <Stat label="Invoice value" loading={query.isLoading} value={formatCurrency(totals.value)} />
      </StatGrid>
      <Card className="overflow-hidden">
        {query.error ? (
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        ) : (
          <PagedTable
            caption="GSTR-1 sales"
            columns={columns}
            data={rows}
            keyExtractor={(row) => row.id}
            loading={query.isLoading}
            refreshing={query.isPlaceholderData}
            empty={<EmptyState compact title="No invoices in these dates" description="Completed sales appear here, one line for each GST rate." />}
          />
        )}
      </Card>
    </>
  );
}

interface TaxRow {
  label: string;
  tax: TaxTotals;
  total?: boolean;
}
const TAX_EXPORT: ExportColumn<TaxRow>[] = [
  { header: 'Particulars', value: (row) => row.label },
  { header: 'Taxable value', value: (row) => (row.total ? '' : row.tax.taxable), as: 'money' },
  { header: 'CGST', value: (row) => row.tax.cgst, as: 'money' },
  { header: 'SGST', value: (row) => row.tax.sgst, as: 'money' },
  { header: 'IGST', value: (row) => row.tax.igst, as: 'money' },
  { header: 'Total GST', value: (row) => row.tax.total, as: 'money' },
];

/** GST charged on sales, less GST paid on purchases. */
export function Gstr3bReport({ period, onPeriod }: ReportProps) {
  const query = useQuery(REPORTS.gstr3b(period));
  const { data } = query;
  const net = data?.net.total || 0;
  const netLabel = net < 0 ? 'Credit left over' : 'GST to pay';
  const rows: TaxRow[] = data
    ? [
        { label: 'GST on sales', tax: data.sales },
        { label: 'Credit on purchases', tax: data.purchases },
        { label: netLabel, tax: data.net, total: true },
      ]
    : [];
  const amount = (key: keyof TaxTotals, header: string): TableColumn<TaxRow> => ({
    key,
    header,
    align: 'right',
    mobile: key === 'total' ? 'value' : 'detail',
    cell: (row) => (key === 'taxable' && row.total ? '' : <span className={cn(row.total && 'font-semibold')}>{formatCurrency(row.tax[key]).replace('-', '−')}</span>),
  });

  return (
    <>
      <ReportBar
        action={
          <ExportMenu
            title="GSTR-3B summary"
            subtitle={describePeriod(period)}
            filename={reportFilename('gstr-3b', period)}
            columns={TAX_EXPORT}
            rows={rows}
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
          <StatGrid columns={3} className="mb-5">
            <Stat label="GST on sales" loading={query.isLoading} value={formatCurrency(data?.sales.total)} caption={`On ${formatCurrency(data?.sales.taxable)}`} />
            <Stat label="Credit on purchases" loading={query.isLoading} value={formatCurrency(data?.purchases.total)} caption={`On ${formatCurrency(data?.purchases.taxable)}`} />
            <Stat label={netLabel} loading={query.isLoading} value={formatCurrency(Math.abs(net))} caption={net < 0 ? 'Carried to the next return' : undefined} />
          </StatGrid>
          <Card className="overflow-hidden">
            <Table
              caption="GST by tax"
              columns={[
                { key: 'label', header: 'Particulars', fill: true, cell: (row) => <span className={row.total ? 'font-semibold' : 'font-medium'}>{row.label}</span> },
                amount('taxable', 'Taxable value'),
                amount('cgst', 'CGST'),
                amount('sgst', 'SGST'),
                amount('igst', 'IGST'),
                amount('total', 'Total GST'),
              ]}
              data={rows}
              keyExtractor={(row) => row.label}
              loading={query.isLoading}
              refreshing={query.isPlaceholderData}
              skeletonRows={3}
            />
          </Card>
          <ReportNote>
            A summary to check your return against, not the return itself. Compare the credit with GSTR-2B, and add reverse-charge, exempt and nil-rated supplies on the GST portal.
          </ReportNote>
        </>
      )}
    </>
  );
}
