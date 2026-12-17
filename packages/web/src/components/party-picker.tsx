'use client';

import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { UserPlus, X } from 'lucide-react';
import { Combobox, type ComboboxOption } from './combobox';
import { Button, Input } from './ui';
import { useDebouncedValue } from '@/lib/hooks';
import { balanceText, type Party } from '@/lib/parties';
import { customerService, supplierService } from '@/lib/services';
import { cn, getId } from '@/lib/utils';
import type { PartyKind } from '@/lib/types';

export type PartyChoice = { kind: 'none' } | { kind: 'saved'; party: Party } | { kind: 'new'; name: string; phone: string };

export const savedParty = (party?: Party | null): PartyChoice => (party && getId(party) ? { kind: 'saved', party } : { kind: 'none' });
export const partyIdOf = (choice: PartyChoice) => (choice.kind === 'saved' ? getId(choice.party) : '');

/** Search and pick a customer or supplier. A name that isn't saved yet can be used straight away. */
export function PartyPicker({
  kind,
  value,
  onChange,
  text,
  onTextChange,
  label = kind === 'customer' ? 'Customer' : 'Supplier',
  allowWalkIn = false,
  allowNew = false,
  required,
  error,
  locked,
  containerClassName,
}: {
  kind: PartyKind;
  value: PartyChoice;
  onChange: (value: PartyChoice) => void;
  /** What is typed but not picked yet. The form owns it, so it can ask about a name left unpicked. */
  text: string;
  onTextChange: (text: string) => void;
  label?: string;
  allowWalkIn?: boolean;
  allowNew?: boolean;
  required?: boolean;
  error?: string;
  /** Why the choice can no longer be changed. */
  locked?: string;
  containerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const search = useDebouncedValue(text.trim());
  const query = useQuery({
    queryKey: [`${kind}s`, 'picker', search],
    queryFn: () => (kind === 'customer' ? customerService : supplierService).list({ limit: 20, status: 'ACTIVE', search: search || undefined }),
    enabled: open,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });

  const choose = (choice: PartyChoice) => {
    onTextChange('');
    onChange(choice);
  };

  if (value.kind === 'saved') {
    const { party } = value;
    const details = [party.phone, party.gstin && `GSTIN ${party.gstin}`, balanceText(kind, party)].filter(Boolean).join(' · ');
    return (
      <div className={cn('min-w-0', containerClassName)}>
        <p className={cn('mb-1.5 text-13 font-medium text-ink', required && "after:ml-0.5 after:text-danger after:content-['*']")}>{label}</p>
        <div className="flex min-h-10 items-center gap-2 rounded border border-line-strong bg-canvas py-1.5 pl-3 pr-1">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{party.name}</p>
            {details && <p className="truncate text-13 text-ink-3">{details}</p>}
          </div>
          {!locked && (
            <Button variant="ghost" size="icon" className="!h-8 !w-8" aria-label={`Change ${kind}`} onClick={() => choose({ kind: 'none' })}>
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
        {error ? <p className="mt-1.5 text-13 text-danger">{error}</p> : locked && <p className="mt-1.5 text-xs leading-5 text-ink-3">{locked}</p>}
      </div>
    );
  }

  if (value.kind === 'new') {
    return (
      <fieldset className={cn('min-w-0', containerClassName)}>
        <legend className="sr-only">New {kind}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={`New ${kind}`}
            placeholder="Name"
            value={value.name}
            error={error}
            onChange={(event) => onChange({ ...value, name: event.target.value })}
            rightElement={
              <button type="button" aria-label={`Choose a saved ${kind} instead`} onClick={() => choose({ kind: 'none' })} className="rounded p-1.5 text-ink-3 transition-colors hover:text-ink">
                <X className="h-4 w-4" />
              </button>
            }
          />
          <Input
            label="Phone (optional)"
            type="tel"
            maxLength={20}
            value={value.phone}
            onChange={(event) => onChange({ ...value, phone: event.target.value })}
            data-autofocus
          />
        </div>
      </fieldset>
    );
  }

  const typed = text.trim();
  const parties = query.data?.items || [];
  const options: ComboboxOption[] = [];
  if (allowWalkIn && !typed) {
    options.push({ key: 'walk-in', content: <span className="font-medium">Walk-in customer</span>, onSelect: () => choose({ kind: 'none' }) });
  }
  for (const party of parties as Party[]) {
    options.push({
      key: getId(party),
      onSelect: () => choose({ kind: 'saved', party }),
      content: (
        <span className="flex items-baseline justify-between gap-4">
          <span className="min-w-0">
            <span className="block truncate font-medium">{party.name}</span>
            <span className="block truncate text-13 text-ink-3">{[party.phone, party.city].filter(Boolean).join(' · ') || 'No phone number'}</span>
          </span>
          <span className="shrink-0 text-13 tabular-nums text-ink-2">{balanceText(kind, party)}</span>
        </span>
      ),
    });
  }
  // Offered once the search has settled, so it never sits above a match that is still loading.
  if (allowNew && typed && search === typed && !query.isFetching) {
    const digits = /^[+\d][\d\s-]{5,}$/.test(typed);
    options.push({
      key: 'new',
      onSelect: () => choose({ kind: 'new', name: digits ? '' : typed, phone: digits ? typed : '' }),
      content: (
        <span className="flex items-center gap-2 font-medium">
          <UserPlus className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
          <span className="min-w-0 truncate">Add “{typed}” as a new {kind}</span>
        </span>
      ),
    });
  }

  return (
    <Combobox
      label={label}
      text={text}
      onTextChange={onTextChange}
      options={options}
      loading={query.isFetching}
      stale={search !== typed || query.isPlaceholderData}
      empty={query.isError ? 'The list could not be loaded. Check your connection.' : `No ${kind} matches “${typed}”`}
      onOpenChange={setOpen}
      placeholder={allowWalkIn ? 'Walk-in, or search by name or phone' : 'Search by name or phone'}
      required={required}
      error={error}
      containerClassName={containerClassName}
    />
  );
}
