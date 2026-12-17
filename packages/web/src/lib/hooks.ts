'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useStore } from './store';

export function useDebouncedValue<T>(value: T, delay = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function useTheme() {
  const theme = useStore((state) => state.theme);
  const setTheme = useStore((state) => state.setTheme);
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && media.matches));
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
  return { theme, setTheme };
}

/**
 * Call after any save. One bill changes stock, balances, the cash book and every report, so all loaded
 * records are refreshed rather than guessing which screens are affected.
 */
export function useRefreshData() {
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'session' }),
    [queryClient],
  );
}

/** How each list was last left, so the way back from a record lands on the same rows. */
const lastSearch = new Map<string, string>();
export const listAddress = (path: string) => path + (lastSearch.get(path) || '');

/**
 * Filters kept in the address bar, so Back returns to the same list and a filtered list can be shared.
 * A value equal to its default is left out of the address.
 */
export function useUrlState<T extends Record<string, string>>(defaults: T) {
  const pathname = usePathname();
  const params = useSearchParams();
  const [initial] = useState(defaults);
  const state = useMemo(
    () => Object.fromEntries(Object.entries(initial).map(([key, value]) => [key, params.get(key) ?? value])) as T,
    [initial, params],
  );
  useEffect(() => void lastSearch.set(pathname, params.size ? `?${params}` : ''), [pathname, params]);
  const setState = useCallback(
    (patch: Partial<T>) => {
      const next = new URLSearchParams(window.location.search);
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined || value === initial[key]) next.delete(key);
        else next.set(key, value as string);
      }
      const query = next.toString();
      // The History API updates the address without asking the server for the page again.
      window.history.replaceState(null, '', query ? `${pathname}?${query}` : pathname);
    },
    [initial, pathname],
  );
  return [state, setState] as const;
}

/** Links such as /customers?new=1 open the form for a new record. The address is tidied, so a refresh doesn't open it again. */
export function useNewParam(open: () => void) {
  const pathname = usePathname();
  const wanted = useSearchParams().get('new') === '1';
  useEffect(() => {
    if (!wanted) return;
    const next = new URLSearchParams(window.location.search);
    next.delete('new');
    const query = next.toString();
    window.history.replaceState(null, '', query ? `${pathname}?${query}` : pathname);
    open();
    // Only arriving through such a link opens the form.
  }, [wanted]);
}

/** Text typed into a search box. The list follows shortly after the last key, and starts again at page one. */
export function useSearchText(current: string, commit: (value: string) => void) {
  const [text, setText] = useState(current);
  const debounced = useDebouncedValue(text, 250);
  // Follow the address bar when it changes for another reason, such as Back or a cleared filter.
  useEffect(() => setText(current), [current]);
  useEffect(() => {
    if (debounced === text && debounced.trim() !== current) commit(debounced.trim());
    // Only a settled text may update the address.
  }, [debounced]);
  return [text, setText] as const;
}
