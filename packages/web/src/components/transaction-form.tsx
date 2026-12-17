'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { BillLines, lineProblem } from './bill-lines';
import { BILL_LAYOUT, BillSummary, discountProblem, GstControls, PaymentModes, SaveBar } from './bill-parts';
import { CustomItemModal } from './custom-item-modal';
import { partyIdOf, PartyPicker, savedParty, type PartyChoice } from './party-picker';
import { NotYourRole, PageHeader, QueryError, StatusBadge } from './shared';
import { Alert, Button, Card, Input, NumberField, Segmented, Skeleton, Textarea } from './ui';
import { customerName, editableLines, linePayload, purchaseNumber } from '@/lib/bills';
import { salePdf } from '@/lib/documents';
import { clearBillDraft, loadBillDraft, saveBillDraft } from '@/lib/drafts';
import { getErrorMessage } from '@/lib/errors';
import { useRefreshData } from '@/lib/hooks';
import { useCan } from '@/lib/permissions';
import { customerService, itemService, purchaseService, saleService, supplierService } from '@/lib/services';
import type { Party } from '@/lib/parties';
import { useStore } from '@/lib/store';
import { usePdf } from '@/lib/use-pdf';
import { addDays, asNumber, calculateBill, formatCurrency, formatDateTime, getId, round, toDateInput, today, type BillLine } from '@/lib/utils';
import type { GstType, PaymentMode, Purchase, PurchasePayload, Sale, SalePayload } from '@/lib/types';

type Mode = 'sale' | 'purchase';
type Bill = Sale | Purchase;
type Intent = 'DRAFT' | 'COMPLETED' | 'PRINT';

interface BillForm {
  party: PartyChoice;
  /** Typed into the customer or supplier search but not picked. */
  partyText: string;
  billNumber: string;
  date: string;
  dueDate: string;
  gstType: GstType;
  credit: boolean;
  paymentMode: PaymentMode;
  /** Null until somebody types an amount: a new bill is then paid in full and a saved one keeps what was recorded. */
  paid: number | null;
  discount: number;
  notes: string;
}
interface BillErrors {
  party?: string;
  date?: string;
  lines?: string;
  paid?: string;
  form?: string;
}

const blankForm = (party: PartyChoice): BillForm => ({
  party,
  partyText: '',
  billNumber: '',
  date: today(),
  dueDate: '',
  gstType: 'INTRA_STATE',
  credit: false,
  paymentMode: 'CASH',
  paid: null,
  discount: 0,
  notes: '',
});

function partyOf(bill: Bill, isSale: boolean): PartyChoice {
  if (!isSale) return savedParty((bill as Purchase).supplier);
  const sale = bill as Sale;
  if (sale.customer) return savedParty(sale.customer);
  return sale.customerName ? { kind: 'new', name: sale.customerName, phone: sale.customerPhone || '' } : { kind: 'none' };
}

function openBill(bill: Bill, isSale: boolean) {
  const form: BillForm = {
    party: partyOf(bill, isSale),
    partyText: '',
    billNumber: isSale ? '' : (bill as Purchase).supplierInvoiceNumber || '',
    date: toDateInput(bill.invoiceDate),
    dueDate: toDateInput(bill.dueDate),
    gstType: bill.gstType,
    credit: bill.paymentType === 'CREDIT',
    paymentMode: bill.paymentMode && bill.paymentMode !== 'ADJUSTMENT' ? bill.paymentMode : 'CASH',
    paid: null,
    discount: asNumber(bill.discount),
    notes: bill.notes || '',
  };
  return { form, ...editableLines(bill.items, isSale && bill.status === 'COMPLETED') };
}

/** The first two digits of a GSTIN are the state code. */
const stateOf = (record?: { stateCode?: string; gstin?: string } | null) => record?.stateCode || record?.gstin?.slice(0, 2) || '';

export function TransactionForm({ mode, id }: { mode: Mode; id?: string }) {
  const isSale = mode === 'sale';
  const can = useCan();
  const allowed = isSale ? can.sell : can.buy;
  const requested = useSearchParams().get(isSale ? 'customerId' : 'supplierId') || '';
  const back = id ? { href: `${isSale ? '/sales' : '/purchases'}/${id}`, label: isSale ? 'Invoice' : 'Purchase bill' } : { href: isSale ? '/sales' : '/purchases', label: isSale ? 'Sales' : 'Purchases' };
  // Always read fresh: editing from an old copy would undo what somebody else has just saved.
  const bill = useQuery<Bill>({
    queryKey: ['bill-edit', mode, id],
    queryFn: () => (isSale ? saleService.get(id!) : purchaseService.get(id!)),
    enabled: !!id && allowed,
    gcTime: 0,
    staleTime: Infinity,
  });
  const party = useQuery<Party>({
    queryKey: [isSale ? 'customers' : 'suppliers', 'bill', requested],
    queryFn: () => (isSale ? customerService : supplierService).get(requested),
    enabled: !id && !!requested && allowed,
    retry: false,
  });

  const title = id ? (isSale ? 'Edit invoice' : 'Edit purchase') : isSale ? 'New sale' : 'New purchase';
  if (!allowed) {
    return (
      <>
        <PageHeader back={back} title={title} />
        <Card>
          <NotYourRole />
        </Card>
      </>
    );
  }
  if (id && bill.error) {
    return (
      <>
        <PageHeader back={back} title={title} />
        <Card>
          <QueryError error={bill.error} onRetry={() => bill.refetch()} title="This bill could not be opened" />
        </Card>
      </>
    );
  }
  if ((id && !bill.data) || party.isLoading) {
    return (
      <div role="status" aria-label="Loading" className="space-y-6">
        <Skeleton className="h-14 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }
  if (bill.data?.status === 'CANCELLED') {
    return (
      <>
        <PageHeader back={back} title={isSale ? (bill.data as Sale).invoiceNumber : purchaseNumber(bill.data as Purchase)} badge={<StatusBadge status="CANCELLED" />} />
        <Alert variant="warning" title="This bill is cancelled">
          Cancelled bills are kept as they are and cannot be edited.
        </Alert>
      </>
    );
  }
  return <BillEditor key={id || 'new'} mode={mode} bill={bill.data} party={party.data} back={back} />;
}

function BillEditor({ mode, bill, party: requested, back }: { mode: Mode; bill?: Bill; party?: Party; back: { href: string; label: string } }) {
  const isSale = mode === 'sale';
  const basePath = isSale ? '/sales' : '/purchases';
  const router = useRouter();
  const refresh = useRefreshData();
  const pdf = usePdf();
  const notify = useStore((state) => state.notify);
  const shop = useStore((state) => state.shop);
  const userId = useStore((state) => getId(state.user));
  const completed = bill?.status === 'COMPLETED';

  const [draft, setDraft] = useState(() => (bill ? null : loadBillDraft<BillForm>(mode, userId)));
  const [start] = useState(() => {
    if (bill) return openBill(bill, isSale);
    // A bill started for somebody in particular is not mixed up with one left unfinished.
    if (draft && !requested) return { form: { ...blankForm({ kind: 'none' }), ...draft.form }, lines: draft.lines, gstEnabled: draft.gstEnabled };
    return { form: blankForm(savedParty(requested)), lines: [] as BillLine[], gstEnabled: true };
  });
  const [form, setForm] = useState(start.form);
  const [lines, setLinesState] = useState(start.lines);
  const [gstEnabled, setGstEnabled] = useState(start.gstEnabled);
  const [errors, setErrors] = useState<BillErrors>({});
  const [saving, setSaving] = useState<Intent | null>(null);
  const [customItem, setCustomItem] = useState<string | null>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const finished = useRef(false);

  const set = (patch: Partial<BillForm>) => {
    setForm((current) => ({ ...current, ...patch }));
    setErrors({});
  };
  const setLines = (update: (lines: BillLine[]) => BillLine[]) => {
    setLinesState(update);
    setErrors({});
  };

  /** Stock may have moved while this bill was put aside. */
  const refreshStock = async (kept: BillLine[]) => {
    const ids = [...new Set(kept.filter((line) => !line.custom).map((line) => line.itemId))];
    const items = await Promise.allSettled(ids.map((itemId) => itemService.get(itemId)));
    const stock = new Map(items.flatMap((item) => (item.status === 'fulfilled' ? [[getId(item.value), asNumber(item.value.stock)] as const] : [])));
    setLinesState((current) => current.map((line) => (stock.has(line.itemId) ? { ...line, stock: stock.get(line.itemId) } : line)));
  };
  useEffect(() => {
    if (draft && !requested) void refreshStock(draft.lines);
    // Once, when the page opens with an unfinished bill.
  }, []);

  // An unfinished new bill survives a refresh, a closed tab or a wrong tap.
  useEffect(() => {
    if (bill || finished.current || (requested && !lines.length)) return;
    saveBillDraft(mode, userId, { form, lines, gstEnabled });
  }, [bill, requested, mode, userId, form, lines, gstEnabled]);

  const totals = useMemo(
    () => calculateBill(gstEnabled ? lines : lines.map((line) => ({ ...line, gstRate: 0 })), form.gstType, form.discount, shop?.roundOff ?? true),
    [lines, gstEnabled, form.gstType, form.discount, shop?.roundOff],
  );
  const total = totals.grandTotal;
  const recorded = completed ? asNumber(bill.paidAmount) : 0;
  const received = completed ? (form.paid ?? recorded) : form.credit ? 0 : (form.paid ?? total);
  const balance = Math.max(0, round(total - received));
  /** Cash handed over above the total is given back, not recorded. */
  const change = isSale && !completed && !form.credit && form.paymentMode === 'CASH' ? Math.max(0, round(received - total)) : 0;
  const tooMuch = change ? 0 : Math.max(0, round(received - total));
  const owes = balance > 0 || (!completed && form.credit);
  const differentState =
    form.party.kind === 'saved' && form.gstType === 'INTRA_STATE' && !!stateOf(shop) && !!stateOf(form.party.party) && stateOf(shop) !== stateOf(form.party.party);

  const fail = (next: BillErrors) => {
    setErrors(next);
    requestAnimationFrame(() =>
      document.querySelector('#bill-form [aria-invalid="true"], #bill-form [role="alert"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
    );
  };

  const findProblem = (intent: Intent): BillErrors | null => {
    const kind = isSale ? 'customer' : 'supplier';
    const typed = form.partyText.trim();
    if (form.party.kind === 'none' && typed) return { party: `Pick “${typed}” from the list, or add them as a new ${kind}.` };
    if (form.party.kind === 'new' && !form.party.name.trim()) return { party: `Enter the ${kind}’s name.` };
    if (!isSale && form.party.kind === 'none') return { party: 'Choose who you bought from.' };
    if (!form.date) return { date: 'Enter the date on the bill.' };
    if (!lines.length) return { lines: 'Add at least one item.' };
    if (lines.some((line) => lineProblem(line, isSale && intent !== 'DRAFT'))) return { lines: 'Check the lines marked in red.' };
    if (discountProblem(form.discount, totals)) return { form: discountProblem(form.discount, totals) };
    if (intent === 'DRAFT') return null;
    if (form.paid !== null && form.paid < 0) return { paid: 'The amount cannot be negative.' };
    if (tooMuch) return { paid: completed ? ' ' : `This is ${formatCurrency(tooMuch)} more than the total.` };
    if (!completed && !form.credit && received <= 0 && total > 0) return { paid: isSale ? 'Enter what you received, or choose On credit.' : 'Enter what you paid, or choose On credit.' };
    if (isSale && !completed && balance > 0 && form.party.kind === 'none') {
      return { party: `Choose a customer, so the ${formatCurrency(balance)} still owed goes on their account.` };
    }
    return null;
  };

  /** Saves a new name first where the bill needs its id. Picking it here means a retry won't create it twice. */
  const resolveParty = async (): Promise<string> => {
    if (form.party.kind !== 'new') return partyIdOf(form.party);
    const details = { name: form.party.name.trim(), phone: form.party.phone.trim() };
    const created = await (isSale ? customerService.create(details) : supplierService.create(details));
    set({ party: savedParty(created) });
    return getId(created);
  };

  const submit = async (intent: Intent) => {
    if (saving) return;
    const problem = findProblem(intent);
    if (problem) return fail(problem);
    setErrors({});
    setSaving(intent);

    const status = intent === 'DRAFT' ? ('DRAFT' as const) : ('COMPLETED' as const);
    const shared = {
      invoiceDate: form.date,
      dueDate: owes ? form.dueDate : '',
      gstType: form.gstType,
      discount: form.discount,
      notes: form.notes.trim(),
      status,
      ...(completed
        ? form.paid !== null && form.paid !== recorded && { paidAmount: form.paid, paymentMode: form.paymentMode }
        : {
            paymentType: form.credit ? ('CREDIT' as const) : ('CASH' as const),
            paymentMode: form.credit ? undefined : form.paymentMode,
            paidAmount: intent === 'DRAFT' || form.credit || form.paid === null ? undefined : Math.min(form.paid, total),
          }),
    };
    const items = linePayload(lines, gstEnabled);

    try {
      let saved: Bill;
      if (isSale) {
        const payload = { ...shared, items } as SalePayload;
        const before = bill ? partyOf(bill, true) : null;
        const { party } = form;
        if (!bill) {
          // The API matches a new name to a saved customer, or adds them, in the same step as the bill.
          if (party.kind === 'new') Object.assign(payload, { customerName: party.name.trim(), customerPhone: party.phone.trim() });
          else payload.customerId = partyIdOf(party) || undefined;
        } else if (JSON.stringify(party) !== JSON.stringify(before)) {
          if (party.kind === 'new' && before?.kind === 'new') Object.assign(payload, { customerName: party.name.trim(), customerPhone: party.phone.trim() });
          else Object.assign(payload, { customerId: (await resolveParty()) || null, customerName: null, customerPhone: null });
        }
        saved = bill ? await saleService.update(getId(bill), payload) : await saleService.create(payload);
      } else {
        const payload = { ...shared, items, supplierId: await resolveParty(), supplierInvoiceNumber: form.billNumber.trim() } as PurchasePayload;
        saved = bill ? await purchaseService.update(getId(bill), payload) : await purchaseService.create(payload);
      }
      finished.current = true;
      if (!bill) clearBillDraft(mode, userId);
      void refresh();
      const number = isSale ? (saved as Sale).invoiceNumber : purchaseNumber(saved as Purchase);
      notify({
        title: intent === 'DRAFT' ? 'Draft saved' : completed ? 'Changes saved' : isSale ? 'Sale completed' : 'Purchase recorded',
        message: `${number} · ${formatCurrency(saved.grandTotal)}`,
        type: 'success',
      });
      if (intent === 'PRINT') void pdf.print(salePdf(saved as Sale, shop));
      // Replaced, so Back goes to the list instead of an emptied form.
      router.replace(`${basePath}/${getId(saved)}`);
    } catch (error) {
      setSaving(null);
      fail({ form: getErrorMessage(error, 'This bill could not be saved.') });
    }
  };

  const startOver = () => {
    clearBillDraft(mode, userId);
    setDraft(null);
    setForm(blankForm(savedParty(requested)));
    setLinesState([]);
    setGstEnabled(true);
    setErrors({});
  };
  const openDraft = () => {
    if (!draft) return;
    setForm({ ...blankForm({ kind: 'none' }), ...draft.form });
    setLinesState(draft.lines);
    void refreshStock(draft.lines);
    setGstEnabled(draft.gstEnabled);
    setDraft(null);
  };

  const number = bill ? (isSale ? (bill as Sale).invoiceNumber : purchaseNumber(bill as Purchase)) : '';
  const title = bill ? `Edit ${number}` : isSale ? 'New sale' : 'New purchase';
  const completeLabel = completed ? 'Save changes' : isSale ? 'Complete sale' : 'Complete purchase';
  const partyLocked = completed && recorded > 0 ? `This bill has ${isSale ? 'receipts' : 'payments'}, so the ${isSale ? 'customer' : 'supplier'} stays the same.` : undefined;

  return (
    <>
      <PageHeader
        back={back}
        title={title}
        badge={bill && <StatusBadge status={bill.status} />}
        description={bill ? `${isSale ? customerName(bill as Sale) : (bill as Purchase).supplier?.name || 'Supplier'} · ${formatCurrency(bill.grandTotal)} when last saved` : undefined}
      />
      {draft && (
        <Alert
          variant="info"
          className="mb-5"
          title={requested ? `You have an unfinished ${isSale ? 'sale' : 'purchase'}` : `Your unfinished ${isSale ? 'sale' : 'purchase'} is back`}
          onClose={() => setDraft(null)}
          action={
            <Button size="sm" variant="secondary" onClick={requested ? openDraft : startOver}>
              {requested ? 'Open it' : 'Start over'}
            </Button>
          }
        >
          Last changed {formatDateTime(draft.savedAt)}.
        </Alert>
      )}

      <form id="bill-form" noValidate onSubmit={(event) => event.preventDefault()} className={BILL_LAYOUT}>
        <div className="min-w-0 space-y-5">
          <Card>
            <div className={isSale ? 'grid items-start gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_11rem] sm:p-5' : 'grid items-start gap-4 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(0,1fr)_12rem_11rem]'}>
              <PartyPicker
                kind={isSale ? 'customer' : 'supplier'}
                value={form.party}
                onChange={(party) => set({ party, partyText: '' })}
                text={form.partyText}
                onTextChange={(partyText) => set({ partyText })}
                allowWalkIn={isSale}
                allowNew
                required={!isSale}
                error={errors.party}
                locked={partyLocked}
                containerClassName={isSale ? undefined : 'sm:col-span-2 lg:col-span-1'}
              />
              {!isSale && <Input label="Supplier bill no." placeholder="As printed on their bill" maxLength={80} value={form.billNumber} onChange={(event) => set({ billNumber: event.target.value })} />}
              <Input label={isSale ? 'Invoice date' : 'Bill date'} type="date" required value={form.date} error={errors.date} onChange={(event) => set({ date: event.target.value })} />
            </div>
            <GstControls
              enabled={gstEnabled}
              onEnabledChange={setGstEnabled}
              type={form.gstType}
              onTypeChange={(gstType) => set({ gstType })}
              hint={differentState ? `This ${isSale ? 'customer' : 'supplier'} is registered in another state. Choose IGST if the goods move between states.` : undefined}
            />
          </Card>

          <BillLines
            mode={mode}
            lines={lines}
            setLines={setLines}
            totals={totals}
            gstEnabled={gstEnabled}
            limitStock={isSale}
            onCustom={isSale ? setCustomItem : undefined}
            error={errors.lines}
          />

          <Card className="p-4 sm:p-5">
            <Textarea
              label="Notes (optional)"
              placeholder={isSale ? 'Delivery, warranty or terms. Printed on the invoice.' : 'Delivery or terms'}
              rows={2}
              maxLength={2000}
              value={form.notes}
              onChange={(event) => set({ notes: event.target.value })}
            />
          </Card>
        </div>

        <Card className="min-[1360px]:sticky min-[1360px]:top-[5.25rem]">
          <div className="p-4 sm:p-5">
            <BillSummary totals={totals} gstType={form.gstType} discount={form.discount} onDiscountChange={(discount) => set({ discount })} />
          </div>

          <div className="space-y-4 border-t border-line p-4 sm:p-5">
            {completed ? (
              <NumberField
                money
                label={isSale ? 'Received so far' : 'Paid so far'}
                value={received}
                onChange={(paid) => set({ paid })}
                error={errors.paid?.trim()}
                aria-invalid={tooMuch > 0 || undefined}
                hint={
                  form.paid !== null && form.paid !== recorded && !tooMuch
                    ? `${formatCurrency(Math.abs(round(form.paid - recorded)))} will be recorded as ${form.paid > recorded ? (isSale ? 'received' : 'paid') : 'returned'}, dated as this bill.`
                    : 'Change this only to correct what was recorded.'
                }
              />
            ) : (
              <>
                <Segmented
                  label="Payment type"
                  value={form.credit ? 'CREDIT' : 'CASH'}
                  onChange={(value) => set({ credit: value === 'CREDIT' })}
                  options={[
                    { value: 'CASH', label: 'Paid now' },
                    { value: 'CREDIT', label: 'On credit' },
                  ]}
                />
                {!form.credit && (
                  <>
                    <PaymentModes value={form.paymentMode} onChange={(paymentMode) => set({ paymentMode })} />
                    <NumberField
                      money
                      label={isSale ? 'Amount received' : 'Amount paid'}
                      value={received}
                      onChange={(paid) => set({ paid })}
                      error={errors.paid}
                      rightElement={
                        form.paid !== null && form.paid !== total ? (
                          <button type="button" onClick={() => set({ paid: null })} className="text-link mr-1.5 text-13">
                            Full
                          </button>
                        ) : undefined
                      }
                      className="pr-14"
                    />
                  </>
                )}
              </>
            )}

            {completed && tooMuch > 0 && (
              <Alert variant="warning" title={`${formatCurrency(tooMuch)} more than the new total`}>
                <p>{isSale ? 'Give the difference back to the customer' : 'Get the difference back from the supplier'} and record it with this change.</p>
                <button type="button" onClick={() => set({ paid: total })} className="text-link mt-1.5 text-sm">
                  Record {formatCurrency(round(recorded - total))} returned
                </button>
              </Alert>
            )}
            {change > 0 && (
              <p className="flex items-baseline justify-between gap-4 rounded bg-success-soft px-3 py-2.5 text-sm">
                <span className="text-ink-2">Change to give back</span>
                <span className="text-base font-semibold tabular-nums">{formatCurrency(change)}</span>
              </p>
            )}
            {balance > 0 && (
              <p className="flex items-baseline justify-between gap-4 rounded bg-warning-soft px-3 py-2.5 text-sm">
                <span className="text-ink-2">{isSale ? 'Balance due' : 'Balance to pay'}</span>
                <span className="text-base font-semibold tabular-nums">{formatCurrency(balance)}</span>
              </p>
            )}
            {owes && (
              <div>
                <Input label="Due date (optional)" type="date" min={form.date} value={form.dueDate} onChange={(event) => set({ dueDate: event.target.value })} />
                <div className="mt-2 flex gap-1.5">
                  {[7, 15, 30].map((days) => (
                    <Button key={days} size="sm" variant="secondary" className="flex-1" disabled={!form.date} onClick={() => set({ dueDate: addDays(form.date, days) })}>
                      {days} days
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {errors.form && <Alert variant="danger">{errors.form}</Alert>}
            <div ref={actionsRef} className="grid grid-cols-2 gap-2">
              <Button size="lg" className="col-span-2" loading={saving === 'COMPLETED'} disabled={!!saving} onClick={() => void submit('COMPLETED')}>
                {completeLabel}
              </Button>
              {isSale && (
                <Button variant="secondary" className={completed ? 'col-span-2' : undefined} loading={saving === 'PRINT'} disabled={!!saving} onClick={() => void submit('PRINT')} leftIcon={<Printer className="h-4 w-4" />}>
                  {completed ? 'Save and print' : 'And print'}
                </Button>
              )}
              {!completed && (
                <Button variant="secondary" className={isSale ? undefined : 'col-span-2'} loading={saving === 'DRAFT'} disabled={!!saving} onClick={() => void submit('DRAFT')}>
                  Save as draft
                </Button>
              )}
            </div>
            {!completed && <p className="text-xs leading-5 text-ink-3">A draft doesn’t change stock or balances until you complete it.</p>}
          </div>
        </Card>
      </form>

      <SaveBar
        total={total}
        count={lines.length}
        until={actionsRef}
        action={
          <Button loading={saving === 'COMPLETED'} disabled={!!saving} onClick={() => void submit('COMPLETED')}>
            {completed ? 'Save' : 'Complete'}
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
        />
      )}
    </>
  );
}
