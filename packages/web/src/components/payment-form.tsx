'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { PaymentModes } from './bill-parts';
import { Combobox } from './combobox';
import { partyIdOf, PartyPicker, savedParty, type PartyChoice } from './party-picker';
import { Alert, Button, Input, Modal, NumberField, Segmented, Textarea } from './ui';
import { customerName, purchaseNumber } from '@/lib/bills';
import { getErrorMessage } from '@/lib/errors';
import { useRefreshData } from '@/lib/hooks';
import { paymentService, purchaseService, saleService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { asNumber, formatCurrency, getId, round, shortDate, toDateInput, today } from '@/lib/utils';
import type { Customer, Payment, PaymentMode, Purchase, Sale, Supplier } from '@/lib/types';

type Type = Payment['type'];
type Bill = Sale | Purchase;
interface LinkedBill { id: string; number: string; balance: number }

interface PaymentValues {
  type: Type;
  party: PartyChoice;
  partyText: string;
  bill: LinkedBill | null;
  amount: number;
  date: string;
  mode: PaymentMode;
  reference: string;
  notes: string;
}

const linkedBill = (bill: Bill, type: Type): LinkedBill => ({
  id: getId(bill),
  number: type === 'RECEIVED' ? (bill as Sale).invoiceNumber : purchaseNumber(bill as Purchase),
  balance: asNumber(bill.balanceAmount),
});
const billParty = (bill: Bill, type: Type) => savedParty(type === 'RECEIVED' ? (bill as Sale).customer : (bill as Purchase).supplier);

/**
 * Records money received or paid. Opened from a bill it settles that bill; opened for a customer or
 * supplier it can settle one of their open bills or simply lower the balance.
 */
export function PaymentFormModal({
  open,
  onClose,
  payment,
  fixedType,
  bill,
  customer,
  supplier,
}: {
  open: boolean;
  onClose: () => void;
  payment?: Payment | null;
  fixedType?: Type;
  bill?: Bill;
  customer?: Customer;
  supplier?: Supplier;
}) {
  const notify = useStore((state) => state.notify);
  const refresh = useRefreshData();
  const initial = (): PaymentValues => {
    if (payment) {
      const linked = payment.type === 'RECEIVED' ? payment.sale : payment.purchase;
      const linkedId = payment.saleId || payment.purchaseId || getId(linked);
      return {
        type: payment.type,
        party: savedParty(payment.customer || payment.supplier),
        partyText: '',
        bill: linkedId ? { id: linkedId, number: payment.sale?.invoiceNumber || payment.purchase?.billNumber || 'Linked bill', balance: Infinity } : null,
        amount: payment.amount,
        date: toDateInput(payment.paymentDate),
        mode: payment.paymentMode,
        reference: payment.reference || '',
        notes: payment.notes || '',
      };
    }
    const type = fixedType || 'RECEIVED';
    const linked = bill ? linkedBill(bill, type) : null;
    const party = bill ? billParty(bill, type) : savedParty(customer || supplier);
    return { type, party, partyText: '', bill: linked, amount: linked?.balance || 0, date: today(), mode: 'CASH', reference: '', notes: '' };
  };
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<{ party?: string; amount?: string; date?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    setValues(initial());
    setError({});
    setSaving(false);
    // Only opening the dialog fills it in. A refresh behind it must not undo what is being typed.
  }, [open, payment]);
  const set = (patch: Partial<PaymentValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setError({});
  };

  const received = values.type === 'RECEIVED';
  const partyId = partyIdOf(values.party);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const kind = received ? 'customer' : 'supplier';
    if (!values.bill && !partyId) return setError({ party: values.partyText.trim() ? `Pick “${values.partyText.trim()}” from the list.` : `Choose a ${kind}.` });
    if (!(values.amount > 0)) return setError({ amount: 'Enter an amount.' });
    if (values.bill && values.amount > round(values.bill.balance + 0.004)) {
      return setError({ amount: `Only ${formatCurrency(values.bill.balance)} is still due on ${values.bill.number}.` });
    }
    if (!values.date) return setError({ date: 'Enter a date.' });

    setSaving(true);
    try {
      const details = { amount: values.amount, paymentDate: values.date, paymentMode: values.mode, reference: values.reference.trim(), notes: values.notes.trim() };
      const saved = payment
        ? await paymentService.update(getId(payment), details)
        : await paymentService.create({
            ...details,
            type: values.type,
            ...(received ? { customerId: partyId || undefined, saleId: values.bill?.id } : { supplierId: partyId || undefined, purchaseId: values.bill?.id }),
          });
      notify({
        title: payment ? 'Payment updated' : received ? 'Receipt recorded' : 'Payment recorded',
        message: [formatCurrency(Math.abs(saved.amount)), values.party.kind === 'saved' ? values.party.party.name : values.bill?.number].filter(Boolean).join(' · '),
        type: 'success',
      });
      void refresh();
      onClose();
    } catch (cause) {
      setError({ form: getErrorMessage(cause, 'This payment could not be saved.') });
    } finally {
      setSaving(false);
    }
  };

  const title = payment ? 'Edit payment' : received ? 'Record receipt' : 'Record payment';
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={bill ? `${linkedBill(bill, values.type).number} · ${formatCurrency(asNumber(bill.balanceAmount))} still due` : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="payment-form" loading={saving}>
            {payment ? 'Save changes' : title}
          </Button>
        </>
      }
    >
      <form id="payment-form" noValidate onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {!fixedType && !payment && (
          <Segmented
            label="Direction"
            value={values.type}
            onChange={(type) => set({ type, party: { kind: 'none' }, partyText: '', bill: null })}
            options={[
              { value: 'RECEIVED', label: 'Received from a customer' },
              { value: 'PAID', label: 'Paid to a supplier' },
            ]}
            className="sm:col-span-2"
          />
        )}
        {!bill && (
          <>
            <PartyPicker
              kind={received ? 'customer' : 'supplier'}
              value={values.party}
              onChange={(party) => set({ party, partyText: '', bill: null })}
              text={values.partyText}
              onTextChange={(partyText) => set({ partyText })}
              required
              error={error.party}
              locked={payment ? 'To move a payment to somebody else, delete it and record it again.' : undefined}
              containerClassName="sm:col-span-2"
            />
            {partyId && !payment && (
              <BillPicker type={values.type} partyId={partyId} value={values.bill} onChange={(next) => set({ bill: next, amount: next ? next.balance : values.amount })} />
            )}
            {payment && values.bill && (
              <p className="text-13 text-ink-2 sm:col-span-2">
                This payment is for <span className="font-medium text-ink">{values.bill.number}</span>.
              </p>
            )}
          </>
        )}
        <NumberField money label="Amount" required data-autofocus value={values.amount} onChange={(amount) => set({ amount })} error={error.amount} />
        <Input label="Date" type="date" required value={values.date} onChange={(event) => set({ date: event.target.value })} error={error.date} />
        <div className="sm:col-span-2">
          <PaymentModes value={values.mode} onChange={(mode) => set({ mode })} />
        </div>
        <Input
          label="Reference (optional)"
          placeholder="UPI reference or cheque number"
          maxLength={100}
          value={values.reference}
          onChange={(event) => set({ reference: event.target.value })}
          containerClassName="sm:col-span-2"
        />
        <Textarea label="Notes (optional)" rows={2} maxLength={2000} value={values.notes} onChange={(event) => set({ notes: event.target.value })} containerClassName="sm:col-span-2" />
        {error.form && (
          <div className="sm:col-span-2">
            <Alert variant="danger">{error.form}</Alert>
          </div>
        )}
      </form>
    </Modal>
  );
}

/** Open bills of one customer or supplier. Leaving it empty lowers their balance without touching a bill. */
function BillPicker({ type, partyId, value, onChange }: { type: Type; partyId: string; value: LinkedBill | null; onChange: (bill: LinkedBill | null) => void }) {
  const [text, setText] = useState('');
  const received = type === 'RECEIVED';
  const query = useQuery({
    queryKey: [received ? 'sales' : 'purchases', 'open-bills', partyId],
    queryFn: async (): Promise<Bill[]> =>
      (received ? await saleService.list({ customerId: partyId, hasBalance: true, limit: 200 }) : await purchaseService.list({ supplierId: partyId, hasBalance: true, limit: 200 })).items,
    placeholderData: keepPreviousData,
  });
  const bills = (query.data || []).map((bill) => ({ bill, link: linkedBill(bill, type) })).filter(({ link }) => link.number.toLowerCase().includes(text.trim().toLowerCase()));
  if (query.data && !query.data.length) {
    return <p className="text-13 text-ink-3 sm:col-span-2">No unpaid bills. This goes on their account as an advance.</p>;
  }
  return (
    <Combobox
      label="For bill (optional)"
      placeholder="On account"
      text={value ? value.number : text}
      onTextChange={(next) => {
        setText(next);
        if (value) onChange(null);
      }}
      loading={query.isFetching}
      hint={value ? `${formatCurrency(value.balance)} is still due on this bill.` : 'Pick a bill to settle it, or leave this empty to lower the balance.'}
      containerClassName="sm:col-span-2"
      empty="No unpaid bill matches"
      options={bills.map(({ bill, link }) => ({
        key: link.id,
        onSelect: () => {
          setText('');
          onChange(link);
        },
        content: (
          <span className="flex items-baseline justify-between gap-4">
            <span className="min-w-0 truncate">
              <span className="font-medium">{link.number}</span>
              <span className="text-13 text-ink-3">
                {' '}
                · {shortDate(bill.invoiceDate)}
                {received && !(bill as Sale).customer ? ` · ${customerName(bill as Sale)}` : ''}
              </span>
            </span>
            <span className="shrink-0 tabular-nums">{formatCurrency(link.balance)}</span>
          </span>
        ),
      }))}
    />
  );
}
