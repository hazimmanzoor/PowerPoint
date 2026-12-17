'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Download, Mail, MessageCircle, MoreHorizontal, Pencil, Plus, Printer, Share2 } from 'lucide-react';
import { DocumentSheet, SheetField, SumRow } from './document-sheet';
import { PaymentFormModal } from './payment-form';
import { ConfirmRecords } from './record-list';
import { PageHeader, QueryError, StatusBadge } from './shared';
import { Alert, Button, buttonClass, ButtonLink, Card, CardHeader, CardTitle, DropdownMenu, Skeleton } from './ui';
import { billStatus, customerName, purchaseNumber } from '@/lib/bills';
import { paymentModeLabel } from '@/lib/constants';
import { purchasePdf, saleMessage, salePdf } from '@/lib/documents';
import { useCan } from '@/lib/permissions';
import { purchaseService, saleService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { usePdf } from '@/lib/use-pdf';
import { amountInWords, asNumber, cn, formatCurrency, formatDate, formatDateTime, formatNumber, getId, transactionTotals, type BillTotals } from '@/lib/utils';
import type { Paginated, Payment, Purchase, Sale } from '@/lib/types';

type Bill = Sale | Purchase;

/** Money that went back the other way, such as a receipt reversed when the bill was edited. */
const isReversal = (payment: Payment, isSale: boolean) => payment.type === (isSale ? 'PAID' : 'RECEIVED');

function Lines({ totals }: { totals: BillTotals }) {
  const off = (line: BillTotals['lines'][number]) => line.discount + line.allocatedDiscount;
  const discounted = totals.lines.some((line) => off(line) > 0);
  return (
    <>
      <div className="hidden overflow-x-auto sm:block print:block print:overflow-visible">
        <table className="w-full text-left text-13">
          <thead>
            <tr className="border-y border-line text-2xs uppercase tracking-caps text-ink-3 [&>th]:py-2.5 [&>th]:font-medium">
              <th className="pl-8 pr-3">Item</th>
              <th className="px-3 text-right">Qty</th>
              <th className="px-3 text-right">Rate</th>
              {discounted && <th className="px-3 text-right">Discount</th>}
              <th className="px-3 text-right">GST</th>
              <th className="pl-3 pr-8 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {totals.lines.map((line, index) => (
              <tr key={`${line.itemId}-${index}`} className="align-top [&>td]:py-3">
                <td className="min-w-44 pl-8 pr-3 [overflow-wrap:anywhere]">
                  <p className="text-sm font-medium">{line.name}</p>
                  {line.description && line.description !== line.name && <p className="mt-0.5 text-ink-3">{line.description}</p>}
                  {line.hsnCode && <p className="mt-0.5 text-ink-3">HSN {line.hsnCode}</p>}
                </td>
                <td className="whitespace-nowrap px-3 text-right">
                  {formatNumber(line.quantity)} <span className="text-ink-3">{line.unit}</span>
                </td>
                <td className="whitespace-nowrap px-3 text-right">{formatCurrency(line.rate)}</td>
                {discounted && <td className="whitespace-nowrap px-3 text-right text-ink-2">{off(line) > 0 ? formatCurrency(off(line)) : '—'}</td>}
                <td className="whitespace-nowrap px-3 text-right text-ink-2">
                  {formatCurrency(line.tax)}
                  <span className="block text-xs text-ink-3">{line.gstRate}%</span>
                </td>
                <td className="whitespace-nowrap pl-3 pr-8 text-right text-sm font-medium">{formatCurrency(line.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-line border-y border-line sm:hidden print:hidden">
        {totals.lines.map((line, index) => (
          <li key={`${line.itemId}-${index}`} className="flex justify-between gap-4 px-5 py-3.5">
            <div className="min-w-0">
              <p className="text-sm font-medium">{line.name}</p>
              <p className="mt-0.5 text-13 text-ink-3">
                {formatNumber(line.quantity)} {line.unit} × {formatCurrency(line.rate)} · GST {line.gstRate}%
              </p>
              {off(line) > 0 && <p className="text-13 text-ink-3">{formatCurrency(off(line))} off</p>}
            </div>
            <p className="shrink-0 text-sm font-medium tabular-nums">{formatCurrency(line.amount)}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

const InfoRow = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between gap-4">
    <dt className="shrink-0 text-ink-3">{label}</dt>
    <dd className="min-w-0 text-right">{value}</dd>
  </div>
);

function BillSheet({ bill, isSale }: { bill: Bill; isSale: boolean }) {
  const shop = useStore((state) => state.shop);
  const totals = transactionTotals(bill);
  const sale = bill as Sale;
  const purchase = bill as Purchase;
  const party = isSale ? sale.customer : purchase.supplier;
  const partyName = isSale ? customerName(sale) : purchase.supplier?.name || 'Supplier';
  const phone = party?.phone || (isSale ? sale.customerPhone : '');
  const address = [party?.address, party?.city, [party?.state, party?.pincode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const gstTreatment = totals.totalGst === 0 ? 'No GST / zero rated' : bill.gstType === 'INTER_STATE' ? 'IGST' : 'CGST + SGST';
  const minus = (value: number) => (value ? `−${formatCurrency(value)}` : formatCurrency(0));

  return (
    <DocumentSheet
      title={isSale ? 'Tax invoice' : 'Purchase bill'}
      number={isSale ? sale.invoiceNumber : purchase.billNumber}
      stamp={bill.status === 'CANCELLED' ? 'Cancelled' : bill.status === 'DRAFT' ? 'Draft' : undefined}
    >
      <div className="grid gap-6 border-t border-line p-5 sm:grid-cols-2 sm:gap-10 sm:px-8 sm:py-6">
        <div className="min-w-0">
          <p className="text-2xs font-medium uppercase tracking-caps text-ink-3">{isSale ? 'Billed to' : 'Bought from'}</p>
          <p className="mt-1.5 text-15 font-semibold">{partyName}</p>
          <div className="mt-1 text-13 leading-5 text-ink-2">
            {address && <p>{address}</p>}
            {phone && <p>{phone}</p>}
            {party?.gstin && <p>GSTIN {party.gstin}</p>}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
          <SheetField label={isSale ? 'Invoice date' : 'Bill date'}>{formatDate(bill.invoiceDate)}</SheetField>
          <SheetField label="Due date">{bill.dueDate ? formatDate(bill.dueDate) : '—'}</SheetField>
          <SheetField label="Payment">{bill.paymentType === 'CREDIT' ? 'On credit' : paymentModeLabel(bill.paymentMode)}</SheetField>
          <SheetField label="GST">{gstTreatment}</SheetField>
          {!isSale && purchase.supplierInvoiceNumber && <SheetField label="Supplier bill no.">{purchase.supplierInvoiceNumber}</SheetField>}
        </dl>
      </div>
      <Lines totals={totals} />
      <div className="flex flex-col-reverse justify-between gap-8 p-5 sm:flex-row sm:gap-12 sm:p-8">
        <div className="min-w-0 max-w-sm space-y-5 text-13 leading-5 text-ink-2">
          <div>
            <p className="text-2xs font-medium uppercase tracking-caps text-ink-3">Amount in words</p>
            <p className="mt-1 text-ink">{amountInWords(totals.grandTotal)}</p>
          </div>
          {bill.notes && (
            <div>
              <p className="text-2xs font-medium uppercase tracking-caps text-ink-3">Notes</p>
              <p className="mt-1 whitespace-pre-wrap">{bill.notes}</p>
            </div>
          )}
          {isSale && <p>{shop?.invoiceFooter || 'Thank you for your business.'}</p>}
        </div>
        <dl className="w-full shrink-0 space-y-2 sm:w-72">
          <SumRow label="Subtotal" value={formatCurrency(totals.subTotal)} />
          {totals.totalDiscount > 0 && <SumRow label="Discount" value={minus(totals.totalDiscount)} />}
          <SumRow label="Taxable value" value={formatCurrency(totals.taxableAmount)} />
          {bill.gstType === 'INTER_STATE' ? (
            <SumRow label="IGST" value={formatCurrency(totals.igst)} />
          ) : (
            <>
              <SumRow label="CGST" value={formatCurrency(totals.cgst)} />
              <SumRow label="SGST" value={formatCurrency(totals.sgst)} />
            </>
          )}
          {totals.roundOff !== 0 && <SumRow label="Round off" value={totals.roundOff < 0 ? minus(-totals.roundOff) : formatCurrency(totals.roundOff)} />}
          <SumRow strong label="Total" value={formatCurrency(totals.grandTotal)} />
        </dl>
      </div>
    </DocumentSheet>
  );
}

function PaymentPanel({ bill, isSale, loading, onRecord }: { bill: Bill; isSale: boolean; loading: boolean; onRecord?: () => void }) {
  const total = asNumber(bill.grandTotal ?? bill.totalAmount);
  const paid = asNumber(bill.paidAmount);
  const balance = asNumber(bill.balanceAmount, Math.max(0, total - paid));
  const payments = bill.payments || [];
  const settled = bill.status === 'COMPLETED' && balance <= 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Payment status</CardTitle>
        <StatusBadge status={billStatus(bill)} />
      </CardHeader>
      <div className="p-4 sm:p-5">
        {bill.status === 'COMPLETED' ? (
          <>
            <p className="text-13 text-ink-2">{settled ? 'Paid in full' : isSale ? 'Still to collect' : 'Still to pay'}</p>
            <p className="mt-1 text-2xl font-semibold tracking-[-0.02em]">{formatCurrency(settled ? paid : balance)}</p>
            {!settled && (
              <p className="mt-1 text-13 text-ink-3">
                {formatCurrency(paid)} of {formatCurrency(total)} {isSale ? 'received' : 'paid'}
                {bill.dueDate && ` · due ${formatDate(bill.dueDate, { day: 'numeric', month: 'short' })}`}
              </p>
            )}
            {onRecord && !settled && (
              <Button className="mt-4 w-full" onClick={onRecord} leftIcon={<Plus className="h-4 w-4" />}>
                {isSale ? 'Record receipt' : 'Record payment'}
              </Button>
            )}
          </>
        ) : (
          <p className="text-sm text-ink-2">
            {bill.status === 'DRAFT' ? 'This is a draft. It has not changed any stock or balance, and payments can be recorded once it is completed.' : 'This bill was cancelled, so nothing is owed on it.'}
          </p>
        )}
      </div>
      {loading ? (
        <div className="border-t border-line p-5">
          <Skeleton className="h-9 w-full" />
        </div>
      ) : (
        payments.length > 0 && (
          <ul aria-label="Payment history" className="divide-y divide-line border-t border-line">
            {payments.map((payment) => {
              const reversed = isReversal(payment, isSale);
              const summary = (
                <>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{reversed ? 'Reversed' : paymentModeLabel(payment.paymentMode)}</span>
                    <span className="block truncate text-13 text-ink-3">
                      {formatDate(payment.paymentDate)}
                      {payment.reference && ` · ${payment.reference}`}
                    </span>
                  </span>
                  <span className={cn('shrink-0 text-sm font-medium tabular-nums', reversed && 'text-danger')}>
                    {reversed ? '−' : ''}
                    {formatCurrency(Math.abs(payment.amount))}
                  </span>
                </>
              );
              return (
                <li key={getId(payment)}>
                  <Link href={`/payments/${getId(payment)}`} className="flex items-start justify-between gap-4 px-4 py-3 transition-colors hover:bg-hover sm:px-5">
                    {summary}
                  </Link>
                </li>
              );
            })}
          </ul>
        )
      )}
    </Card>
  );
}

export function TransactionDetail({ mode, id }: { mode: 'sale' | 'purchase'; id: string }) {
  const isSale = mode === 'sale';
  const basePath = isSale ? '/sales' : '/purchases';
  const listName = isSale ? 'sales' : 'purchases';
  const router = useRouter();
  const queryClient = useQueryClient();
  const can = useCan();
  const shop = useStore((state) => state.shop);
  const pdf = usePdf();
  const [cancelling, setCancelling] = useState<Bill[]>([]);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const query = useQuery<Bill>({
    queryKey: [mode, id],
    queryFn: () => (isSale ? saleService.get(id) : purchaseService.get(id)),
    // The list already holds this bill, so it opens at once while its payments load.
    placeholderData: () =>
      queryClient
        .getQueriesData<Paginated<Bill>>({ queryKey: [listName] })
        .flatMap(([, page]) => page?.items || [])
        .find((row) => getId(row) === id),
  });

  const back = { href: basePath, label: isSale ? 'Sales' : 'Purchases' };
  if (query.error || (!query.isLoading && !query.data)) {
    return (
      <>
        <PageHeader back={back} title={isSale ? 'Invoice' : 'Purchase bill'} />
        <Card>
          <QueryError error={query.error} onRetry={() => query.refetch()} title={isSale ? 'This invoice could not be opened' : 'This bill could not be opened'} />
        </Card>
      </>
    );
  }
  if (!query.data) {
    return (
      <div role="status" aria-label="Loading" className="space-y-6">
        <Skeleton className="h-14 w-64" />
        <Skeleton className="h-[36rem] w-full" />
      </div>
    );
  }

  const bill = query.data;
  const sale = bill as Sale;
  const purchase = bill as Purchase;
  const number = isSale ? sale.invoiceNumber : purchaseNumber(purchase);
  const partyName = isSale ? customerName(sale) : purchase.supplier?.name || 'Supplier';
  const canEdit = bill.status !== 'CANCELLED' && (isSale ? can.sell : can.buy);
  const canCancel = bill.status !== 'CANCELLED' && (bill.status === 'DRAFT' ? canEdit : isSale ? can.manage : can.buy);
  const draft = bill.status === 'DRAFT';
  const source = isSale ? salePdf(sale, shop) : purchasePdf(purchase, shop);
  const madeBy = isSale && typeof sale.createdBy === 'object' ? sale.createdBy.name : '';

  return (
    <>
      <PageHeader
        back={back}
        title={number}
        badge={<StatusBadge status={billStatus(bill)} />}
        description={`${partyName} · ${formatDate(bill.invoiceDate)}`}
        actions={
          <>
            <Button variant="secondary" loading={pdf.busy === 'download'} onClick={() => void pdf.download(source)} leftIcon={<Download className="h-4 w-4" />}>
              PDF
            </Button>
            <Button variant="secondary" loading={pdf.busy === 'print'} onClick={() => void pdf.print(source)} leftIcon={<Printer className="h-4 w-4" />}>
              Print
            </Button>
            {isSale && (
              <DropdownMenu
                label="Share"
                triggerClassName={buttonClass('secondary')}
                trigger={
                  <>
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    Share
                  </>
                }
                items={[
                  {
                    label: 'WhatsApp',
                    icon: <MessageCircle />,
                    onClick: () => void pdf.whatsapp(source, { ...saleMessage(sale, shop), missing: 'This bill has no customer phone number. Add one by editing the bill or the customer.' }),
                  },
                  {
                    label: 'Email',
                    icon: <Mail />,
                    onClick: () => void pdf.email(source, { ...saleMessage(sale, shop), missing: 'This customer has no email address. Add one to their details first.' }),
                  },
                ]}
              />
            )}
            {canEdit && (
              <ButtonLink href={`${basePath}/${id}/edit`} variant={draft ? 'primary' : 'secondary'} leftIcon={<Pencil className="h-4 w-4" />}>
                {draft ? 'Continue' : 'Edit'}
              </ButtonLink>
            )}
            <DropdownMenu
              label="More actions"
              trigger={<MoreHorizontal className="h-4 w-4" />}
              triggerClassName={buttonClass('secondary', 'icon')}
              items={[{ label: draft ? 'Discard draft' : isSale ? 'Cancel invoice' : 'Cancel bill', icon: <Ban />, danger: true, hidden: !canCancel, onClick: () => setCancelling([bill]) }]}
            />
          </>
        }
      />
      {bill.status === 'CANCELLED' && (
        <Alert variant="warning" className="no-print mb-5" title="This bill is cancelled">
          It is kept for your records and does not count towards stock, balances or reports.
        </Alert>
      )}

      <div className="grid items-start gap-5 min-[1360px]:grid-cols-[minmax(0,1fr)_20rem]">
        <BillSheet bill={bill} isSale={isSale} />
        <div className="no-print space-y-5">
          <PaymentPanel bill={bill} isSale={isSale} loading={query.isPlaceholderData} onRecord={can.finance ? () => setPaymentOpen(true) : undefined} />
          <Card>
            <dl className="space-y-2.5 p-4 text-13 sm:p-5">
              {madeBy && <InfoRow label="Made by" value={madeBy} />}
              <InfoRow label="Created" value={formatDateTime(bill.createdAt)} />
              <InfoRow label="Last changed" value={formatDateTime(bill.updatedAt)} />
            </dl>
          </Card>
        </div>
      </div>

      <ConfirmRecords
        targets={cancelling}
        onClose={() => setCancelling([])}
        run={(record) => (isSale ? saleService.cancel(getId(record)) : purchaseService.cancel(getId(record)))}
        onDone={() => draft && router.push(basePath)}
        title={draft ? 'Discard this draft?' : `Cancel ${isSale ? 'invoice' : 'bill'} ${number}?`}
        description={
          draft
            ? 'It has not changed any stock or balance. Discarded drafts move to Cancelled and cannot be reopened.'
            : isSale
              ? 'The stock is put back and the unpaid amount comes off the customer’s balance. Payments already received stay in your cash book. This cannot be undone.'
              : 'The stock it added is taken out again and the unpaid amount comes off what you owe. Payments already made stay in your cash book. This cannot be undone.'
        }
        confirmLabel={draft ? 'Discard' : isSale ? 'Cancel invoice' : 'Cancel bill'}
        success={() => (draft ? 'Draft discarded' : isSale ? 'Invoice cancelled' : 'Purchase cancelled')}
        failure={draft ? 'The draft was not discarded' : isSale ? 'The invoice was not cancelled' : 'The purchase was not cancelled'}
      />
      <PaymentFormModal
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        bill={bill}
        fixedType={isSale ? 'RECEIVED' : 'PAID'}
      />
    </>
  );
}
