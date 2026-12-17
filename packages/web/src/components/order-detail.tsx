'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Ban, MoreHorizontal, Pencil } from 'lucide-react';
import { DocumentSheet, SheetField, SumRow } from './document-sheet';
import { ConfirmRecords } from './record-list';
import { PageHeader, QueryError, StatusBadge } from './shared';
import { Alert, Button, buttonClass, ButtonLink, Card, CardHeader, CardTitle, DropdownMenu, Modal, NumberField, Skeleton } from './ui';
import { getErrorMessage } from '@/lib/errors';
import { useRefreshData } from '@/lib/hooks';
import { deliveryId, orderService, type BusinessOrder, type BusinessOrderLine, type OrderMode } from '@/lib/orders';
import { useCan } from '@/lib/permissions';
import { useStore } from '@/lib/store';
import { asNumber, cn, formatCurrency, formatDate, formatNumber, plural, round, shortDate, toDateInput, today } from '@/lib/utils';
import type { Paginated } from '@/lib/types';

const delivered = (line: BusinessOrderLine) => asNumber(line.fulfilledQuantity);
const remaining = (line: BusinessOrderLine) => Math.max(0, round(line.quantity - delivered(line), 3));

function OrderSheet({ order, isSale }: { order: BusinessOrder; isSale: boolean }) {
  const party = isSale ? order.customer : order.supplier;
  const address = [party?.address, party?.city, [party?.state, party?.pincode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const verb = isSale ? 'Delivered' : 'Received';
  const moving = order.status === 'PARTIALLY_FULFILLED' || order.items.some((line) => delivered(line) > 0);
  return (
    <DocumentSheet title={isSale ? 'Sales order' : 'Purchase order'} number={order.orderNumber} stamp={order.status === 'CANCELLED' ? 'Cancelled' : order.status === 'DRAFT' ? 'Draft' : undefined}>
      <div className="grid gap-6 border-t border-line p-5 sm:grid-cols-2 sm:gap-10 sm:px-8 sm:py-6">
        <div className="min-w-0">
          <p className="text-2xs font-medium uppercase tracking-caps text-ink-3">{isSale ? 'Ordered by' : 'Ordered from'}</p>
          <p className="mt-1.5 text-15 font-semibold">{party?.name || (isSale ? 'Walk-in customer' : 'Supplier')}</p>
          <div className="mt-1 text-13 leading-5 text-ink-2">
            {address && <p>{address}</p>}
            {party?.phone && <p>{party.phone}</p>}
            {party?.gstin && <p>GSTIN {party.gstin}</p>}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
          <SheetField label="Order date">{formatDate(order.orderDate)}</SheetField>
          <SheetField label={isSale ? 'Deliver by' : 'Expected'}>{order.expectedDate ? formatDate(order.expectedDate) : '—'}</SheetField>
          <SheetField label="GST">{order.totalGst === 0 ? 'No GST / zero rated' : order.gstType === 'INTER_STATE' ? 'IGST' : 'CGST + SGST'}</SheetField>
        </dl>
      </div>

      <div className="hidden overflow-x-auto sm:block print:block print:overflow-visible">
        <table className="w-full text-left text-13">
          <thead>
            <tr className="border-y border-line text-2xs uppercase tracking-caps text-ink-3 [&>th]:py-2.5 [&>th]:font-medium">
              <th className="pl-8 pr-3">Item</th>
              <th className="px-3 text-right">Ordered</th>
              {moving && <th className="px-3 text-right">{verb}</th>}
              {moving && <th className="px-3 text-right">Left</th>}
              <th className="px-3 text-right">Rate</th>
              <th className="px-3 text-right">GST</th>
              <th className="pl-3 pr-8 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {order.items.map((line, index) => (
              <tr key={line.id || index} className="align-top [&>td]:py-3">
                <td className="min-w-44 pl-8 pr-3 [overflow-wrap:anywhere]">
                  <p className="text-sm font-medium">{line.itemName}</p>
                  {line.hsnCode && <p className="mt-0.5 text-ink-3">HSN {line.hsnCode}</p>}
                </td>
                <td className="whitespace-nowrap px-3 text-right">
                  {formatNumber(line.quantity)} <span className="text-ink-3">{line.unit}</span>
                </td>
                {moving && <td className="px-3 text-right text-ink-2">{formatNumber(delivered(line))}</td>}
                {moving && <td className={cn('px-3 text-right', remaining(line) > 0 ? 'font-medium' : 'text-ink-3')}>{formatNumber(remaining(line))}</td>}
                <td className="whitespace-nowrap px-3 text-right">{formatCurrency(line.rate)}</td>
                <td className="px-3 text-right text-ink-2">{line.gstRate}%</td>
                <td className="whitespace-nowrap pl-3 pr-8 text-right text-sm font-medium">{formatCurrency(line.totalAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-line border-y border-line sm:hidden print:hidden">
        {order.items.map((line, index) => (
          <li key={line.id || index} className="flex justify-between gap-4 px-5 py-3.5">
            <div className="min-w-0">
              <p className="text-sm font-medium">{line.itemName}</p>
              <p className="mt-0.5 text-13 text-ink-3">
                {formatNumber(line.quantity)} {line.unit} × {formatCurrency(line.rate)} · GST {line.gstRate}%
              </p>
              {moving && (
                <p className="text-13 text-ink-3">
                  {verb} {formatNumber(delivered(line))} · {formatNumber(remaining(line))} left
                </p>
              )}
            </div>
            <p className="shrink-0 text-sm font-medium tabular-nums">{formatCurrency(line.totalAmount)}</p>
          </li>
        ))}
      </ul>

      <div className="flex flex-col-reverse justify-between gap-8 p-5 sm:flex-row sm:gap-12 sm:p-8">
        <div className="min-w-0 max-w-sm text-13 leading-5 text-ink-2">
          {order.notes && (
            <>
              <p className="text-2xs font-medium uppercase tracking-caps text-ink-3">Notes</p>
              <p className="mt-1 whitespace-pre-wrap">{order.notes}</p>
            </>
          )}
        </div>
        <dl className="w-full shrink-0 space-y-2 sm:w-72">
          <SumRow label="Subtotal" value={formatCurrency(order.subtotal)} />
          {order.discount > 0 && <SumRow label="Discount" value={`−${formatCurrency(order.discount)}`} />}
          <SumRow label="Taxable value" value={formatCurrency(order.taxableAmount)} />
          {order.gstType === 'INTER_STATE' ? (
            <SumRow label="IGST" value={formatCurrency(order.igstAmount)} />
          ) : (
            <>
              <SumRow label="CGST" value={formatCurrency(order.cgstAmount)} />
              <SumRow label="SGST" value={formatCurrency(order.sgstAmount)} />
            </>
          )}
          <SumRow strong label="Order total" value={formatCurrency(order.grandTotal)} />
        </dl>
      </div>
    </DocumentSheet>
  );
}

/** Turns an order into a bill, all at once or part by part. */
function DeliverModal({ order, mode, open, onClose }: { order: BusinessOrder; mode: OrderMode; open: boolean; onClose: () => void }) {
  const isSale = mode === 'sale';
  const label = isSale ? 'Convert to sale' : 'Convert to purchase';
  const router = useRouter();
  const refresh = useRefreshData();
  const notify = useStore((state) => state.notify);
  const lines = order.items.filter((line) => remaining(line) > 0);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [requestId, setRequestId] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    setQuantities(Object.fromEntries(order.items.map((line) => [line.id!, remaining(line)])));
    setRequestId(deliveryId());
    setError('');
    // Filled in when the dialog opens, and left alone while it is in use.
  }, [open]);
  const tooMany = (line: BusinessOrderLine) => quantities[line.id!] < 0 || quantities[line.id!] > remaining(line);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const items = lines.map((line) => ({ orderItemId: line.id!, quantity: quantities[line.id!] })).filter((line) => line.quantity > 0);
    if (lines.some(tooMany)) return setError('A quantity is more than what is left on the order.');
    if (!items.length) return setError('Enter a quantity for at least one item.');
    setSaving(true);
    setError('');
    try {
      const result = await orderService.fulfill(mode, order.id, { requestId, items });
      const bill = isSale ? result.sale : result.purchase;
      const entry = result.order.fulfillments?.find((fulfillment) => fulfillment.requestId === requestId);
      void refresh();
      notify({
        title: isSale ? 'Sale created' : 'Purchase created',
        message: `${entry?.documentNumber || 'The bill'} was made from ${order.orderNumber}${result.order.status === 'FULFILLED' ? '.' : '. The rest is still open.'}`,
        type: 'success',
      });
      if (bill) router.push(`${isSale ? '/sales' : '/purchases'}/${bill.id}`);
      else onClose();
    } catch (cause) {
      setError(getErrorMessage(cause, 'The order could not be converted.'));
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={label}
      description={`Everything still open is filled in. Lower a quantity to ${isSale ? 'deliver' : 'receive'} the rest later.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="deliver-form" loading={saving}>
            {label}
          </Button>
        </>
      }
    >
      <form id="deliver-form" noValidate onSubmit={submit}>
        <ul className="-my-3 divide-y divide-line">
          {lines.map((line) => (
            <li key={line.id} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">{line.itemName}</p>
                <p className="text-13 text-ink-3">
                  {formatNumber(remaining(line))} {line.unit} left
                </p>
              </div>
              <NumberField
                value={quantities[line.id!] || 0}
                onChange={(quantity) => {
                  setQuantities((current) => ({ ...current, [line.id!]: quantity }));
                  setError('');
                }}
                aria-label={`Quantity for ${line.itemName}`}
                aria-invalid={tooMany(line) || undefined}
                containerClassName="!w-28 shrink-0"
                className="text-right"
              />
            </li>
          ))}
        </ul>
        <p className="mt-5 border-t border-line pt-4 text-13 text-ink-2">
          {!isSale
            ? 'The goods go into stock and the amount is added to what you owe this supplier.'
            : order.customer
              ? 'The goods leave stock and the amount goes on the customer’s account until they pay.'
              : 'The goods leave stock. This order has no customer, so record the payment on the new invoice.'}
        </p>
        {error && (
          <Alert variant="danger" className="mt-4">
            {error}
          </Alert>
        )}
      </form>
    </Modal>
  );
}

export function OrderDetail({ mode, id }: { mode: OrderMode; id: string }) {
  const isSale = mode === 'sale';
  const basePath = isSale ? '/sales-orders' : '/purchase-orders';
  const billPath = isSale ? '/sales' : '/purchases';
  const queryClient = useQueryClient();
  const refresh = useRefreshData();
  const notify = useStore((state) => state.notify);
  const can = useCan();
  const [confirming, setConfirming] = useState(false);
  const [delivering, setDelivering] = useState(false);
  const [cancelling, setCancelling] = useState<BusinessOrder[]>([]);
  const query = useQuery({
    queryKey: [basePath, id],
    queryFn: () => orderService.get(mode, id),
    placeholderData: () =>
      queryClient
        .getQueriesData<Paginated<BusinessOrder>>({ queryKey: [basePath] })
        .flatMap(([, page]) => page?.items || [])
        .find((order) => order.id === id),
  });

  const back = { href: basePath, label: isSale ? 'Sales orders' : 'Purchase orders' };
  if (query.error) {
    return (
      <>
        <PageHeader back={back} title="Order" />
        <Card>
          <QueryError error={query.error} onRetry={() => query.refetch()} title="This order could not be opened" />
        </Card>
      </>
    );
  }
  if (!query.data) {
    return (
      <div role="status" aria-label="Loading" className="space-y-6">
        <Skeleton className="h-14 w-64" />
        <Skeleton className="h-[32rem] w-full" />
      </div>
    );
  }

  const order = query.data;
  const canWrite = isSale ? can.sell : can.buy;
  const open = ['CONFIRMED', 'PARTIALLY_FULFILLED'].includes(order.status);
  const part = order.status === 'PARTIALLY_FULFILLED';
  const late = !!order.expectedDate && (open || order.status === 'DRAFT') && toDateInput(order.expectedDate) < today();
  const left = order.items.filter((line) => remaining(line) > 0).length;
  const done = order.items.length - left;
  const bills = order.fulfillments || [];

  const confirm = async () => {
    setConfirming(true);
    try {
      await orderService.update(mode, id, { status: 'CONFIRMED' });
      await refresh();
      notify({ title: 'Order confirmed', message: order.orderNumber, type: 'success' });
    } catch (error) {
      notify({ title: 'The order was not confirmed', message: getErrorMessage(error), type: 'error' });
    } finally {
      setConfirming(false);
    }
  };

  return (
    <>
      <PageHeader
        back={back}
        title={order.orderNumber}
        badge={<StatusBadge status={order.status} />}
        description={
          <>
            {(isSale ? order.customer?.name || 'Walk-in customer' : order.supplier?.name) || 'Supplier'} · ordered {formatDate(order.orderDate)}
            {late && <span className="font-medium text-danger"> · was due {shortDate(order.expectedDate)}</span>}
          </>
        }
        actions={
          canWrite && (
            <>
              {['DRAFT', 'CONFIRMED'].includes(order.status) && (
                <ButtonLink href={`${basePath}/${id}/edit`} variant="secondary" leftIcon={<Pencil className="h-4 w-4" />}>
                  Edit
                </ButtonLink>
              )}
              {order.status === 'DRAFT' && (
                <Button loading={confirming} onClick={() => void confirm()}>
                  Confirm order
                </Button>
              )}
              {open && <Button onClick={() => setDelivering(true)}>{isSale ? 'Convert to sale' : 'Convert to purchase'}</Button>}
              <DropdownMenu
                label="More actions"
                trigger={<MoreHorizontal className="h-4 w-4" />}
                triggerClassName={buttonClass('secondary', 'icon')}
                items={[
                  { label: part ? 'Cancel the rest' : 'Cancel order', icon: <Ban />, danger: true, hidden: !open && order.status !== 'DRAFT', onClick: () => setCancelling([order]) },
                ]}
              />
            </>
          )
        }
      />
      {order.status === 'DRAFT' && (
        <Alert variant="info" className="no-print mb-5" title="Draft order">
          Confirm it once {isSale ? 'the customer agrees' : 'it is sent to the supplier'}. Until then nothing is expected of it.
        </Alert>
      )}
      <div className="grid items-start gap-5 min-[1360px]:grid-cols-[minmax(0,1fr)_20rem]">
        <OrderSheet order={order} isSale={isSale} />
        <Card className="no-print">
          <CardHeader>
            <CardTitle>{isSale ? 'Delivery' : 'Goods received'}</CardTitle>
          </CardHeader>
          <div className="p-4 sm:p-5">
            <p className="text-sm">
              {order.status === 'FULFILLED' ? (
                isSale ? (
                  'Everything has been delivered.'
                ) : (
                  'Everything has arrived.'
                )
              ) : order.status === 'CANCELLED' ? (
                bills.length ? (
                  'The rest was cancelled. Bills already made stay as they are.'
                ) : (
                  'This order was cancelled.'
                )
              ) : (
                <>
                  <span className="font-semibold">{plural(left, 'item')}</span> still to {isSale ? 'deliver' : 'arrive'}
                </>
              )}
            </p>
            {(part || done > 0) && (
              <div
                role="progressbar"
                aria-label={isSale ? 'Delivered' : 'Received'}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressOf(order)}
                className="mt-3 h-1.5 overflow-hidden rounded-full bg-sunken"
              >
                <div className="h-full rounded-full bg-primary" style={{ width: `${progressOf(order)}%` }} />
              </div>
            )}
          </div>
          {bills.length > 0 && (
            <ul aria-label="Bills from this order" className="divide-y divide-line border-t border-line">
              {bills.map((bill) => (
                <li key={bill.requestId}>
                  <Link href={`${billPath}/${bill.documentId}`} className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-hover sm:px-5">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{bill.documentNumber}</span>
                      <span className="block text-13 text-ink-3">
                        {formatDate(bill.createdAt)} · {plural(bill.items.length, 'item')}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <DeliverModal order={order} mode={mode} open={delivering} onClose={() => setDelivering(false)} />
      <ConfirmRecords
        targets={cancelling}
        onClose={() => setCancelling([])}
        run={(record) => orderService.cancel(mode, record.id)}
        title={part ? `Cancel the rest of ${order.orderNumber}?` : `Cancel ${order.orderNumber}?`}
        description={
          part
            ? 'What is left on the order is cancelled. Bills already made from it, and their stock, stay as they are.'
            : 'The order is kept as cancelled. It has not changed any stock or balance.'
        }
        confirmLabel={part ? 'Cancel the rest' : 'Cancel order'}
        success={() => 'Order cancelled'}
        failure="The order was not cancelled"
      />
    </>
  );
}

/** Share of the order delivered by value, so ten screws don't outweigh one panel board. */
function progressOf(order: BusinessOrder) {
  const total = order.items.reduce((sum, line) => sum + line.quantity * line.rate, 0);
  const moved = order.items.reduce((sum, line) => sum + delivered(line) * line.rate, 0);
  return total > 0 ? Math.round((moved / total) * 100) : 0;
}
