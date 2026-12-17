'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Button, Input, Modal, NumberField, Select, Switch, Textarea } from './ui';
import { gstRateOptions, UNITS } from '@/lib/constants';
import { getErrorMessage } from '@/lib/errors';
import { useCan } from '@/lib/permissions';
import { itemService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { asNumber, round, type BillLine } from '@/lib/utils';

const blank = { name: '', description: '', hsnCode: '', unit: 'PCS', quantity: 1, rate: 0, discount: 0, gstRate: 0, cost: 0 };

/** Labour is billed again and again, and needs only one entry in the catalogue. */
async function isSaved(name: string) {
  const { items } = await itemService.list({ search: name, limit: 50 });
  return items.some((item) => item.name.trim().toLowerCase() === name.toLowerCase());
}

/** A line for something that isn't in the catalogue, such as labour or a one-off product. */
export function CustomItemModal({
  open,
  name,
  onClose,
  onAdd,
  gstEnabled,
  target = 'sale',
}: {
  open: boolean;
  /** Typed in the item search before this was opened. */
  name: string;
  onClose: () => void;
  onAdd: (line: BillLine) => void;
  gstEnabled: boolean;
  target?: 'sale' | 'order';
}) {
  const can = useCan();
  const defaultGstRate = useStore((state) => state.shop?.defaultGstRate ?? 0);
  const [values, setValues] = useState(blank);
  const [keep, setKeep] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    setValues({ ...blank, name, gstRate: defaultGstRate });
    setKeep(true);
    setError('');
  }, [open, name, defaultGstRate]);
  const set = (patch: Partial<typeof blank>) => setValues((current) => ({ ...current, ...patch }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const itemName = values.name.trim();
    const problem = !itemName
      ? 'Enter a name for this item.'
      : values.hsnCode && values.hsnCode.length < 4
        ? 'An HSN or SAC code has 4 to 8 digits.'
        : !(values.quantity > 0)
          ? 'Enter a quantity.'
          : values.rate < 0 || values.cost < 0
            ? 'Prices cannot be negative.'
            : values.discount < 0 || values.discount > round(values.quantity * values.rate)
              ? 'The discount is more than this line.'
              : '';
    if (problem) return setError(problem);

    const description = values.description.trim();
    setSaving(true);
    setError('');
    try {
      if (can.manage && keep && !(await isSaved(itemName))) {
        await itemService.create({
          name: itemName,
          description,
          hsnCode: values.hsnCode,
          unit: values.unit,
          purchasePrice: values.cost,
          sellingPrice: values.rate,
          gstRate: values.gstRate,
          stock: 0,
          lowStockThreshold: 0,
        });
      }
      onAdd({
        itemId: `custom-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        custom: true,
        name: itemName,
        description,
        hsnCode: values.hsnCode,
        unit: values.unit,
        quantity: values.quantity,
        rate: values.rate,
        discount: values.discount,
        gstRate: values.gstRate,
        purchasePrice: values.cost,
      });
      onClose();
    } catch (cause) {
      setError(getErrorMessage(cause, 'This item could not be saved.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Custom item"
      description="For labour, services or anything that isn’t in your items."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="custom-item-form" loading={saving}>
            Add to {target}
          </Button>
        </>
      }
    >
      <form id="custom-item-form" noValidate onSubmit={submit} className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Input
          label="Item / service name"
          required
          data-autofocus
          maxLength={200}
          placeholder="On-site wiring, 2 hours"
          value={values.name}
          onChange={(event) => set({ name: event.target.value })}
          containerClassName="col-span-full"
        />
        <NumberField label="Quantity" required value={values.quantity} onChange={(quantity) => set({ quantity })} />
        <Select label="Unit" value={values.unit} onChange={(event) => set({ unit: event.target.value })} options={UNITS} />
        <NumberField label="Rate (₹)" required value={values.rate} onChange={(rate) => set({ rate })} />
        <NumberField label="Discount (₹)" value={values.discount} onChange={(discount) => set({ discount })} />
        <Input
          label="HSN / SAC (optional)"
          inputMode="numeric"
          maxLength={8}
          value={values.hsnCode}
          onChange={(event) => set({ hsnCode: event.target.value.replace(/\D/g, '') })}
          containerClassName="sm:col-span-2"
        />
        <Select
          label="GST rate"
          value={gstEnabled ? values.gstRate : ''}
          disabled={!gstEnabled}
          onChange={(event) => set({ gstRate: asNumber(event.target.value) })}
          options={gstEnabled ? gstRateOptions(values.gstRate) : [{ value: '', label: 'None' }]}
          containerClassName={can.manage ? undefined : 'sm:col-span-2'}
        />
        {can.manage && <NumberField label="Your cost (₹)" value={values.cost} onChange={(cost) => set({ cost })} />}
        <Textarea
          label="Description (optional)"
          rows={2}
          maxLength={2000}
          value={values.description}
          onChange={(event) => set({ description: event.target.value })}
          containerClassName="col-span-full"
        />
        {can.manage && (
          <div className="col-span-full">
            <Switch checked={keep} onChange={setKeep} label="Save to your items" description="So you can pick it from the list next time. It starts with no stock." />
          </div>
        )}
        {error && (
          <div className="col-span-full">
            <Alert variant="danger">{error}</Alert>
          </div>
        )}
      </form>
    </Modal>
  );
}
