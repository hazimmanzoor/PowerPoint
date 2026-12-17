'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, Camera, Lock } from 'lucide-react';
import { BarcodeCamera } from './barcode-camera';
import { PageHeader, QueryError, StatusBadge } from './shared';
import { Alert, Button, ButtonLink, Card, CardContent, CardHeader, CardTitle, Detail, EmptyState, Input, NumberField, Select, Skeleton, Switch, Textarea } from './ui';
import { beep, prepareBeep } from '@/lib/beep';
import { gstRateOptions, UNITS } from '@/lib/constants';
import { getErrorMessage, getFieldErrors } from '@/lib/errors';
import { listAddress, useDebouncedValue, useRefreshData } from '@/lib/hooks';
import { useCan } from '@/lib/permissions';
import { itemService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { asNumber, changedFields, cn, formatCurrency, getId, round } from '@/lib/utils';
import type { EntityStatus, Item, Shop } from '@/lib/types';

interface ItemValues {
  name: string;
  category: string;
  brand: string;
  unit: string;
  sku: string;
  barcode: string;
  location: string;
  description: string;
  purchasePrice: number;
  sellingPrice: number;
  mrp: number;
  wholesalePrice: number;
  hsnCode: string;
  gstRate: number;
  stock: number;
  lowStockThreshold: number;
  status: EntityStatus;
}
type ItemErrors = Partial<Record<keyof ItemValues | 'form', string>>;

const valuesOf = (item: Item): ItemValues => ({
  name: item.name,
  category: item.category || '',
  brand: item.brand || '',
  unit: item.unit || 'PCS',
  sku: item.sku || '',
  barcode: item.barcode || '',
  location: item.location || '',
  description: item.description || '',
  purchasePrice: asNumber(item.purchasePrice),
  sellingPrice: asNumber(item.sellingPrice),
  mrp: asNumber(item.mrp),
  wholesalePrice: asNumber(item.wholesalePrice),
  hsnCode: item.hsnCode || '',
  gstRate: asNumber(item.gstRate),
  stock: asNumber(item.stock),
  lowStockThreshold: asNumber(item.lowStockThreshold ?? item.minStock),
  status: item.status,
});
const blankItem = (shop: Shop | null, barcode: string): ItemValues => ({
  ...valuesOf({ id: '', name: '', unit: 'PCS', purchasePrice: 0, sellingPrice: 0, gstRate: 0, stock: 0, status: 'ACTIVE' }),
  barcode,
  gstRate: shop?.defaultGstRate ?? 0,
  lowStockThreshold: shop?.lowStockThreshold ?? 5,
});

const BACK = { href: '/items', label: 'Items' };

export function ItemForm({ id }: { id?: string }) {
  const can = useCan();
  const title = id ? 'Edit item' : 'Add item';
  // Always read fresh, so the form never starts from stock that has since been sold.
  const item = useQuery({ queryKey: ['item-edit', id], queryFn: () => itemService.get(id!), enabled: !!id && can.manage, gcTime: 0, staleTime: Infinity });

  if (!can.manage || item.error) {
    return (
      <>
        <PageHeader back={BACK} title={title} />
        <Card>
          {can.manage ? (
            <QueryError error={item.error} onRetry={() => item.refetch()} title="This item could not be opened" />
          ) : (
            <EmptyState icon={<Lock />} title="Only the owner or a manager can change items" description="You can still look up prices and stock in the list." action={<ButtonLink href="/items">See all items</ButtonLink>} />
          )}
        </Card>
      </>
    );
  }
  if (id && !item.data) {
    return (
      <div role="status" aria-label="Loading" className="space-y-6">
        <Skeleton className="h-14 w-64" />
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }
  return <ItemEditor key={id || 'new'} item={item.data} title={title} />;
}

function ItemEditor({ item, title }: { item?: Item; title: string }) {
  const router = useRouter();
  const can = useCan();
  const refresh = useRefreshData();
  const notify = useStore((state) => state.notify);
  const shop = useStore((state) => state.shop);
  const scanned = useSearchParams().get('barcode') || '';
  const [start] = useState(() => (item ? valuesOf(item) : blankItem(shop, scanned)));
  const [values, setValues] = useState(start);
  const [errors, setErrors] = useState<ItemErrors>({});
  const [saving, setSaving] = useState(false);
  const [camera, setCamera] = useState(false);
  const set = (patch: Partial<ItemValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setErrors({});
  };
  const text = (key: 'name' | 'category' | 'brand' | 'sku' | 'barcode' | 'location' | 'description' | 'hsnCode') => ({
    value: values[key],
    onChange: (event: { target: { value: string } }) => set({ [key]: event.target.value }),
    error: errors[key],
  });
  const figure = (key: 'purchasePrice' | 'sellingPrice' | 'mrp' | 'wholesalePrice' | 'stock' | 'lowStockThreshold') => ({
    value: values[key],
    onChange: (value: number) => set({ [key]: value }),
    error: errors[key],
  });

  const categories = useQuery({ queryKey: ['items', 'categories'], queryFn: itemService.categories, staleTime: 60_000 });

  const barcode = useDebouncedValue(values.barcode.trim());
  const sameCode = useQuery({ queryKey: ['items', 'barcode', barcode], queryFn: () => itemService.findByBarcode(barcode), enabled: !!barcode && barcode !== start.barcode });
  const owner = barcode === values.barcode.trim() && barcode !== start.barcode && sameCode.data && getId(sameCode.data) !== getId(item) ? sameCode.data : null;

  const hsn = values.hsnCode.trim();
  const usual = useQuery({ queryKey: ['hsn', hsn], queryFn: () => itemService.suggestHsn(hsn), enabled: /^\d{4,8}$/.test(hsn), staleTime: Infinity, retry: false });
  const suggested = usual.data?.source === 'HSN_PREFIX' && usual.data.gstRate !== values.gstRate ? usual.data : null;

  const profit = round(values.sellingPrice - values.purchasePrice);
  const withGst = round(values.sellingPrice * (1 + values.gstRate / 100));

  const fail = (next: ItemErrors) => {
    setErrors(next);
    requestAnimationFrame(() => document.querySelector('#item-form [aria-invalid="true"], #item-form [role="alert"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const problems: ItemErrors = {
      ...(values.name.trim() ? {} : { name: 'Enter a name.' }),
      ...(owner ? { barcode: 'Each item needs its own barcode.' } : {}),
      ...(values.mrp && values.sellingPrice > values.mrp ? { sellingPrice: 'This is more than the MRP.' } : {}),
      ...(hsn && !/^\d{4,8}$/.test(hsn) ? { hsnCode: 'An HSN code has 4 to 8 digits.' } : {}),
      ...Object.fromEntries(
        (['purchasePrice', 'sellingPrice', 'mrp', 'wholesalePrice', 'stock', 'lowStockThreshold'] as const).filter((key) => values[key] < 0).map((key) => [key, 'This cannot be negative.']),
      ),
    };
    if (Object.keys(problems).length) return fail(problems);

    const trimmed = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])) as unknown as ItemValues;
    const changes = item ? changedFields(start, trimmed) : trimmed;
    const payload = { ...changes, ...(changes.mrp === 0 ? { mrp: null } : {}) } as Partial<Item>;
    if (!Object.keys(payload).length) return router.push(listAddress('/items'));
    setSaving(true);
    try {
      const saved = await (item ? itemService.update(getId(item), payload) : itemService.create(payload));
      notify({ title: item ? 'Item updated' : 'Item added', message: saved.name, type: 'success' });
      void refresh();
      router.push(listAddress('/items'));
    } catch (error) {
      setSaving(false);
      const fields = getFieldErrors(error) as ItemErrors;
      const message = getErrorMessage(error, 'This item could not be saved.');
      fail({ ...fields, ...(/barcode/i.test(message) ? { barcode: message } : /SKU/.test(message) ? { sku: message } : { form: message }) });
    }
  };

  return (
    <>
      <PageHeader
        back={BACK}
        title={title}
        badge={item && item.status === 'INACTIVE' && <StatusBadge status="INACTIVE" />}
        description={item?.name}
        actions={
          item &&
          can.finance && (
            <ButtonLink href={`/stock-movements?search=${encodeURIComponent(item.name)}`} variant="secondary" leftIcon={<ArrowLeftRight className="h-4 w-4" />}>
              Stock movements
            </ButtonLink>
          )
        }
      />
      <form id="item-form" noValidate onSubmit={submit} className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input label="Name" required maxLength={200} placeholder="For example, 16A modular switch" containerClassName="sm:col-span-2" autoFocus={!item} {...text('name')} />
              <Select label="Unit" required value={values.unit} onChange={(event) => set({ unit: event.target.value })} options={UNITS} />
              <Input label="Category" maxLength={100} placeholder="Switches" list="item-categories" autoComplete="off" {...text('category')} />
              <datalist id="item-categories">{categories.data?.map((category) => <option key={category} value={category} />)}</datalist>
              <Input label="Brand" maxLength={100} placeholder="Anchor" {...text('brand')} />
              <Input label="Where it is kept" maxLength={150} placeholder="Rack A, shelf 2" {...text('location')} />
              <Input label="SKU" maxLength={80} placeholder="Your own item code" {...text('sku')} />
              <div className={cn('min-w-0', camera && 'sm:col-span-2')}>
                <Input
                  label="Barcode"
                  maxLength={100}
                  placeholder="Scan or type"
                  autoComplete="off"
                  {...text('barcode')}
                  // A barcode scanner presses Enter after the code, which would save a half-filled form.
                  onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
                  rightElement={
                    <button
                      type="button"
                      aria-label={camera ? 'Close the camera' : 'Scan with the camera'}
                      aria-pressed={camera}
                      onClick={() => {
                        prepareBeep();
                        setCamera((open) => !open);
                      }}
                      className="rounded p-1.5 text-ink-3 transition-colors hover:text-ink"
                    >
                      <Camera className="h-4 w-4" />
                    </button>
                  }
                />
                {owner && (
                  <p role="status" className="mt-1.5 text-13 text-ink-2">
                    {owner.name} has this barcode.{' '}
                    <Link href={`/items/${getId(owner)}/edit`} className="text-link">
                      Open that item
                    </Link>
                  </p>
                )}
                {camera && (
                  <div className="mt-3">
                    <BarcodeCamera
                      onClose={() => setCamera(false)}
                      onCode={(code) => {
                        beep();
                        set({ barcode: code });
                        setCamera(false);
                      }}
                    />
                  </div>
                )}
              </div>
              <Textarea label="Description" rows={2} maxLength={2000} placeholder="Size, colour, warranty" containerClassName="sm:col-span-2 lg:col-span-3" {...text('description')} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Price and tax</CardTitle>
              <p className="text-13 text-ink-3">Prices without GST</p>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <NumberField money label="Purchase price" {...figure('purchasePrice')} />
              <NumberField money label="Selling price" {...figure('sellingPrice')} />
              <NumberField money label="MRP (optional)" {...figure('mrp')} hint={values.mrp > 0 && withGst > values.mrp && values.sellingPrice <= values.mrp && `With GST it sells for ${formatCurrency(withGst)}, above the MRP.`} />
              <NumberField money label="Wholesale price (optional)" {...figure('wholesalePrice')} />
              <Input label="HSN code" inputMode="numeric" maxLength={8} placeholder="8536" {...text('hsnCode')} />
              <Select
                label="GST rate"
                value={values.gstRate}
                onChange={(event) => set({ gstRate: Number(event.target.value) })}
                options={gstRateOptions(values.gstRate)}
                hint={
                  suggested && (
                    <>
                      {suggested.description}: usually {suggested.gstRate}%.{' '}
                      <button type="button" onClick={() => set({ gstRate: suggested.gstRate })} className="text-link">
                        Use {suggested.gstRate}%
                      </button>
                    </>
                  )
                }
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Stock</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <NumberField
                label={item ? 'In stock' : 'Opening stock'}
                {...figure('stock')}
                hint={item && 'Sales and purchases change this by themselves. Edit it only after counting.'}
              />
              <NumberField label="Warn me at" {...figure('lowStockThreshold')} hint="Listed as low stock at this quantity or below. 0 for no warning." />
              <div className="self-center sm:col-span-2 lg:col-span-1">
                <Switch
                  checked={values.status === 'ACTIVE'}
                  onChange={(active) => set({ status: active ? 'ACTIVE' : 'INACTIVE' })}
                  label="Active"
                  description="Can be added to bills and orders"
                />
              </div>
            </CardContent>
          </Card>
          {errors.form && <Alert variant="danger">{errors.form}</Alert>}
        </div>

        <Card className="xl:sticky xl:top-[5.25rem]">
          <dl className="grid grid-cols-3 gap-4 p-4 sm:p-5 xl:grid-cols-1">
            <Detail label="Customer pays, with GST">
              <span className="text-xl font-semibold tabular-nums tracking-[-0.01em]">{formatCurrency(withGst)}</span>
            </Detail>
            <Detail label="Profit on each">
              <span className={cn('font-medium tabular-nums', profit < 0 && 'text-danger')}>{formatCurrency(profit)}</span>
            </Detail>
            <Detail label="Margin">
              <span className={cn('font-medium tabular-nums', profit < 0 && 'text-danger')}>{values.sellingPrice ? `${round((profit / values.sellingPrice) * 100, 1)}%` : '—'}</span>
            </Detail>
          </dl>
          <div className="grid grid-cols-2 gap-2 border-t border-line p-4 sm:p-5 xl:grid-cols-1">
            <Button type="submit" size="lg" loading={saving} className="order-2 xl:order-1">
              {item ? 'Save changes' : 'Add item'}
            </Button>
            <ButtonLink href={listAddress('/items')} variant="ghost" size="lg" className="order-1 xl:order-2">
              Cancel
            </ButtonLink>
          </div>
        </Card>
      </form>
    </>
  );
}
