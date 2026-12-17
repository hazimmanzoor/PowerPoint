'use client';

import { ImageField } from './image-field';
import { SettingsForm, SettingsSection, useShopForm } from './settings-form';
import { Input, NumberField, Select, Switch, Textarea } from './ui';
import { gstRateOptions } from '@/lib/constants';
import { asNumber } from '@/lib/utils';
import type { Shop } from '@/lib/types';

const read = (shop: Shop | null) => ({
  defaultGstRate: asNumber(shop?.defaultGstRate),
  lowStockThreshold: asNumber(shop?.lowStockThreshold ?? 5),
  roundOff: shop?.roundOff !== false,
  termsAndConditions: shop?.termsAndConditions || '',
  invoiceFooter: shop?.invoiceFooter || '',
  bankName: shop?.bankName || '',
  bankBranch: shop?.bankBranch || '',
  bankAccountName: shop?.bankAccountName || '',
  bankAccountNumber: shop?.bankAccountNumber || '',
  bankIfsc: shop?.bankIfsc || '',
  upiId: shop?.upiId || '',
  upiQrUrl: shop?.upiQrUrl || '',
});
type InvoiceValues = ReturnType<typeof read>;

const check = ({ lowStockThreshold, bankIfsc, upiId }: InvoiceValues) => ({
  lowStockThreshold: lowStockThreshold < 0 ? 'This cannot be negative.' : '',
  bankIfsc: bankIfsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bankIfsc) ? 'An IFSC has 11 characters, like SBIN0001234.' : '',
  upiId: upiId && !/^[\w.-]+@[\w.-]+$/.test(upiId) ? 'A UPI ID looks like yourshop@okaxis.' : '',
});
const capitals = (typed: string) => typed.toUpperCase().replace(/\s/g, '');

export function InvoiceSettings() {
  const form = useShopForm<InvoiceValues>({ read, check, saved: 'Tax and invoice settings saved' });
  const { values, errors, set, text } = form;
  return (
    <SettingsForm form={form}>
      <SettingsSection title="Defaults" description="What new items and bills start with. Each can still be changed on its own.">
        <Select
          label="GST rate"
          value={values.defaultGstRate}
          error={errors.defaultGstRate}
          onChange={(event) => set({ defaultGstRate: Number(event.target.value) })}
          options={gstRateOptions(values.defaultGstRate)}
          hint="For new items and custom lines."
        />
        <NumberField
          label="Low stock level"
          value={values.lowStockThreshold}
          error={errors.lowStockThreshold}
          onChange={(lowStockThreshold) => set({ lowStockThreshold })}
          hint="You are warned when this many are left. 0 for no warning."
        />
        <div className="sm:col-span-2">
          <Switch
            checked={values.roundOff}
            disabled={!form.canEdit}
            onChange={(roundOff) => set({ roundOff })}
            label="Round bills to the rupee"
            description="The difference is printed on the bill as “Round off”."
          />
        </div>
      </SettingsSection>
      <SettingsSection title="Invoice text" description="Invoices are numbered for you, like INV-2026-12-00001.">
        <Textarea
          label="Terms and conditions"
          rows={4}
          maxLength={2000}
          placeholder="Goods once sold are exchanged within 7 days with the bill."
          containerClassName="sm:col-span-2"
          {...text('termsAndConditions')}
        />
        <Input label="Closing line" maxLength={500} placeholder="Thank you for your business." containerClassName="sm:col-span-2" {...text('invoiceFooter')} />
      </SettingsSection>
      <SettingsSection title="Getting paid" description="Printed on sales invoices, so customers know where to send money.">
        <Input label="Bank" maxLength={200} autoComplete="off" {...text('bankName')} />
        <Input label="Branch" maxLength={200} autoComplete="off" {...text('bankBranch')} />
        <Input label="Account holder" maxLength={200} autoComplete="off" {...text('bankAccountName')} />
        <Input label="Account number" inputMode="numeric" maxLength={40} autoComplete="off" className="tabular-nums" {...text('bankAccountNumber')} />
        <Input label="IFSC" maxLength={11} autoCapitalize="characters" autoComplete="off" placeholder="SBIN0001234" {...text('bankIfsc', capitals)} />
        <Input label="UPI ID" maxLength={100} autoCapitalize="none" autoComplete="off" placeholder="yourshop@okaxis" {...text('upiId')} />
        <ImageField
          label="Payment QR code"
          hint="The QR code from your UPI app. Customers scan it on the invoice."
          value={values.upiQrUrl}
          error={errors.upiQrUrl}
          disabled={!form.canEdit}
          onChange={(upiQrUrl) => set({ upiQrUrl })}
        />
      </SettingsSection>
    </SettingsForm>
  );
}
