'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Ban, Download, Eye, MoreHorizontal, Pencil, Plus, ShoppingBag } from 'lucide-react';
import { ConfirmRecords, RecordList, useRecordList } from '@/components/record-list';
import { BillTotal, PageHeader, PeriodPicker, RecordLink, StatusBadge } from '@/components/shared';
import { Button, ButtonLink, DropdownMenu, FilterPopover, Select, Stat, StatGrid, type TableColumn } from '@/components/ui';
import { billStatus, purchaseNumber } from '@/lib/bills';
import { paymentModeLabel } from '@/lib/constants';
import { purchasePdf } from '@/lib/documents';
import { useCan } from '@/lib/permissions';
import { dashboardService, purchaseService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { usePdf } from '@/lib/use-pdf';
import { formatCurrency, getId, plural, shortDate } from '@/lib/utils';
import type { Purchase } from '@/lib/types';

const TABS = [
  { value: 'all', label: 'All' },
  { value: 'completed', label: 'Completed', status: 'COMPLETED' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'drafts', label: 'Drafts', status: 'DRAFT' },
  { value: 'cancelled', label: 'Cancelled', status: 'CANCELLED' },
];

export default function PurchasesPage() {
  const router = useRouter();
  const can = useCan();
  const shop = useStore((state) => state.shop);
  const pdf = usePdf();
  const [cancelling, setCancelling] = useState<Purchase[]>([]);
  const list = useRecordList<Purchase, { tab: string; payment: string; from: string; to: string }>({
    name: 'purchases',
    load: purchaseService.list,
    filters: { tab: 'all', payment: '', from: '', to: '' },
    toParams: ({ tab, payment, from, to }) => ({
      status: TABS.find((option) => option.value === tab)?.status,
      hasBalance: tab === 'unpaid' || undefined,
      paymentType: payment || undefined,
      from: from || undefined,
      to: to || undefined,
    }),
  });
  const { state, filter } = list;
  const summary = useQuery({ queryKey: ['dashboard'], queryFn: () => dashboardService.get() });

  const columns: TableColumn<Purchase>[] = [
    {
      key: 'bill',
      header: 'Bill',
      cell: (purchase) => (
        <RecordLink
          href={`/purchases/${getId(purchase)}`}
          detail={
            <span className="md:hidden">
              {purchase.supplier?.name} · {shortDate(purchase.invoiceDate)}
            </span>
          }
        >
          {purchaseNumber(purchase)}
        </RecordLink>
      ),
    },
    {
      key: 'supplier',
      header: 'Supplier',
      fill: true,
      mobile: 'hidden',
      cell: (purchase) => (
        <>
          {purchase.supplier?.name || '—'}
          {purchase.supplier?.gstin && <span className="ml-2 text-ink-3">{purchase.supplier.gstin}</span>}
        </>
      ),
    },
    { key: 'date', header: 'Date', mobile: 'hidden', cell: (purchase) => <span className="whitespace-nowrap text-ink-2">{shortDate(purchase.invoiceDate)}</span> },
    {
      key: 'payment',
      header: 'Payment',
      hideBelow: 'lg',
      mobile: 'hidden',
      cell: (purchase) => <span className="whitespace-nowrap text-ink-2">{purchase.paymentType === 'CREDIT' ? 'Credit' : paymentModeLabel(purchase.paymentMode)}</span>,
    },
    { key: 'status', header: 'Status', mobile: 'hidden', cell: (purchase) => <StatusBadge status={billStatus(purchase)} /> },
    { key: 'total', header: 'Total', align: 'right', mobile: 'value', cell: (purchase) => <BillTotal bill={purchase} /> },
    {
      key: 'menu',
      header: '',
      cell: (purchase) => (
        <DropdownMenu
          label={`Actions for ${purchaseNumber(purchase)}`}
          trigger={<MoreHorizontal className="h-4 w-4" />}
          items={[
            { label: 'View bill', icon: <Eye />, onClick: () => router.push(`/purchases/${getId(purchase)}`) },
            { label: 'Download PDF', icon: <Download />, onClick: () => void pdf.download(purchasePdf(purchase, shop)) },
            {
              label: purchase.status === 'DRAFT' ? 'Continue this bill' : 'Edit bill',
              icon: <Pencil />,
              onClick: () => router.push(`/purchases/${getId(purchase)}/edit`),
              hidden: purchase.status === 'CANCELLED' || !can.buy,
            },
            {
              label: purchase.status === 'DRAFT' ? 'Discard draft' : 'Cancel bill',
              icon: <Ban />,
              danger: true,
              onClick: () => setCancelling([purchase]),
              hidden: purchase.status === 'CANCELLED' || !can.buy,
            },
          ]}
        />
      ),
    },
  ];

  const cancellable = list.selected.filter((purchase) => purchase.status !== 'CANCELLED');
  const one = cancelling.length === 1 ? cancelling[0] : undefined;
  const draftsOnly = cancelling.length > 0 && cancelling.every((purchase) => purchase.status === 'DRAFT');

  return (
    <>
      <PageHeader
        title="Purchases"
        actions={
          <>
            <ButtonLink href="/suppliers" variant="secondary">
              Suppliers
            </ButtonLink>
            {can.buy && (
              <ButtonLink href="/purchases/new" leftIcon={<Plus className="h-4 w-4" />}>
                New purchase
              </ButtonLink>
            )}
          </>
        }
      />
      <StatGrid columns={3} className="mb-5 grid-cols-2 sm:mb-6">
        <Stat label="Today" loading={summary.isLoading} value={formatCurrency(summary.data?.todayPurchases)} caption={plural(summary.data?.todayPurchasesCount || 0, 'bill')} />
        <Stat label="To pay" loading={summary.isLoading} value={formatCurrency(summary.data?.totalPayables)} caption="Owed to suppliers" />
        <Stat label="This month" className="hidden sm:block" loading={summary.isLoading} value={formatCurrency(summary.data?.periodPurchases)} caption="GST included" />
      </StatGrid>

      <RecordList
        list={list}
        caption="Purchases"
        columns={columns}
        onOpen={(purchase) => router.push(`/purchases/${getId(purchase)}`)}
        tabs={{ items: TABS, value: state.tab, onChange: (tab) => filter({ tab }) }}
        search="Bill number, supplier, GSTIN, item or amount"
        filters={
          <>
            <PeriodPicker allowAll value={{ from: state.from, to: state.to }} onChange={({ from, to }) => filter({ from, to })} />
            <FilterPopover activeCount={Number(!!state.payment)} onReset={() => filter({ payment: '' })}>
              <Select
                label="Payment"
                value={state.payment}
                onChange={(event) => filter({ payment: event.target.value })}
                options={[
                  { value: '', label: 'Any' },
                  { value: 'CASH', label: 'Paid on purchase' },
                  { value: 'CREDIT', label: 'On credit' },
                ]}
              />
            </FilterPopover>
          </>
        }
        selectable={can.buy}
        rowLabel={purchaseNumber}
        bulkActions={
          <Button size="sm" variant="outline" disabled={!cancellable.length} onClick={() => setCancelling(cancellable)}>
            Cancel {plural(cancellable.length, 'bill')}
          </Button>
        }
        noMatch="No matching purchases"
        empty={{
          icon: <ShoppingBag />,
          title: 'No purchases yet',
          description: 'Enter a supplier bill to add its stock and keep track of what you owe.',
          action: can.buy && <ButtonLink href="/purchases/new">New purchase</ButtonLink>,
        }}
      />

      <ConfirmRecords
        targets={cancelling}
        onClose={() => setCancelling([])}
        run={(purchase) => purchaseService.cancel(getId(purchase))}
        onDone={() => list.setSelectedIds([])}
        title={draftsOnly ? (one ? 'Discard this draft?' : `Discard ${cancelling.length} drafts?`) : one ? `Cancel bill ${purchaseNumber(one)}?` : `Cancel ${cancelling.length} purchases?`}
        description={
          draftsOnly
            ? 'Drafts have not changed any stock or balance. Discarded drafts move to Cancelled and cannot be reopened.'
            : 'The stock it added is taken out again and the unpaid amount comes off what you owe. Payments already made stay in your cash book. This cannot be undone.'
        }
        confirmLabel={draftsOnly ? 'Discard' : one ? 'Cancel bill' : 'Cancel purchases'}
        success={(count) => (draftsOnly ? (count === 1 ? 'Draft discarded' : `${count} drafts discarded`) : count === 1 ? 'Purchase cancelled' : `${count} purchases cancelled`)}
        failure="Some purchases were not cancelled"
      />
    </>
  );
}
