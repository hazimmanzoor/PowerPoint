import type { BillLine } from './utils';

/** An unfinished bill, kept in this browser so a refresh or a wrong tap doesn't lose it. */
export interface BillDraft<T> {
  form: T;
  lines: BillLine[];
  gstEnabled: boolean;
  savedAt: string;
}
type Mode = 'sale' | 'purchase';

const PREFIX = 'power-point:bill:';
const LEGACY_KEYS = ['electric-shop-sale-draft', 'electric-shop-purchase-draft'];
/** Drafts belong to one person, so colleagues sharing a counter never see each other's bills. */
const keyFor = (mode: Mode, userId: string) => `${PREFIX}${mode}:${userId}`;

export function loadBillDraft<T>(mode: Mode, userId: string): BillDraft<T> | null {
  try {
    const draft = JSON.parse(localStorage.getItem(keyFor(mode, userId)) || 'null') as BillDraft<T> | null;
    return draft && Array.isArray(draft.lines) && draft.lines.length && draft.form ? draft : null;
  } catch {
    return null;
  }
}

export function saveBillDraft<T>(mode: Mode, userId: string, draft: Omit<BillDraft<T>, 'savedAt'>) {
  try {
    if (!draft.lines.length) localStorage.removeItem(keyFor(mode, userId));
    else localStorage.setItem(keyFor(mode, userId), JSON.stringify({ ...draft, savedAt: new Date().toISOString() }));
  } catch {
    // Private browsing or a full disk: billing still works, only the safety copy is missing.
  }
}

export function clearBillDraft(mode: Mode, userId: string) {
  try {
    localStorage.removeItem(keyFor(mode, userId));
  } catch {
    /* Nothing was stored. */
  }
}

export function clearBillDrafts() {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(PREFIX) || LEGACY_KEYS.includes(key))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    /* Nothing was stored. */
  }
}
