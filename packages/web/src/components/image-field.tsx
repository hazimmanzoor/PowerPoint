'use client';

import { useRef, useState, type ReactNode } from 'react';
import { Upload } from 'lucide-react';
import { Button } from './ui';
import { getErrorMessage } from '@/lib/errors';
import { pngFromFile } from '@/lib/images';

/** Picks a picture from this device and shows it as it will be printed, on white paper. */
export function ImageField({
  label,
  hint,
  value,
  onChange,
  error,
  fallback,
  disabled,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  /** What is used while there is no picture. */
  fallback?: ReactNode;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const choose = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setProblem('');
    try {
      onChange(await pngFromFile(file));
    } catch (reason) {
      setProblem(reason instanceof Error ? reason.message : getErrorMessage(reason));
    } finally {
      setBusy(false);
      // The same file can be picked again after removing it.
      if (input.current) input.current.value = '';
    }
  };
  const message = problem || error;
  return (
    <div className="flex items-start gap-4 sm:col-span-2">
      <div className="paper grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded border border-line-strong bg-white p-1.5">
        {value ? <img src={value} alt={label} className="max-h-full max-w-full object-contain" /> : fallback || <span className="text-center text-xs text-ink-3">None</span>}
      </div>
      <div className="min-w-0">
        <p className="text-13 font-medium text-ink">{label}</p>
        {message ? (
          <p role="alert" className="mt-0.5 text-13 text-danger">
            {message}
          </p>
        ) : (
          <p className="mt-0.5 text-13 text-ink-3">{hint}</p>
        )}
        <div className="mt-2.5 flex flex-wrap gap-2">
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => void choose(event.target.files?.[0])} />
          <Button size="sm" variant="outline" loading={busy} disabled={disabled} onClick={() => input.current?.click()} leftIcon={<Upload className="h-3.5 w-3.5" />}>
            {value ? 'Replace' : 'Choose a picture'}
          </Button>
          {value && (
            <Button size="sm" variant="ghost" disabled={disabled} onClick={() => onChange('')}>
              Remove
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
