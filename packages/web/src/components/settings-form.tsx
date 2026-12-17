'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button } from './ui';
import { getErrorMessage, getFieldErrors } from '@/lib/errors';
import { useRefreshData } from '@/lib/hooks';
import { useCan } from '@/lib/permissions';
import { shopService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { changedFields } from '@/lib/utils';
import type { Shop } from '@/lib/types';

type Problems<T> = Partial<Record<keyof T | 'form', string>>;

/**
 * Part of the shop's details, being edited. Only what was changed is checked and sent, so old details that
 * would no longer be accepted don't stand in the way of a new phone number.
 */
export function useShopForm<T extends object>({
  read,
  tidy = (values) => values,
  check,
  saved: message,
}: {
  read: (shop: Shop | null) => T;
  /** Last corrections before checking, such as adding https:// to a website. */
  tidy?: (values: T) => T;
  check: (values: T) => Problems<T>;
  saved: string;
}) {
  const queryClient = useQueryClient();
  const refresh = useRefreshData();
  const can = useCan();
  const { shop: stored, updateShop, notify } = useStore();
  const { data } = useQuery({ queryKey: ['shop'], queryFn: shopService.get });
  const shop = data || stored;
  const saved = useMemo(() => read(shop), [read, shop]);
  const [edits, setEdits] = useState<Partial<T>>({});
  const [errors, setErrors] = useState<Problems<T>>({});
  const [saving, setSaving] = useState(false);
  const ref = useRef<HTMLFormElement>(null);
  const values = { ...saved, ...edits } as T;

  // The first problem may be well above the save button.
  useEffect(() => {
    if (Object.keys(errors).length) ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  const set = (patch: Partial<T>) => {
    setEdits((current) => ({ ...current, ...patch }));
    setErrors({});
  };
  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const trimmed = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])) as T;
    const next = tidy(trimmed);
    const changes = changedFields(saved, next);
    const problems = Object.entries(check(next)).filter(([key, problem]) => problem && key in changes);
    if (problems.length) return setErrors(Object.fromEntries(problems) as Problems<T>);
    setSaving(true);
    try {
      const updated = Object.keys(changes).length ? await shopService.update(changes as Partial<Shop>) : shop;
      if (updated) {
        queryClient.setQueryData(['shop'], updated);
        updateShop(updated);
      }
      setEdits({});
      notify({ title: message, type: 'success' });
      void refresh();
    } catch (error) {
      setErrors({ ...getFieldErrors(error), form: getErrorMessage(error, 'Your changes could not be saved.') } as Problems<T>);
    } finally {
      setSaving(false);
    }
  };

  return {
    ref,
    values,
    errors,
    set,
    saving,
    onSubmit,
    canEdit: can.manage,
    dirty: Object.keys(changedFields(saved, values)).length > 0,
    reset: () => {
      setEdits({});
      setErrors({});
    },
    /** What a text field needs to show and change one value. */
    text: (key: keyof T, change: (typed: string) => string = (typed) => typed) => ({
      value: values[key] as string,
      onChange: (event: { target: { value: string } }) => set({ [key]: change(event.target.value) } as Partial<T>),
      error: errors[key],
    }),
  };
}

/** The frame around a settings form. Its save button follows along at the bottom once something has changed. */
export function SettingsForm<T extends object>({ form, children }: { form: ReturnType<typeof useShopForm<T>>; children: ReactNode }) {
  return (
    <form ref={form.ref} onSubmit={form.onSubmit} noValidate>
      {!form.canEdit && (
        <Alert className="mb-5" variant="info">
          Only the owner or a manager can change these details.
        </Alert>
      )}
      <fieldset disabled={!form.canEdit} className="panel min-w-0 divide-y divide-line px-4 sm:px-6">
        {children}
      </fieldset>
      {form.dirty && (
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 mt-5 animate-enter rounded-md border border-line-strong bg-surface p-3 shadow-lift sm:pl-5 lg:bottom-5">
          {form.errors.form && (
            <Alert className="mb-3" variant="danger">
              {form.errors.form}
            </Alert>
          )}
          <div className="flex items-center justify-end gap-2">
            <p className="mr-auto text-13 text-ink-2 sm:text-sm">Not saved yet</p>
            <Button variant="ghost" onClick={form.reset} disabled={form.saving}>
              Discard
            </Button>
            <Button type="submit" loading={form.saving}>
              Save changes
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}

/** A group of settings: what it is for beside its fields, or above them on smaller screens. */
export function SettingsSection({ title, description, children }: { title: string; description: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-5 py-6 sm:py-7 xl:grid-cols-[15rem_minmax(0,1fr)]">
      <div>
        <h2 className="text-15 font-semibold tracking-[-0.005em]">{title}</h2>
        <div className="mt-1 max-w-prose text-13 leading-5 text-ink-3">{description}</div>
      </div>
      <div className="grid min-w-0 items-start gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}
