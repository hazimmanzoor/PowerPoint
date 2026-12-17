import { addDays, formatDate, today } from './utils';

/** A range of days, both ends included, as yyyy-mm-dd. */
export interface Period {
  from: string;
  to: string;
}
export type PeriodPreset = 'today' | 'yesterday' | 'last-7' | 'month' | 'last-month' | 'quarter' | 'year';

const monthStart = (date: string) => `${date.slice(0, 7)}-01`;

export const PERIOD_PRESETS: Array<{ value: PeriodPreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last-7', label: 'Last 7 days' },
  { value: 'month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'quarter', label: 'This quarter' },
  { value: 'year', label: 'This financial year' },
];

export function periodFor(preset: PeriodPreset, now = today()): Period {
  const [year, month] = now.split('-').map(Number);
  const pad = (value: number) => String(value).padStart(2, '0');
  switch (preset) {
    case 'today':
      return { from: now, to: now };
    case 'yesterday':
      return { from: addDays(now, -1), to: addDays(now, -1) };
    case 'last-7':
      return { from: addDays(now, -6), to: now };
    case 'month':
      return { from: monthStart(now), to: now };
    case 'last-month': {
      const end = addDays(monthStart(now), -1);
      return { from: monthStart(end), to: end };
    }
    case 'quarter':
      return { from: `${year}-${pad(month - ((month - 1) % 3))}-01`, to: now };
    // India's financial year starts on 1 April.
    case 'year':
      return { from: `${month >= 4 ? year : year - 1}-04-01`, to: now };
  }
}

export function presetOf(period: Period): PeriodPreset | undefined {
  return PERIOD_PRESETS.find(({ value }) => {
    const range = periodFor(value);
    return range.from === period.from && range.to === period.to;
  })?.value;
}

export function describePeriod({ from, to }: Period) {
  if (!from && !to) return 'All dates';
  if (!from) return `Until ${formatDate(to)}`;
  if (!to) return `From ${formatDate(from)}`;
  if (from === to) return formatDate(from);
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${formatDate(from, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })} – ${formatDate(to, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}
