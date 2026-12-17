'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Button, Input, Modal, NumberField, Segmented, Textarea } from './ui';
import { getErrorMessage } from '@/lib/errors';
import { useRefreshData } from '@/lib/hooks';
import { balanceOf, type Party } from '@/lib/parties';
import { statementService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { formatCurrency, getId, round, today } from '@/lib/utils';
import type { PartyKind } from '@/lib/types';

const blank = () => ({ less: true, amount: 0, date: today(), notes: '' });

/** Corrects a balance without any money changing hands, for a credit note or an old mistake. */
export function AdjustBalance({ kind, party, open, onClose }: { kind: PartyKind; party: Party; open: boolean; onClose: () => void }) {
  const notify = useStore((state) => state.notify);
  const refresh = useRefreshData();
  const [values, setValues] = useState(blank);
  const [error, setError] = useState<{ amount?: string; date?: string; notes?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    setValues(blank());
    setError({});
    setSaving(false);
  }, [open]);
  const set = (patch: Partial<ReturnType<typeof blank>>) => {
    setValues((current) => ({ ...current, ...patch }));
    setError({});
  };
  const amount = (values.less ? -1 : 1) * values.amount;
  const after = round(balanceOf(party) + amount);
  const afterText = after < 0 ? `${formatCurrency(-after)} in advance` : formatCurrency(after);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const notes = values.notes.trim();
    const problems = {
      ...(values.amount > 0 ? {} : { amount: 'Enter an amount.' }),
      ...(values.date ? {} : { date: 'Enter a date.' }),
      ...(notes ? {} : { notes: 'Say why, so it can be understood later.' }),
    };
    if (Object.keys(problems).length) return setError(problems);
    setSaving(true);
    try {
      await statementService.adjust(kind, getId(party), { amount, notes, paymentDate: values.date });
      notify({ title: 'Balance adjusted', message: `${party.name} · ${afterText}`, type: 'success' });
      void refresh();
      onClose();
    } catch (cause) {
      setError({ form: getErrorMessage(cause, 'The balance could not be adjusted.') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Adjust balance"
      description="For credit notes and corrections. The cash book is not affected."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="adjust-form" loading={saving}>
            Adjust balance
          </Button>
        </>
      }
    >
      <form id="adjust-form" noValidate onSubmit={submit} className="space-y-4">
        <Segmented
          label={kind === 'customer' ? `${party.name} should owe` : `You should owe ${party.name}`}
          value={values.less ? 'LESS' : 'MORE'}
          onChange={(value) => set({ less: value === 'LESS' })}
          options={[
            { value: 'LESS', label: 'Less' },
            { value: 'MORE', label: 'More' },
          ]}
        />
        <div className="grid grid-cols-2 gap-4">
          <NumberField money label="Amount" required data-autofocus value={values.amount} onChange={(next) => set({ amount: next })} error={error.amount} />
          <Input label="Date" type="date" required value={values.date} onChange={(event) => set({ date: event.target.value })} error={error.date} />
        </div>
        <Textarea
          label="Reason"
          required
          rows={2}
          maxLength={1000}
          placeholder="For example, two switches returned"
          value={values.notes}
          onChange={(event) => set({ notes: event.target.value })}
          error={error.notes}
        />
        <p className="flex flex-wrap items-baseline justify-between gap-x-4 rounded bg-sunken px-3 py-2.5 text-sm">
          <span className="text-ink-2">Balance after this</span>
          <span className="font-semibold tabular-nums">{afterText}</span>
        </p>
        {error.form && <Alert variant="danger">{error.form}</Alert>}
      </form>
    </Modal>
  );
}
