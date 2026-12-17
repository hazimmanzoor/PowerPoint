'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Ban, Download, Eye, MoreHorizontal, Pencil, Plus, ReceiptText } from 'lucide-react';
import { ConfirmRecords, RecordList, useRecordList } from '@/components/record-list';
import { BillTotal, PageHeader, PeriodPicker, RecordLink, StatusBadge } from '@/components/shared';
import { Button, ButtonLink, DropdownMenu, FilterPopover, Select, Stat, StatGrid, type TableColumn } from '@/components/ui';
import { billStatus, customerName } from '@/lib/bills';
import { paymentModeLabel } from '@/lib/constants';
import { salePdf } from '@/lib/documents';
import { useCan } from '@/lib/permissions';
import { dashboardService, saleService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { usePdf } from '@/lib/use-pdf';
import { formatCurrency, getId, plural, shortDate } from '@/lib/utils';
import type { Sale } from '@/lib/types';

const TABS = [
  { value: 'all', label: 'All' },
  { value: 'completed', label: 'Completed', status: 'COMPLETED' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'drafts', label: 'Drafts', status: 'DRAFT' },
  { value: 'cancelled', label: 'Cancelled', status: 'CANCELLED' },
];

export default function SalesPage() {
  const router = useRouter();
  const can = useCan();
  const shop = useStore((state) => state.shop);
  const pdf = usePdf();
  const [cancelling, setCancelling] = useState<Sale[]>([]);
  const list = useRecordList<Sale, { tab: string; payment: string; gst: string; from: string; to: string }>({
    name: 'sales',
    load: saleService.list,
    filters: { tab: 'all', payment: '', gst: '', from: '', to: '' },
    toParams: ({ tab, payment, gst, from, to }) => ({
      status: TABS.find((option) => option.value === tab)?.status,
      hasBalance: tab === 'unpaid' || undefined,
      paymentType: payment || undefined,
      gstType: gst || undefined,
      from: from || undefined,
      to: to || undefined,
    }),
  });
  const { state, filter } = list;
  const summary = useQuery({ queryKey: ['dashboard'], queryFn: () => dashboardService.get() });

  const columns: TableColumn<Sale>[] = [
    {
      key: 'invoice',
      header: 'Invoice',
      cell: (sale) => (
        <RecordLink
          href={`/sales/${getId(sale)}`}
          detail={
            <span className="md:hidden">
              {customerName(sale)} · {shortDate(sale.invoiceDate)}
            </span>
          }
        >
          {sale.invoiceNumber}
        </RecordLink>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      fill: true,
      mobile: 'hidden',
      cell: (sale) => (
        <>
          {customerName(sale)}
          {(sale.customer?.phone || sale.customerPhone) && <span className="ml-2 text-ink-3">{sale.customer?.phone || sale.customerPhone}</span>}
        </>
      ),
    },
    { key: 'date', header: 'Date', mobile: 'hidden', cell: (sale) => <span className="whitespace-nowrap text-ink-2">{shortDate(sale.invoiceDate)}</span> },
    {
      key: 'payment',
      header: 'Payment',
      hideBelow: 'lg',
      mobile: 'hidden',
      cell: (sale) => <span className="whitespace-nowrap text-ink-2">{sale.paymentType === 'CREDIT' ? 'Credit' : paymentModeLabel(sale.paymentMode)}</span>,
    },
    { key: 'status', header: 'Status', mobile: 'hidden', cell: (sale) => <StatusBadge status={billStatus(sale)} /> },
    { key: 'total', header: 'Total', align: 'right', mobile: 'value', cell: (sale) => <BillTotal bill={sale} /> },
    {
      key: 'menu',
      header: '',
      cell: (sale) => (
        <DropdownMenu
          label={`Actions for ${sale.invoiceNumber}`}
          trigger={<MoreHorizontal className="h-4 w-4" />}
          items={[
            { label: 'View invoice', icon: <Eye />, onClick: () => router.push(`/sales/${getId(sale)}`) },
            { label: 'Download PDF', icon: <Download />, onClick: () => void pdf.download(salePdf(sale, shop)) },
            {
              label: sale.status === 'DRAFT' ? 'Continue this bill' : 'Edit invoice',
              icon: <Pencil />,
              onClick: () => router.push(`/sales/${getId(sale)}/edit`),
              hidden: sale.status === 'CANCELLED' || !can.sell,
            },
            {
              label: sale.status === 'DRAFT' ? 'Discard draft' : 'Cancel invoice',
              icon: <Ban />,
              danger: true,
              onClick: () => setCancelling([sale]),
              hidden: sale.status === 'CANCELLED' || !(sale.status === 'DRAFT' ? can.sell : can.manage),
            },
          ]}
        />
      ),
    },
  ];

  const cancellable = list.selected.filter((sale) => sale.status !== 'CANCELLED');
  const one = cancelling.length === 1 ? cancelling[0] : undefined;
  const draftsOnly = cancelling.length > 0 && cancelling.every((sale) => sale.status === 'DRAFT');

  return (
    <>
      <PageHeader
        title="Sales & invoices"
        actions={
          <>
            {can.finance && (
              <ButtonLink href="/reports?tab=gstr1" variant="secondary">
                GST reports
              </ButtonLink>
            )}
            {can.sell && (
              <ButtonLink href="/sales/new" className="lg:hidden" leftIcon={<Plus className="h-4 w-4" />}>
                New sale
              </ButtonLink>
            )}
          </>
        }
      />
      <StatGrid columns={3} className="mb-5 grid-cols-2 sm:mb-6">
        <Stat label="Today" loading={summary.isLoading} value={formatCurrency(summary.data?.todaySales)} caption={plural(summary.data?.todaySalesCount || 0, 'bill')} />
        <Stat label="To collect" loading={summary.isLoading} value={formatCurrency(summary.data?.totalReceivables)} caption="Owed by customers" />
        <Stat label="This month" className="hidden sm:block" loading={summary.isLoading} value={formatCurrency(summary.data?.periodSales)} caption={plural(summary.data?.periodSalesCount || 0, 'bill')} />
      </StatGrid>

      <RecordList
        list={list}
        caption="Sales"
        columns={columns}
        onOpen={(sale) => router.push(`/sales/${getId(sale)}`)}
        tabs={{ items: TABS, value: state.tab, onChange: (tab) => filter({ tab }) }}
        search="Invoice, customer, phone, item or amount"
        filters={
          <>
            <PeriodPicker allowAll value={{ from: state.from, to: state.to }} onChange={({ from, to }) => filter({ from, to })} />
            <FilterPopover activeCount={Number(!!state.payment) + Number(!!state.gst)} onReset={() => filter({ payment: '', gst: '' })}>
              <Select
                label="Payment"
                value={state.payment}
                onChange={(event) => filter({ payment: event.target.value })}
                options={[
                  { value: '', label: 'Any' },
                  { value: 'CASH', label: 'Paid at the counter' },
                  { value: 'CREDIT', label: 'On credit' },
                ]}
              />
              <Select
                label="GST"
                value={state.gst}
                onChange={(event) => filter({ gst: event.target.value })}
                options={[
                  { value: '', label: 'Any' },
                  { value: 'INTRA', label: 'Within the state (CGST + SGST)' },
                  { value: 'INTER', label: 'Another state (IGST)' },
                ]}
              />
            </FilterPopover>
          </>
        }
        selectable={can.manage}
        rowLabel={(sale) => sale.invoiceNumber}
        bulkActions={
          <Button size="sm" variant="outline" disabled={!cancellable.length} onClick={() => setCancelling(cancellable)}>
            Cancel {plural(cancellable.length, 'invoice')}
          </Button>
        }
        noMatch="No matching invoices"
        empty={{
          icon: <ReceiptText />,
          title: 'Make your first sale',
          description: 'Every bill you make is kept here, with its payments and GST.',
          action: can.sell && <ButtonLink href="/sales/new">New sale</ButtonLink>,
        }}
      />

      <ConfirmRecords
        targets={cancelling}
        onClose={() => setCancelling([])}
        run={(sale) => saleService.cancel(getId(sale))}
        onDone={() => list.setSelectedIds([])}
        title={draftsOnly ? (one ? 'Discard this draft?' : `Discard ${cancelling.length} drafts?`) : one ? `Cancel invoice ${one.invoiceNumber}?` : `Cancel ${cancelling.length} invoices?`}
        description={
          draftsOnly
            ? 'Drafts have not changed any stock or balance. Discarded drafts move to Cancelled and cannot be reopened.'
            : 'The stock is put back and the unpaid amount comes off the customer’s balance. Payments already received stay in your cash book. This cannot be undone.'
        }
        confirmLabel={draftsOnly ? 'Discard' : one ? 'Cancel invoice' : 'Cancel invoices'}
        success={(count) => (draftsOnly ? (count === 1 ? 'Draft discarded' : `${count} drafts discarded`) : count === 1 ? 'Invoice cancelled' : `${count} invoices cancelled`)}
        failure="Some invoices were not cancelled"
      />
    </>
  );
}
