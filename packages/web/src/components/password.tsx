'use client';

import { forwardRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input, type InputProps } from './ui';

/** Password field with a button to show what was typed. */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputProps, 'type' | 'rightElement'>>(function PasswordInput(props, ref) {
  const [visible, setVisible] = useState(false);
  return (
    <Input
      ref={ref}
      type={visible ? 'text' : 'password'}
      rightElement={
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="rounded p-2 text-ink-3 transition-colors hover:text-ink"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      }
      {...props}
    />
  );
});

const RULES = [
  { label: '8 or more characters', test: (value: string) => value.length >= 8 },
  { label: 'An uppercase letter', test: (value: string) => /[A-Z]/.test(value) },
  { label: 'A lowercase letter', test: (value: string) => /[a-z]/.test(value) },
  { label: 'A number', test: (value: string) => /\d/.test(value) },
];

/** The same rules the API checks. Returns a message when one is not met. */
export function passwordProblem(value: string): string | undefined {
  if (value.length > 128) return 'Use 128 characters or fewer.';
  const missing = RULES.filter((rule) => !rule.test(value));
  if (!missing.length) return undefined;
  return missing[0].label === RULES[0].label ? 'Use 8 or more characters.' : `Add ${missing[0].label.toLowerCase()}.`;
}

export function PasswordRules({ value }: { value: string }) {
  return (
    <ul className="grid gap-x-4 gap-y-1.5 text-13 sm:grid-cols-2" aria-label="Password rules">
      {RULES.map((rule) => {
        const met = rule.test(value);
        return (
          <li key={rule.label} className={met ? 'text-success' : 'text-ink-3'}>
            <span aria-hidden="true" className="mr-2 inline-block w-3 text-center">
              {met ? '✓' : '·'}
            </span>
            {rule.label}
            <span className="sr-only">{met ? ' (done)' : ' (needed)'}</span>
          </li>
        );
      })}
    </ul>
  );
}
