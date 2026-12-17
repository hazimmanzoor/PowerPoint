'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Camera, CheckCircle2 } from 'lucide-react';
import { BarcodeCamera } from './barcode-camera';
import { Alert, Button, Input, Modal, NumberField } from './ui';
import { beep, prepareBeep } from '@/lib/beep';
import { getErrorMessage } from '@/lib/errors';
import { useRefreshData } from '@/lib/hooks';
import { itemService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { asNumber, changedFields, formatCurrency, formatNumber, getId, round } from '@/lib/utils';
import type { Item } from '@/lib/types';

const pricesOf = (item: Item) => ({ purchasePrice: asNumber(item.purchasePrice), sellingPrice: asNumber(item.sellingPrice), stock: asNumber(item.stock) });

/**
 * Prices and stock without opening the whole item. Opened without an item it asks for a barcode, and asks for the
 * next one after saving, so a shelf can be worked through with a scanner.
 */
export function QuickEdit({ open, item, onClose }: { open: boolean; item: Item | null; onClose: () => void }) {
  const notify = useStore((state) => state.notify);
  const refresh = useRefreshData();
  const codeRef = useRef<HTMLInputElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<Item | null>(null);
  const [values, setValues] = useState({ purchasePrice: 0, sellingPrice: 0, stock: 0 });
  const [code, setCode] = useState('');
  const [missing, setMissing] = useState('');
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [lastSaved, setLastSaved] = useState('');
  const current = item || found;

  const edit = (next: Item) => {
    setFound(next);
    setValues(pricesOf(next));
    setError('');
  };
  useEffect(() => {
    if (!open) return;
    setFound(null);
    setCode('');
    setMissing('');
    setCamera(false);
    setBusy(false);
    setError('');
    setLastSaved('');
    if (item) setValues(pricesOf(item));
  }, [open, item]);
  const currentId = getId(current);
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => (currentId ? priceRef.current?.select() : codeRef.current?.focus()));
    return () => cancelAnimationFrame(frame);
  }, [open, currentId]);

  const find = async (value: string) => {
    const barcode = value.trim();
    if (!barcode || busy) return;
    setBusy(true);
    setError('');
    setMissing('');
    try {
      const match = await itemService.findByBarcode(barcode);
      setCode('');
      if (match) {
        beep();
        setCamera(false);
        edit(match);
      } else setMissing(barcode);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!current || busy) return;
    if (Object.values(values).some((value) => value < 0)) return setError('Prices and stock cannot be negative.');
    if (current.mrp && values.sellingPrice > current.mrp) return setError(`The selling price is more than the MRP of ${formatCurrency(current.mrp)}.`);
    const changes = changedFields(pricesOf(current), values);
    setBusy(true);
    setError('');
    try {
      if (Object.keys(changes).length) {
        await itemService.update(currentId, changes);
        void refresh();
      }
      if (item) {
        notify({ title: 'Item updated', message: item.name, type: 'success' });
        onClose();
      } else {
        setLastSaved(current.name);
        setFound(null);
      }
    } catch (cause) {
      setError(getErrorMessage(cause, 'This item could not be saved.'));
    } finally {
      setBusy(false);
    }
  };

  const margin = values.sellingPrice ? round(((values.sellingPrice - values.purchasePrice) / values.sellingPrice) * 100, 1) : 0;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={current ? current.name : 'Scan to edit prices'}
      description={current ? [current.sku, current.barcode].filter(Boolean).join(' · ') || undefined : 'Scan an item to change its price or stock, then scan the next one.'}
      size="sm"
      footer={
        current ? (
          <>
            <Button variant="ghost" onClick={item ? onClose : () => setFound(null)}>
              {item ? 'Cancel' : 'Back to scanning'}
            </Button>
            <Button type="submit" form="quick-edit" loading={busy}>
              Save
            </Button>
          </>
        ) : undefined
      }
    >
      {current ? (
        <form id="quick-edit" noValidate onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <NumberField money label="Purchase price" value={values.purchasePrice} onChange={(purchasePrice) => setValues((all) => ({ ...all, purchasePrice }))} />
            <NumberField
              ref={priceRef}
              money
              label="Selling price"
              value={values.sellingPrice}
              onChange={(sellingPrice) => setValues((all) => ({ ...all, sellingPrice }))}
              hint={values.sellingPrice > 0 && `${formatNumber(margin, 1)}% margin`}
            />
          </div>
          <NumberField label={`In stock (${current.unit})`} value={values.stock} onChange={(stock) => setValues((all) => ({ ...all, stock }))} hint="Change this only after counting." />
          {error && <Alert variant="danger">{error}</Alert>}
        </form>
      ) : (
        <div className="space-y-4">
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void find(code);
            }}
            className="flex items-end gap-2"
          >
            <Input ref={codeRef} label="Barcode" autoComplete="off" value={code} onChange={(event) => setCode(event.target.value)} placeholder="Scan or type" />
            <Button type="submit" variant="secondary" loading={busy} className="shrink-0">
              Find
            </Button>
          </form>
          {camera ? (
            <BarcodeCamera onCode={(value) => void find(value)} onClose={() => setCamera(false)} />
          ) : (
            <Button
              variant="outline"
              className="w-full"
              leftIcon={<Camera className="h-4 w-4" />}
              onClick={() => {
                prepareBeep();
                setCamera(true);
              }}
            >
              Use the camera
            </Button>
          )}
          <div aria-live="polite">
            {missing && (
              <Alert variant="warning" title={`No item has the barcode ${missing}`}>
                <Link href={`/items/new?barcode=${encodeURIComponent(missing)}`} className="text-link">
                  Add it as a new item
                </Link>
              </Alert>
            )}
            {error && <Alert variant="danger">{error}</Alert>}
            {lastSaved && !missing && !error && (
              <p className="flex items-center gap-2 text-sm text-ink-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                {lastSaved} saved
              </p>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
