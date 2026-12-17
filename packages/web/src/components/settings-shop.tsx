'use client';

import { BrandMark } from './brand-emblem';
import { ImageField } from './image-field';
import { SettingsForm, SettingsSection, useShopForm } from './settings-form';
import { fromGstin, GSTIN, StateSelect } from './state-select';
import { Input } from './ui';
import { STATES } from '@/lib/constants';
import type { Shop } from '@/lib/types';

const read = (shop: Shop | null) => ({
  name: shop?.name || '',
  legalName: shop?.legalName || '',
  phone: shop?.phone || '',
  email: shop?.email || '',
  website: shop?.website || '',
  logoUrl: shop?.logoUrl || '',
  gstin: shop?.gstin || '',
  pan: shop?.pan || '',
  address: shop?.address || '',
  city: shop?.city || '',
  state: shop?.state || '',
  stateCode: shop?.stateCode || '',
  pincode: shop?.pincode || '',
});
type ShopValues = ReturnType<typeof read>;

const tidy = (values: ShopValues) => ({ ...values, website: values.website && !/^https?:\/\//i.test(values.website) ? `https://${values.website}` : values.website });
const isWebsite = (value: string) => {
  try {
    return new URL(value).hostname.includes('.');
  } catch {
    return false;
  }
};

function check({ name, phone, email, website, gstin, pan, stateCode, pincode }: ShopValues) {
  const digits = phone.replace(/\D/g, '').length;
  const registeredIn = GSTIN.test(gstin) ? STATES.find((state) => state.code === gstin.slice(0, 2)) : undefined;
  return {
    name: name.length < 2 ? 'Enter the name of your shop.' : '',
    phone: phone && (digits < 7 || digits > 15) ? 'Check this number.' : '',
    email: email && !/^\S+@\S+\.\S+$/.test(email) ? 'Check this email address.' : '',
    website: website && !isWebsite(website) ? 'Check this address. It should look like yourshop.in.' : '',
    gstin: gstin && !GSTIN.test(gstin) ? 'A GSTIN has 15 characters, like 27AAPFU0939F1ZV.' : '',
    pan: pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan) ? 'A PAN looks like AAPFU0939F.' : '',
    state: registeredIn && stateCode !== registeredIn.code ? `Your GSTIN is registered in ${registeredIn.name}.` : '',
    pincode: pincode && !/^\d{6}$/.test(pincode) ? 'A PIN code has 6 digits.' : '',
  };
}
const capitals = (typed: string) => typed.toUpperCase().replace(/\s/g, '');

export function ShopSettings() {
  const form = useShopForm<ShopValues>({ read, tidy, check, saved: 'Shop details saved' });
  const { values, errors, set, text } = form;
  return (
    <SettingsForm form={form}>
      <SettingsSection title="Business" description="Printed at the top of invoices, receipts and statements.">
        <ImageField
          label="Logo"
          hint="PNG or JPEG. Without one, the lightning mark is used."
          value={values.logoUrl}
          error={errors.logoUrl}
          disabled={!form.canEdit}
          fallback={<BrandMark size={44} />}
          onChange={(logoUrl) => set({ logoUrl })}
        />
        <Input label="Shop name" required maxLength={150} autoComplete="off" {...text('name')} />
        <Input label="Legal name" maxLength={150} autoComplete="off" hint="Only if it differs from the shop name." {...text('legalName')} />
        <Input label="Phone" type="tel" maxLength={20} autoComplete="off" {...text('phone')} />
        <Input label="Email" type="email" maxLength={200} autoComplete="off" {...text('email')} />
        <Input label="Website" inputMode="url" maxLength={500} placeholder="yourshop.in" autoComplete="off" {...text('website')} />
      </SettingsSection>
      <SettingsSection title="GST registration" description="Leave these empty if your shop is not registered.">
        <Input
          label="GSTIN"
          maxLength={15}
          placeholder="27AAPFU0939F1ZV"
          autoCapitalize="characters"
          autoComplete="off"
          value={values.gstin}
          error={errors.gstin}
          hint="Fills in the PAN and the state."
          onChange={(event) => {
            const gstin = capitals(event.target.value);
            set({ gstin, ...fromGstin(gstin) });
          }}
        />
        <Input label="PAN" maxLength={10} autoCapitalize="characters" autoComplete="off" {...text('pan', capitals)} />
      </SettingsSection>
      <SettingsSection title="Address" description="Your state decides the tax on a bill: CGST and SGST for buyers in the same state, IGST for everyone else.">
        <Input label="Address" maxLength={2000} placeholder="Shop, street and area" autoComplete="off" containerClassName="sm:col-span-2" {...text('address')} />
        <StateSelect value={values} onChange={set} error={errors.state || errors.stateCode} />
        <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-4">
          <Input label="City" maxLength={100} autoComplete="off" {...text('city')} />
          <Input label="PIN code" inputMode="numeric" maxLength={6} autoComplete="off" {...text('pincode')} />
        </div>
      </SettingsSection>
    </SettingsForm>
  );
}
