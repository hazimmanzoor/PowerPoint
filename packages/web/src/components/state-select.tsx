'use client';

import { Select, type SelectProps } from './ui';
import { STATES } from '@/lib/constants';

export interface StateFields {
  state: string;
  stateCode: string;
}
const stateByCode = (code: string) => STATES.find((state) => state.code === code);

/** Fields a GSTIN already answers: its first two digits are the state, the next ten the PAN. */
export function fromGstin(gstin: string): Partial<StateFields & { pan: string }> {
  if (!GSTIN.test(gstin)) return {};
  const state = stateByCode(gstin.slice(0, 2));
  return { pan: gstin.slice(2, 12), ...(state ? { state: state.name, stateCode: state.code } : {}) };
}
export const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** Picks the state and its GST code together, so the two can't disagree. */
export function StateSelect({ value, onChange, ...props }: { value: StateFields; onChange: (value: StateFields) => void } & Omit<SelectProps, 'value' | 'onChange'>) {
  const known = STATES.find((state) => state.name.toLowerCase() === value.state.trim().toLowerCase()) || stateByCode(value.stateCode);
  // A state typed before this list existed stays as it was until somebody picks another.
  const other = !known && value.state ? value.state : '';
  return (
    <Select
      label="State"
      {...props}
      value={known?.name || other}
      onChange={(event) => {
        const state = STATES.find((option) => option.name === event.target.value);
        onChange({ state: state?.name || '', stateCode: state?.code || '' });
      }}
    >
      <option value="">Choose a state</option>
      {other && <option value={other}>{other}</option>}
      {STATES.map((state) => (
        <option key={state.code} value={state.name}>
          {state.name} ({state.code})
        </option>
      ))}
    </Select>
  );
}
