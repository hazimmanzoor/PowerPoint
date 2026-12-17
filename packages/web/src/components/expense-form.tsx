'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { PaymentModes } from './bill-parts';
import { Alert, Button, Input, Modal, NumberField, Select } from './ui';
import { EXPENSE_CATEGORIES } from '@/lib/constants';
import { getErrorMessage } from '@/lib/errors';
import { useRefreshData } from '@/lib/hooks';
import { expenseService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { formatCurrency, getId, toDateInput, today } from '@/lib/utils';
import type { Expense, PaymentMode } from '@/lib/types';

interface ExpenseValues {
  title: string;
  category: string;
  amount: number;
  expenseDate: string;
  vendor: string;
  paymentMode: PaymentMode;
  reference: string;
}
const startFrom = (expense?: Expense | null): ExpenseValues => ({
  title: expense?.title || '',
  category: expense?.category || '',
  amount: expense?.amount || 0,
  expenseDate: expense ? toDateInput(expense.expenseDate) : today(),
  vendor: expense?.vendor || '',
  paymentMode: expense?.paymentMode || 'CASH',
  reference: expense?.reference || '',
});

export function ExpenseFormModal({ open, onClose, expense }: { open: boolean; onClose: () => void; expense?: Expense | null }) {
  const notify = useStore((state) => state.notify);
  const refresh = useRefreshData();
  const [values, setValues] = useState(() => startFrom(expense));
  const [errors, setErrors] = useState<Partial<Record<keyof ExpenseValues | 'form', string>>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    setValues(startFrom(expense));
    setErrors({});
    setSaving(false);
  }, [open, expense]);
  const set = (patch: Partial<ExpenseValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setErrors({});
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const problems = {
      ...(values.title.trim() ? {} : { title: 'Say what the money was spent on.' }),
      ...(values.category ? {} : { category: 'Choose a category.' }),
      ...(values.amount > 0 ? {} : { amount: 'Enter an amount.' }),
      ...(values.expenseDate ? {} : { expenseDate: 'Enter a date.' }),
    };
    if (Object.keys(problems).length) return setErrors(problems);
    setSaving(true);
    try {
      const payload = { ...values, title: values.title.trim(), vendor: values.vendor.trim(), reference: values.reference.trim() };
      await (expense ? expenseService.update(getId(expense), payload) : expenseService.create(payload));
      notify({ title: expense ? 'Expense updated' : 'Expense recorded', message: `${payload.title} · ${formatCurrency(payload.amount)}`, type: 'success' });
      void refresh();
      onClose();
    } catch (error) {
      setErrors({ form: getErrorMessage(error, 'This expense could not be saved.') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={expense ? 'Edit expense' : 'Record expense'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="expense-form" loading={saving}>
            {expense ? 'Save changes' : 'Record expense'}
          </Button>
        </>
      }
    >
      <form id="expense-form" noValidate onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Description"
          placeholder="For example, December shop rent"
          required
          data-autofocus
          maxLength={2000}
          value={values.title}
          onChange={(event) => set({ title: event.target.value })}
          error={errors.title}
          containerClassName="sm:col-span-2"
        />
        <Select label="Category" required value={values.category} onChange={(event) => set({ category: event.target.value })} error={errors.category}>
          <option value="" disabled>
            Choose a category
          </option>
          {EXPENSE_CATEGORIES.map((category) => (
            <option key={category.value} value={category.value}>
              {category.label}
            </option>
          ))}
        </Select>
        <NumberField money label="Amount" required value={values.amount} onChange={(amount) => set({ amount })} error={errors.amount} />
        <Input label="Date" type="date" required value={values.expenseDate} onChange={(event) => set({ expenseDate: event.target.value })} error={errors.expenseDate} />
        <Input label="Paid to (optional)" placeholder="Person or business" maxLength={200} value={values.vendor} onChange={(event) => set({ vendor: event.target.value })} />
        <div className="sm:col-span-2">
          <PaymentModes value={values.paymentMode} onChange={(paymentMode) => set({ paymentMode })} />
        </div>
        <Input
          label="Reference (optional)"
          placeholder="Bill or transaction number"
          maxLength={100}
          value={values.reference}
          onChange={(event) => set({ reference: event.target.value })}
          containerClassName="sm:col-span-2"
        />
        {errors.form && (
          <div className="sm:col-span-2">
            <Alert variant="danger">{errors.form}</Alert>
          </div>
        )}
      </form>
    </Modal>
  );
}
