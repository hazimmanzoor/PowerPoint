'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { BillLines, lineProblem } from './bill-lines';
import { BILL_LAYOUT, BillSummary, discountProblem, GstControls, SaveBar } from './bill-parts';
import { CustomItemModal } from './custom-item-modal';
import { partyIdOf, PartyPicker, savedParty, type PartyChoice } from './party-picker';
import { NotYourRole, PageHeader, QueryError, StatusBadge } from './shared';
import { Alert, Button, Card, Input, Skeleton, Textarea } from './ui';
import { editableLines, linePayload } from '@/lib/bills';
import { getErrorMessage } from '@/lib/errors';
import { useRefreshData } from '@/lib/hooks';
import { orderService, type BusinessOrder, type OrderMode, type OrderPayload } from '@/lib/orders';
import { useCan } from '@/lib/permissions';
import { customerService, supplierService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { asNumber, calculateBill, formatCurrency, getId, toDateInput, today, type BillLine } from '@/lib/utils';
import type { GstType } from '@/lib/types';

interface OrderValues {
  party: PartyChoice;
  partyText: string;
  date: string;
  expected: string;
  gstType: GstType;
  discount: number;
  notes: string;
}
interface OrderErrors {
  party?: string;
  date?: string;
  expected?: string;
  lines?: string;
  form?: string;
}

/** Sales and purchase orders: the same lines as a bill, without any effect on stock or money. */
export function OrderForm({ mode, orderId }: { mode: OrderMode; orderId?: string }) {
  const basePath = mode === 'sale' ? '/sales-orders' : '/purchase-orders';
  const can = useCan();
  const allowed = mode === 'sale' ? can.sell : can.buy;
  const back = orderId ? { href: `${basePath}/${orderId}`, label: 'Order' } : { href: basePath, label: mode === 'sale' ? 'Sales orders' : 'Purchase orders' };
  const query = useQuery({
    queryKey: ['order-edit', mode, orderId],
    queryFn: () => orderService.get(mode, orderId!),
    enabled: !!orderId && allowed,
    gcTime: 0,
    staleTime: Infinity,
  });
  if (!allowed) {
    return (
      <>
        <PageHeader back={back} title={orderId ? 'Edit order' : 'New order'} />
        <Card>
          <NotYourRole />
        </Card>
      </>
    );
  }
  if (orderId && query.error) {
    return (
      <>
        <PageHeader back={back} title="Edit order" />
        <Card>
          <QueryError error={query.error} onRetry={() => query.refetch()} title="This order could not be opened" />
        </Card>
      </>
    );
  }
  if (orderId && !query.data) {
    return (
      <div role="status" aria-label="Loading" className="space-y-6">
        <Skeleton className="h-14 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }
  if (query.data && !['DRAFT', 'CONFIRMED'].includes(query.data.status)) {
    return (
      <>
        <PageHeader back={back} title={query.data.orderNumber} badge={<StatusBadge status={query.data.status} />} />
        <Alert variant="warning" title="This order can no longer be edited">
          Goods have already moved on it, or it was cancelled.
        </Alert>
      </>
    );
  }
  return <OrderEditor key={orderId || 'new'} mode={mode} order={query.data} back={back} />;
}

function OrderEditor({ mode, order, back }: { mode: OrderMode; order?: BusinessOrder; back: { href: string; label: string } }) {
  const isSale = mode === 'sale';
  const basePath = isSale ? '/sales-orders' : '/purchase-orders';
  const kind = isSale ? 'customer' : 'supplier';
  const router = useRouter();
  const refresh = useRefreshData();
  const notify = useStore((state) => state.notify);
  const shop = useStore((state) => state.shop);
  const [start] = useState(() => {
    const values: OrderValues = {
      party: savedParty(isSale ? order?.customer : order?.supplier),
      partyText: '',
      date: order ? toDateInput(order.orderDate) : today(),
      expected: toDateInput(order?.expectedDate),
      gstType: order?.gstType || 'INTRA_STATE',
      discount: asNumber(order?.orderDiscount),
      notes: order?.notes || '',
    };
    if (!order) return { values, lines: [] as BillLine[], gstEnabled: true };
    const items = order.items.map((line) => ({
      ...line,
      itemId: line.itemId || undefined,
      item: line.item || undefined,
      name: line.itemName,
      description: line.description || undefined,
      hsnCode: line.hsnCode || undefined,
      custom: !line.itemId,
    }));
    return { values, ...editableLines(items) };
  });
  const [values, setValues] = useState(start.values);
  const [lines, setLinesState] = useState(start.lines);
  const [gstEnabled, setGstEnabled] = useState(start.gstEnabled);
  const [errors, setErrors] = useState<OrderErrors>({});
  const [saving, setSaving] = useState<'DRAFT' | 'CONFIRMED' | null>(null);
  const [customItem, setCustomItem] = useState<string | null>(null);
  const actionsRef = useRef<HTMLDivElement>(null);

  const set = (patch: Partial<OrderValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setErrors({});
  };
  const setLines = (update: (lines: BillLine[]) => BillLine[]) => {
    setLinesState(update);
    setErrors({});
  };
  const totals = useMemo(
    () => calculateBill(gstEnabled ? lines : lines.map((line) => ({ ...line, gstRate: 0 })), values.gstType, values.discount, shop?.roundOff ?? true),
    [lines, gstEnabled, values.gstType, values.discount, shop?.roundOff],
  );
  const confirmed = order?.status === 'CONFIRMED';

  const fail = (next: OrderErrors) => {
    setErrors(next);
    requestAnimationFrame(() =>
      document.querySelector('#order-form [aria-invalid="true"], #order-form [role="alert"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
    );
  };
  const findProblem = (): OrderErrors | null => {
    const typed = values.partyText.trim();
    if (values.party.kind === 'none' && typed) return { party: `Pick “${typed}” from the list, or add them as a new ${kind}.` };
    if (values.party.kind === 'new' && !values.party.name.trim()) return { party: `Enter the ${kind}’s name.` };
    if (!isSale && values.party.kind === 'none') return { party: 'Choose who you are ordering from.' };
    if (!values.date) return { date: 'Enter the order date.' };
    if (values.expected && values.expected < values.date) return { expected: 'This is before the order date.' };
    if (!lines.length) return { lines: 'Add at least one item.' };
    if (lines.some((line) => lineProblem(line, false))) return { lines: 'Check the lines marked in red.' };
    if (discountProblem(values.discount, totals)) return { form: discountProblem(values.discount, totals) };
    return null;
  };

  const submit = async (status: 'DRAFT' | 'CONFIRMED') => {
    if (saving) return;
    const problem = findProblem();
    if (problem) return fail(problem);
    setErrors({});
    setSaving(status);
    try {
      let partyId = partyIdOf(values.party);
      if (values.party.kind === 'new') {
        const details = { name: values.party.name.trim(), phone: values.party.phone.trim() };
        const created = await (isSale ? customerService.create(details) : supplierService.create(details));
        partyId = getId(created);
        // Kept as the choice, so trying again after an error doesn't add them twice.
        setValues((current) => ({ ...current, party: savedParty(created) }));
      }
      const payload: OrderPayload = {
        ...(isSale ? { customerId: partyId || null } : { supplierId: partyId }),
        orderDate: values.date,
        expectedDate: values.expected,
        status,
        gstType: values.gstType,
        discount: values.discount,
        notes: values.notes.trim(),
        items: linePayload(lines, gstEnabled),
      };
      const saved = order ? await orderService.update(mode, order.id, payload) : await orderService.create(mode, payload);
      void refresh();
      notify({
        title: confirmed ? 'Changes saved' : status === 'DRAFT' ? 'Draft order saved' : 'Order confirmed',
        message: `${saved.orderNumber} · ${formatCurrency(saved.grandTotal)}`,
        type: 'success',
      });
      router.replace(`${basePath}/${saved.id}`);
    } catch (error) {
      setSaving(null);
      fail({ form: getErrorMessage(error, 'This order could not be saved.') });
    }
  };

  return (
    <>
      <PageHeader
        back={back}
        title={order ? `Edit ${order.orderNumber}` : isSale ? 'New sales order' : 'New purchase order'}
        badge={order && <StatusBadge status={order.status} />}
        description={isSale ? 'Stock and money change only when the order becomes a sale.' : 'Stock and money change only when the goods arrive and the order becomes a purchase.'}
      />
      <form id="order-form" noValidate onSubmit={(event) => event.preventDefault()} className={BILL_LAYOUT}>
        <div className="min-w-0 space-y-5">
          <Card>
            <div className="grid items-start gap-4 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(0,1fr)_11rem_11rem]">
              <PartyPicker
                kind={kind}
                value={values.party}
                onChange={(party) => set({ party, partyText: '' })}
                text={values.partyText}
                onTextChange={(partyText) => set({ partyText })}
                allowWalkIn={isSale}
                allowNew
                required={!isSale}
                error={errors.party}
                containerClassName="sm:col-span-2 lg:col-span-1"
              />
              <Input label="Order date" type="date" required value={values.date} error={errors.date} onChange={(event) => set({ date: event.target.value })} />
              <Input
                label={isSale ? 'Deliver by (optional)' : 'Expected (optional)'}
                type="date"
                min={values.date}
                value={values.expected}
                error={errors.expected}
                onChange={(event) => set({ expected: event.target.value })}
              />
            </div>
            <GstControls enabled={gstEnabled} onEnabledChange={setGstEnabled} type={values.gstType} onTypeChange={(gstType) => set({ gstType })} />
          </Card>
          <BillLines
            mode={mode}
            document="order"
            lines={lines}
            setLines={setLines}
            totals={totals}
            gstEnabled={gstEnabled}
            onCustom={isSale ? setCustomItem : undefined}
            error={errors.lines}
          />
          <Card className="p-4 sm:p-5">
            <Textarea
              label="Notes (optional)"
              placeholder={isSale ? 'Delivery address, site contact or terms' : 'Delivery instructions or terms'}
              rows={2}
              maxLength={2000}
              value={values.notes}
              onChange={(event) => set({ notes: event.target.value })}
            />
          </Card>
        </div>

        <Card className="min-[1360px]:sticky min-[1360px]:top-[5.25rem]">
          <div className="p-4 sm:p-5">
            <BillSummary totals={totals} gstType={values.gstType} discount={values.discount} onDiscountChange={(discount) => set({ discount })} />
          </div>
          <div ref={actionsRef} className="grid gap-2 border-t border-line p-4 sm:p-5">
            {errors.form && (
              <Alert variant="danger" className="mb-2">
                {errors.form}
              </Alert>
            )}
            <Button size="lg" loading={saving === 'CONFIRMED'} disabled={!!saving} onClick={() => void submit('CONFIRMED')}>
              {confirmed ? 'Save changes' : 'Confirm order'}
            </Button>
            {!confirmed && (
              <>
                <Button variant="secondary" loading={saving === 'DRAFT'} disabled={!!saving} onClick={() => void submit('DRAFT')}>
                  Save as draft
                </Button>
                <p className="mt-1 text-xs leading-5 text-ink-3">
                  {isSale ? 'Use a draft for a quotation the customer is still thinking about.' : 'Use a draft while you are still putting the list together.'}
                </p>
              </>
            )}
          </div>
        </Card>
      </form>
      <SaveBar
        total={totals.grandTotal}
        count={lines.length}
        until={actionsRef}
        action={
          <Button loading={saving === 'CONFIRMED'} disabled={!!saving} onClick={() => void submit('CONFIRMED')}>
            {confirmed ? 'Save' : 'Confirm'}
          </Button>
        }
      />
      {isSale && (
        <CustomItemModal
          open={customItem !== null}
          name={customItem || ''}
          onClose={() => setCustomItem(null)}
          onAdd={(line) => setLines((current) => [...current, line])}
          gstEnabled={gstEnabled}
          target="order"
        />
      )}
    </>
  );
}
