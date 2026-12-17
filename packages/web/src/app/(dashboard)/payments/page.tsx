'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Eye, MessageCircle, MoreHorizontal, Pencil, Plus, Printer, Trash2, WalletCards } from 'lucide-react';
import { PaymentFormModal } from '@/components/payment-form';
import { DeletePayments } from '@/components/delete-payments';
import { RecordList, useRecordList } from '@/components/record-list';
import { PageHeader, PeriodPicker, RecordLink } from '@/components/shared';
import { Button, DropdownMenu, FilterPopover, Select, type TableColumn } from '@/components/ui';
import { isAdjustment, paymentKind } from '@/lib/bills';
import { PAYMENT_MODES, paymentModeLabel } from '@/lib/constants';
import { receiptMessage, receiptPdf } from '@/lib/documents';
import { useCan } from '@/lib/permissions';
import { paymentService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { usePdf } from '@/lib/use-pdf';
import { formatCurrency, getId, paymentNumber, plural, shortDate } from '@/lib/utils';
import type { Payment } from '@/lib/types';

const TABS = [
  { value: 'all', label: 'All' },
  { value: 'received', label: 'Received', type: 'RECEIVED' },
  { value: 'paid', label: 'Paid', type: 'PAID' },
];

export default function PaymentsPage() {
  const router = useRouter();
  const can = useCan();
  const shop = useStore((state) => state.shop);
  const pdf = usePdf();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Payment | null>(null);
  const [deleting, setDeleting] = useState<Payment[]>([]);
  const openForm = (payment: Payment | null = null) => {
    setEditing(payment);
    setFormOpen(true);
  };
  const list = useRecordList<Payment, { tab: string; mode: string; from: string; to: string }>({
    name: 'payments',
    load: paymentService.list,
    filters: { tab: 'all', mode: '', from: '', to: '' },
    toParams: ({ tab, mode, from, to }) => ({
      type: TABS.find((option) => option.value === tab)?.type,
      paymentMode: mode || undefined,
      from: from || undefined,
      to: to || undefined,
    }),
  });
  const { state, filter } = list;
  const partyName = (payment: Payment) => payment.customer?.name || payment.supplier?.name || 'Walk-in customer';
  const billNumber = (payment: Payment) => payment.sale?.invoiceNumber || payment.purchase?.billNumber;

  const columns: TableColumn<Payment>[] = [
    {
      key: 'payment',
      header: 'Payment',
      cell: (payment) => (
        <RecordLink
          href={`/payments/${getId(payment)}`}
          detail={
            <span className="md:hidden">
              {partyName(payment)} · {shortDate(payment.paymentDate)}
            </span>
          }
        >
          {paymentNumber(payment)}
        </RecordLink>
      ),
    },
    { key: 'party', header: 'Customer or supplier', fill: true, mobile: 'hidden', cell: partyName },
    {
      key: 'bill',
      header: 'For',
      hideBelow: 'lg',
      mobile: 'hidden',
      cell: (payment) => <span className="whitespace-nowrap text-ink-2">{billNumber(payment) || 'On account'}</span>,
    },
    { key: 'date', header: 'Date', mobile: 'hidden', cell: (payment) => <span className="whitespace-nowrap text-ink-2">{shortDate(payment.paymentDate)}</span> },
    {
      key: 'mode',
      header: 'Mode',
      mobile: 'hidden',
      cell: (payment) => (
        <span className="whitespace-nowrap text-ink-2">
          {paymentModeLabel(payment.paymentMode)}
          {payment.reference && <span className="hidden text-ink-3 2xl:inline"> · {payment.reference}</span>}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      mobile: 'value',
      cell: (payment) => (
        <>
          <span className="font-medium">{formatCurrency(payment.amount)}</span>
          <span className="block text-xs text-ink-3">{paymentKind(payment)}</span>
        </>
      ),
    },
    {
      key: 'menu',
      header: '',
      cell: (payment) => (
        <DropdownMenu
          label={`Actions for ${paymentNumber(payment)}`}
          trigger={<MoreHorizontal className="h-4 w-4" />}
          items={[
            { label: 'View receipt', icon: <Eye />, onClick: () => router.push(`/payments/${getId(payment)}`) },
            { label: 'Download PDF', icon: <Download />, onClick: () => void pdf.download(receiptPdf(payment, shop)) },
            { label: 'Print', icon: <Printer />, onClick: () => void pdf.print(receiptPdf(payment, shop)) },
            { label: 'Send on WhatsApp', icon: <MessageCircle />, onClick: () => void pdf.whatsapp(receiptPdf(payment, shop), receiptMessage(payment, shop)) },
            { label: 'Edit', icon: <Pencil />, onClick: () => openForm(payment), hidden: !can.finance || isAdjustment(payment) },
            { label: 'Delete', icon: <Trash2 />, danger: true, onClick: () => setDeleting([payment]), hidden: !can.finance },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Payments"
        description="Money received from customers and paid to suppliers."
        actions={
          can.finance && (
            <Button onClick={() => openForm()} leftIcon={<Plus className="h-4 w-4" />}>
              Record payment
            </Button>
          )
        }
      />
      <RecordList
        list={list}
        caption="Payments"
        columns={columns}
        onOpen={(payment) => router.push(`/payments/${getId(payment)}`)}
        tabs={{ items: TABS, value: state.tab, onChange: (tab) => filter({ tab }) }}
        search="Number, name, bill, reference or amount"
        filters={
          <>
            <PeriodPicker allowAll value={{ from: state.from, to: state.to }} onChange={({ from, to }) => filter({ from, to })} />
            <FilterPopover activeCount={Number(!!state.mode)} onReset={() => filter({ mode: '' })}>
              <Select label="Payment mode" value={state.mode} onChange={(event) => filter({ mode: event.target.value })} options={[{ value: '', label: 'Any' }, ...PAYMENT_MODES]} />
            </FilterPopover>
          </>
        }
        selectable={can.finance}
        rowLabel={paymentNumber}
        bulkActions={
          <Button size="sm" variant="outline" onClick={() => setDeleting(list.selected)} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>
            Delete {plural(list.selected.length, 'payment')}
          </Button>
        }
        noMatch="No matching payments"
        empty={{
          icon: <WalletCards />,
          title: 'No payments yet',
          description: 'Counter sales add theirs by themselves. Record the rest here when a customer pays or you pay a supplier.',
          action: can.finance && <Button onClick={() => openForm()}>Record payment</Button>,
        }}
      />
      <PaymentFormModal open={formOpen} onClose={() => setFormOpen(false)} payment={editing} />
      <DeletePayments targets={deleting} onClose={() => setDeleting([])} onDone={() => list.setSelectedIds([])} />
    </>
  );
}
