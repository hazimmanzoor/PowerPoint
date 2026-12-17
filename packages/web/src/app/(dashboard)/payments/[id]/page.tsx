'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Mail, MessageCircle, MoreHorizontal, Pencil, Printer, Share2, Trash2 } from 'lucide-react';
import { DocumentSheet, SheetField } from '@/components/document-sheet';
import { PaymentFormModal } from '@/components/payment-form';
import { DeletePayments } from '@/components/delete-payments';
import { PageHeader, QueryError } from '@/components/shared';
import { Badge, Button, buttonClass, Card, DropdownMenu, Skeleton } from '@/components/ui';
import { isAdjustment, paymentKind } from '@/lib/bills';
import { paymentModeLabel } from '@/lib/constants';
import { receiptMessage, receiptPdf } from '@/lib/documents';
import { listAddress } from '@/lib/hooks';
import { useCan } from '@/lib/permissions';
import { paymentService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { usePdf } from '@/lib/use-pdf';
import { amountInWords, formatCurrency, formatDate, getId, paymentNumber } from '@/lib/utils';
import type { Paginated, Payment } from '@/lib/types';

const BACK = { href: '/payments', label: 'Payments' };

export default function PaymentReceiptPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const can = useCan();
  const shop = useStore((state) => state.shop);
  const pdf = usePdf();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState<Payment[]>([]);
  const query = useQuery({
    queryKey: ['payment', id],
    queryFn: () => paymentService.get(id),
    // The list already holds this payment, so it opens at once.
    placeholderData: () =>
      queryClient
        .getQueriesData<Paginated<Payment>>({ queryKey: ['payments'] })
        .flatMap(([, page]) => page?.items || [])
        .find((payment) => getId(payment) === id),
  });

  if (query.error) {
    return (
      <>
        <PageHeader back={BACK} title="Receipt" />
        <Card>
          <QueryError error={query.error} onRetry={() => query.refetch()} title="This receipt could not be opened" />
        </Card>
      </>
    );
  }
  if (!query.data) {
    return (
      <div role="status" aria-label="Loading" className="space-y-6">
        <Skeleton className="h-14 w-64" />
        <Skeleton className="h-[28rem] w-full max-w-3xl" />
      </div>
    );
  }

  const payment = query.data;
  const received = payment.type === 'RECEIVED';
  const adjustment = isAdjustment(payment);
  const party = payment.customer || payment.supplier;
  const address = [party?.address, party?.city, [party?.state, party?.pincode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const bill = payment.sale
    ? { href: `/sales/${payment.saleId || getId(payment.sale)}`, number: payment.sale.invoiceNumber }
    : payment.purchase
      ? { href: `/purchases/${payment.purchaseId || getId(payment.purchase)}`, number: payment.purchase.billNumber }
      : null;
  const source = receiptPdf(payment, shop);
  const message = receiptMessage(payment, shop);

  return (
    <>
      <PageHeader
        back={BACK}
        title={paymentNumber(payment)}
        badge={<Badge>{paymentKind(payment)}</Badge>}
        description={`${party?.name || 'Walk-in customer'} · ${formatDate(payment.paymentDate)}`}
        actions={
          <>
            <Button variant="secondary" loading={pdf.busy === 'download'} onClick={() => void pdf.download(source)} leftIcon={<Download className="h-4 w-4" />}>
              PDF
            </Button>
            <Button variant="secondary" loading={pdf.busy === 'print'} onClick={() => void pdf.print(source)} leftIcon={<Printer className="h-4 w-4" />}>
              Print
            </Button>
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
                { label: 'WhatsApp', icon: <MessageCircle />, onClick: () => void pdf.whatsapp(source, message) },
                { label: 'Email', icon: <Mail />, onClick: () => void pdf.email(source, message) },
              ]}
            />
            {can.finance && !adjustment && (
              <Button variant="secondary" onClick={() => setEditing(true)} leftIcon={<Pencil className="h-4 w-4" />}>
                Edit
              </Button>
            )}
            <DropdownMenu
              label="More actions"
              trigger={<MoreHorizontal className="h-4 w-4" />}
              triggerClassName={buttonClass('secondary', 'icon')}
              items={[{ label: 'Delete payment', icon: <Trash2 />, danger: true, hidden: !can.finance, onClick: () => setDeleting([payment]) }]}
            />
          </>
        }
      />
      <DocumentSheet title={adjustment ? 'Balance adjustment' : received ? 'Receipt' : 'Payment voucher'} number={paymentNumber(payment)} className="max-w-3xl">
        <div className="grid gap-6 border-t border-line p-5 sm:grid-cols-2 sm:gap-10 sm:px-8 sm:py-6">
          <div className="min-w-0">
            <p className="text-2xs font-medium uppercase tracking-caps text-ink-3">{adjustment ? 'Account' : received ? 'Received from' : 'Paid to'}</p>
            <p className="mt-1.5 text-15 font-semibold">{party?.name || 'Walk-in customer'}</p>
            <div className="mt-1 text-13 leading-5 text-ink-2">
              {address && <p>{address}</p>}
              {party?.phone && <p>{party.phone}</p>}
              {party?.gstin && <p>GSTIN {party.gstin}</p>}
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
            <SheetField label="Date">{formatDate(payment.paymentDate)}</SheetField>
            <SheetField label="Mode">{paymentModeLabel(payment.paymentMode)}</SheetField>
            <SheetField label="Reference">{payment.reference || '—'}</SheetField>
            <SheetField label={received ? 'For invoice' : 'For bill'}>
              {bill ? (
                <Link href={bill.href} className="underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                  {bill.number}
                </Link>
              ) : (
                'On account'
              )}
            </SheetField>
          </dl>
        </div>
        <div className="mx-5 border-y border-ink py-5 sm:mx-8">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <p className="text-sm font-semibold">{adjustment ? 'Adjustment' : received ? 'Amount received' : 'Amount paid'}</p>
            <p className="text-2xl font-semibold tabular-nums tracking-[-0.02em]">{formatCurrency(payment.amount)}</p>
          </div>
          <p className="mt-1 text-13 text-ink-2">{amountInWords(Math.abs(payment.amount))}</p>
        </div>
        <div className="flex flex-col justify-between gap-8 p-5 text-13 sm:flex-row sm:p-8">
          <div className="min-w-0 max-w-sm text-ink-2">
            {payment.notes && (
              <>
                <p className="text-2xs font-medium uppercase tracking-caps text-ink-3">Notes</p>
                <p className="mt-1 whitespace-pre-wrap">{payment.notes}</p>
              </>
            )}
          </div>
          <div className="w-52 shrink-0 self-end text-right">
            <p className="text-ink-2">For {shop?.name || 'Power Point Electricals'}</p>
            <p className="mt-10 border-t border-line-strong pt-1.5 text-ink-3">Authorised signature</p>
          </div>
        </div>
      </DocumentSheet>

      <PaymentFormModal open={editing} onClose={() => setEditing(false)} payment={payment} />
      <DeletePayments targets={deleting} onClose={() => setDeleting([])} onDone={() => router.replace(listAddress('/payments'))} />
    </>
  );
}
