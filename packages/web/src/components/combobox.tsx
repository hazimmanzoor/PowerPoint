'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';
import { Input } from './ui';
import { cn } from '@/lib/utils';

export interface ComboboxOption {
  key: string;
  content: ReactNode;
  onSelect: () => void;
}

/**
 * A text field with a list of matches under it. The list is loaded by the caller, so it can search every
 * record on the server instead of the first hundred.
 */
export function Combobox({
  label,
  ariaLabel,
  text,
  onTextChange,
  options,
  loading = false,
  stale = false,
  empty,
  onEnter,
  onOpenChange,
  inputRef,
  placeholder,
  required,
  error,
  hint,
  leftIcon,
  rightElement,
  containerClassName,
  className,
  listTestId,
}: {
  label?: string;
  ariaLabel?: string;
  text: string;
  onTextChange: (text: string) => void;
  options: ComboboxOption[];
  loading?: boolean;
  /** The options still belong to the previous text. They are dimmed, and Enter waits for the new ones. */
  stale?: boolean;
  /** Shown instead of the list when nothing matches. */
  empty?: ReactNode;
  /** Runs before Enter picks the highlighted match. "keep" and "close" mean the key is dealt with, and what the list does next. */
  onEnter?: () => 'keep' | 'close' | void;
  onOpenChange?: (open: boolean) => void;
  inputRef?: Ref<HTMLInputElement>;
  placeholder?: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
  leftIcon?: ReactNode;
  rightElement?: ReactNode;
  containerClassName?: string;
  className?: string;
  listTestId?: string;
}) {
  const id = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpenState] = useState(false);
  const [active, setActive] = useState(-1);
  const [place, setPlace] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
  };

  // Enter takes the first match once something is typed. An empty field never picks anything by itself.
  const firstKey = options[0]?.key;
  const typed = !!text.trim();
  useEffect(() => setActive(typed ? 0 : -1), [firstKey, options.length, typed]);

  useLayoutEffect(() => {
    if (!open) {
      setPlace(null);
      return;
    }
    const measure = () => {
      const field = anchorRef.current?.querySelector('input')?.getBoundingClientRect();
      if (!field) return;
      // The visual viewport leaves out the on-screen keyboard.
      const viewport = window.visualViewport;
      const bottomEdge = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      const below = bottomEdge - field.bottom - 14;
      const above = field.top - 14;
      const upwards = below < 180 && above > below;
      setPlace({
        left: field.left,
        width: field.width,
        ...(upwards ? { bottom: window.innerHeight - field.top + 4 } : { top: field.bottom + 4 }),
        maxHeight: Math.min(upwards ? above : below, 380),
      });
    };
    measure();
    const viewport = window.visualViewport;
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    viewport?.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
      viewport?.removeEventListener('resize', measure);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!anchorRef.current?.contains(target) && !panelRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const choose = (option?: ComboboxOption) => {
    if (!option) return;
    setOpen(false);
    option.onSelect();
  };
  // Typing a name and pressing Enter at once picks the match for that name, never one from the list before it.
  const [enterFor, setEnterFor] = useState('');
  useEffect(() => {
    if (!enterFor || stale) return;
    setEnterFor('');
    if (open && enterFor === text) choose(options[0]);
  }, [enterFor, stale]);
  const move = (step: number) => {
    if (!options.length) return;
    const next = active < 0 ? (step > 0 ? 0 : options.length - 1) : (active + step + options.length) % options.length;
    setActive(next);
    panelRef.current?.querySelectorAll('[role="option"]')[next]?.scrollIntoView({ block: 'nearest' });
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) setOpen(true);
      else move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const handled = onEnter?.();
      if (handled === 'close') setOpen(false);
      if (handled) return;
      if (open && stale) setEnterFor(text);
      else if (open) choose(options[active]);
      else setOpen(true);
    } else if (event.key === 'Escape' && open) {
      // Only this list closes, not the dialog it may sit in.
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === 'Tab') setOpen(false);
  };

  const listId = `${id}-list`;
  return (
    <div ref={anchorRef} className={cn('min-w-0 w-full', containerClassName)}>
      <Input
        ref={inputRef}
        label={label}
        aria-label={ariaLabel}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && options[active] ? `${id}-${active}` : undefined}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={text}
        onChange={(event) => {
          onTextChange(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        required={required}
        error={error}
        hint={hint}
        leftIcon={leftIcon}
        rightElement={rightElement}
        className={className}
      />
      {open &&
        place &&
        createPortal(
          <div
            ref={panelRef}
            data-testid={listTestId}
            style={{ position: 'fixed', left: place.left, width: place.width, top: place.top, bottom: place.bottom, maxHeight: place.maxHeight }}
            // Keeps the cursor in the field while a match is tapped.
            onMouseDown={(event) => event.preventDefault()}
            className="z-[1100] animate-fade overflow-y-auto overscroll-contain rounded-md border border-line bg-surface py-1 shadow-pop"
          >
            {options.length > 0 && (
              <ul id={listId} role="listbox" aria-label={label || ariaLabel} aria-busy={stale || undefined} className={cn(stale && 'opacity-50')}>
                {options.map((option, index) => (
                  <li
                    key={option.key}
                    id={`${id}-${index}`}
                    role="option"
                    aria-selected={index === active}
                    onMouseMove={() => index !== active && setActive(index)}
                    onClick={() => choose(option)}
                    className={cn('cursor-pointer px-3 py-2.5 text-sm', index === active && 'bg-hover')}
                  >
                    {option.content}
                  </li>
                ))}
              </ul>
            )}
            {loading && !options.length ? (
              <p role="status" className="flex items-center gap-2 px-3 py-3 text-13 text-ink-3">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Searching
              </p>
            ) : (
              !options.length && <div className="px-3 py-3 text-13 text-ink-3">{empty || 'No matches'}</div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
