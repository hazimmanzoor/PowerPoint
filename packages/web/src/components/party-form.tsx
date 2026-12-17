'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { fromGstin, GSTIN, StateSelect } from './state-select';
import { Alert, Button, Input, Modal, NumberField, Segmented, Switch, Textarea } from './ui';
import { getErrorMessage, getFieldErrors } from '@/lib/errors';
import { useRefreshData } from '@/lib/hooks';
import { useCan } from '@/lib/permissions';
import { customerService, supplierService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { asNumber, changedFields, getId, titleCase } from '@/lib/utils';
import type { Customer, EntityStatus, PartyKind, Supplier } from '@/lib/types';

interface PartyValues {
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  gstin: string;
  pan: string;
  address: string;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
  openingBalance: number;
  creditLimit: number;
  notes: string;
  status: EntityStatus;
}
type PartyErrors = Partial<Record<keyof PartyValues | 'form', string>>;

const valuesOf = (party?: Customer | Supplier | null): PartyValues => ({
  name: party?.name || '',
  contactPerson: (party as Supplier | undefined)?.contactPerson || '',
  phone: party?.phone || '',
  email: party?.email || '',
  gstin: party?.gstin || '',
  pan: party?.pan || '',
  address: party?.address || '',
  city: party?.city || '',
  state: party?.state || '',
  stateCode: party?.stateCode || '',
  pincode: party?.pincode || '',
  openingBalance: asNumber(party?.openingBalance),
  creditLimit: asNumber((party as Customer | undefined)?.creditLimit),
  notes: party?.notes || '',
  status: party?.status || 'ACTIVE',
});

/** Adds or edits a customer or supplier. */
export function PartyForm({ kind, open, onClose, party }: { kind: PartyKind; open: boolean; onClose: () => void; party?: Customer | Supplier | null }) {
  const isCustomer = kind === 'customer';
  const can = useCan();
  const notify = useStore((state) => state.notify);
  const refresh = useRefreshData();
  const [start, setStart] = useState(() => valuesOf(party));
  const [values, setValues] = useState(start);
  const [advance, setAdvance] = useState(false);
  const [errors, setErrors] = useState<PartyErrors>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    const opened = valuesOf(party);
    setStart(opened);
    setValues(opened);
    setAdvance(opened.openingBalance < 0);
    setErrors({});
    setSaving(false);
    // Only opening the dialog fills it in. A refresh behind it must not undo what is being typed.
  }, [open, getId(party)]);

  const set = (patch: Partial<PartyValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setErrors({});
  };
  const text = (key: 'name' | 'contactPerson' | 'phone' | 'email' | 'pan' | 'address' | 'city' | 'pincode' | 'notes') => ({
    value: values[key],
    onChange: (event: { target: { value: string } }) => set({ [key]: key === 'pan' ? event.target.value.toUpperCase() : event.target.value }),
    error: errors[key],
  });
  /** A GSTIN holds the PAN and the state, so those fill themselves in. */
  const setGstin = (typed: string) => {
    const gstin = typed.toUpperCase().replace(/\s/g, '');
    set({ gstin, ...fromGstin(gstin) });
  };
  // Staff can look after contact details. What somebody may owe is for the owner or a manager.
  const account = can.manage || !isCustomer;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const next = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])) as unknown as PartyValues;
    const digits = next.phone.replace(/\D/g, '').length;
    const problems: PartyErrors = {
      ...(next.name ? {} : { name: 'Enter a name.' }),
      ...(next.phone && (digits < 7 || digits > 15) ? { phone: 'Check this number.' } : {}),
      ...(next.email && !/^\S+@\S+\.\S+$/.test(next.email) ? { email: 'Check this email address.' } : {}),
      ...(next.gstin && !GSTIN.test(next.gstin) ? { gstin: 'A GSTIN has 15 characters, like 27AAPFU0939F1ZV.' } : {}),
      ...(next.pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(next.pan) ? { pan: 'A PAN looks like AAPFU0939F.' } : {}),
      ...(next.pincode && !/^\d{6}$/.test(next.pincode) ? { pincode: 'A PIN code has 6 digits.' } : {}),
      ...(next.creditLimit < 0 ? { creditLimit: 'This cannot be negative.' } : {}),
    };
    if (Object.keys(problems).length) return setErrors(problems);

    const { contactPerson, creditLimit, openingBalance, ...shared } = next;
    const payload = changedFields(party ? start : valuesOf(), {
      ...shared,
      ...(isCustomer ? {} : { contactPerson }),
      ...(isCustomer && account ? { creditLimit } : {}),
      ...(account ? { openingBalance: (advance ? -1 : 1) * Math.abs(openingBalance) } : {}),
    } as PartyValues);
    if (party && !Object.keys(payload).length) return onClose();
    setSaving(true);
    try {
      const service = isCustomer ? customerService : supplierService;
      const saved = await (party ? service.update(getId(party), payload) : service.create(payload));
      notify({ title: party ? `${titleCase(kind)} updated` : `${titleCase(kind)} added`, message: saved.name, type: 'success' });
      void refresh();
      onClose();
    } catch (error) {
      setErrors({ ...(getFieldErrors(error) as PartyErrors), form: getErrorMessage(error, `This ${kind} could not be saved.`) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={party ? `Edit ${kind}` : `Add ${kind}`}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="party-form" loading={saving}>
            {party ? 'Save changes' : `Add ${kind}`}
          </Button>
        </>
      }
    >
      <form id="party-form" noValidate onSubmit={submit} className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Name" required data-autofocus maxLength={200} placeholder="Person or business" containerClassName={isCustomer ? 'sm:col-span-2' : undefined} {...text('name')} />
          {!isCustomer && <Input label="Contact person" maxLength={150} {...text('contactPerson')} />}
          <Input label="Phone" type="tel" maxLength={20} placeholder="98765 43210" hint="Used for calls and WhatsApp." {...text('phone')} />
          <Input label="Email" type="email" maxLength={200} {...text('email')} />
        </div>

        <fieldset className="border-t border-line pt-5">
          <legend className="sr-only">Tax and address</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="GSTIN"
              maxLength={15}
              placeholder="27AAPFU0939F1ZV"
              autoCapitalize="characters"
              value={values.gstin}
              onChange={(event) => setGstin(event.target.value)}
              error={errors.gstin}
              hint="Fills in the state and PAN. Leave empty if not registered."
            />
            <Input label="PAN" maxLength={10} autoCapitalize="characters" {...text('pan')} />
            <Input label="Address" maxLength={2000} placeholder="Shop, street and area" containerClassName="sm:col-span-2" {...text('address')} />
            <StateSelect value={values} onChange={set} error={errors.state || errors.stateCode} />
            <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-4">
              <Input label="City" maxLength={100} {...text('city')} />
              <Input label="PIN code" inputMode="numeric" maxLength={6} {...text('pincode')} />
            </div>
          </div>
        </fieldset>

        <fieldset className="border-t border-line pt-5">
          <legend className="sr-only">Account</legend>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            {account && (
              <>
                <NumberField
                  money
                  label="Opening balance"
                  value={Math.abs(values.openingBalance)}
                  onChange={(openingBalance) => set({ openingBalance })}
                  error={errors.openingBalance}
                  hint="What was owed before you started using this app."
                />
                <Segmented
                  label="That amount is"
                  value={advance ? 'ADVANCE' : 'OWED'}
                  onChange={(value) => setAdvance(value === 'ADVANCE')}
                  options={[
                    { value: 'OWED', label: isCustomer ? 'Owed to you' : 'Owed by you' },
                    { value: 'ADVANCE', label: 'Paid in advance' },
                  ]}
                />
                {isCustomer && (
                  <NumberField money label="Credit limit" value={values.creditLimit} onChange={(creditLimit) => set({ creditLimit })} error={errors.creditLimit} hint="Credit sales stop here. Leave empty for no limit." />
                )}
              </>
            )}
            <Textarea label="Notes" rows={2} maxLength={2000} placeholder="Payment terms, delivery instructions" containerClassName="sm:col-span-2" {...text('notes')} />
            {party && can.manage && (
              <Switch
                checked={values.status === 'ACTIVE'}
                onChange={(active) => set({ status: active ? 'ACTIVE' : 'INACTIVE' })}
                label="Active"
                description={`Can be chosen on new ${isCustomer ? 'sales' : 'purchases'}`}
              />
            )}
          </div>
        </fieldset>
        {errors.form && <Alert variant="danger">{errors.form}</Alert>}
      </form>
    </Modal>
  );
}
