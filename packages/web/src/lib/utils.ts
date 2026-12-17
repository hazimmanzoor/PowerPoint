import { type ClassValue } from 'clsx';
import { clsx } from 'clsx';
import type { Entity, GstType, TransactionItem } from './types';

export function cn(...inputs: ClassValue[]) { return clsx(inputs); }
export function getId(entity?: Entity | string | null): string {
  if (!entity) return '';
  return typeof entity === 'string' ? entity : entity.id || entity._id || '';
}
export function asNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
export function clamp(value: number, min: number, max: number) { return Math.min(max, Math.max(min, value)); }
/** Case-insensitive, token-order-independent search across a record's visible fields. */
export function matchesSearch(values: unknown[], query?: string) {
  const tokens = (query || '').normalize('NFKC').toLocaleLowerCase().trim().split(/\s+/u).filter(Boolean);
  if (!tokens.length) return true;
  const haystack = values.map((value) => String(value ?? '').normalize('NFKC').toLocaleLowerCase());
  return tokens.every((token) => haystack.some((value) => value.includes(token)));
}
/** Rounds half up like the API. toPrecision removes floating point noise first, so 1.1 × 1.15 gives 1.27. */
export function round(value: number, decimals = 2) {
  const factor = 10 ** decimals;
  return (Math.sign(value) * Math.round(Number((Math.abs(value) * factor).toPrecision(15)))) / factor || 0;
}
/** Bills, GST periods and "today" follow the calendar in India, whatever the device is set to. */
const TIME_ZONE = 'Asia/Kolkata';

export function formatCurrency(value?: number | null) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(asNumber(value));
}
/** Short amounts for chart axes and small tiles: ₹950, ₹12.5K, ₹3.2L, ₹1.4Cr. */
export function formatCompactCurrency(value?: number | null) {
  const amount = asNumber(value);
  const size = Math.abs(amount);
  const [divisor, suffix] = size >= 1e7 ? [1e7, 'Cr'] : size >= 1e5 ? [1e5, 'L'] : size >= 1e4 ? [1e3, 'K'] : [1, ''];
  const digits = divisor === 1 ? 0 : 1;
  return `${amount < 0 ? '-' : ''}₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits }).format(size / divisor)}${suffix}`;
}
/** Counts, rates and quantities. Stock is kept to three decimals, for wire sold by the metre. */
export function formatNumber(value?: number | null, maximumFractionDigits = 3) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits }).format(asNumber(value));
}
/** "1 bill", "12 bills". */
export function plural(count: number | undefined, one: string, many = `${one}s`) {
  return `${formatNumber(count)} ${count === 1 ? one : many}`;
}
export function formatDate(value?: string | Date | null, options?: Intl.DateTimeFormatOptions) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', { timeZone: TIME_ZONE, ...(options ?? { day: '2-digit', month: 'short', year: 'numeric' }) }).format(date);
}
/** Day and month, plus the year once it is no longer this year. */
export function shortDate(value?: string | Date | null) {
  const thisYear = toDateInput(value).slice(0, 4) === today().slice(0, 4);
  return formatDate(value, { day: 'numeric', month: 'short', ...(thisYear ? {} : { year: 'numeric' }) });
}
export function formatDateTime(value?: string | Date | null) {
  return formatDate(value, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
/** The value for a date field. Empty when the record has no date, so saving never fills one in. */
export function toDateInput(value?: string | Date | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
export function today(): string {
  return toDateInput(new Date());
}
/** Moves a yyyy-mm-dd date by whole days. */
export function addDays(date: string, days: number): string {
  const moved = new Date(`${date}T00:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}
export function initials(name?: string) {
  return (name || 'User').split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}
export function titleCase(value?: string) {
  return (value || '').replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
}
/** Only what was changed, so saving one field never undoes somebody else's edit to another. */
export function changedFields<T extends object>(before: T, after: T): Partial<T> {
  return Object.fromEntries(Object.entries(after).filter(([key, value]) => value !== before[key as keyof T])) as Partial<T>;
}

/** The number on a receipt. Entries from before numbering started get one from their id. */
export function paymentNumber(payment: Entity & { paymentNumber?: string }) {
  return payment.paymentNumber || `PAY-${getId(payment).slice(-8).toUpperCase()}`;
}
export interface BillLine {
  itemId: string; name: string; hsnCode: string; unit: string; quantity: number; rate: number;
  discount: number; gstRate: number; stock?: number; custom?: boolean; description?: string; purchasePrice?: number;
}
export interface BillTotals {
  subTotal: number; lineDiscount: number; billDiscount: number; totalDiscount: number;
  taxableAmount: number; cgst: number; sgst: number; igst: number; totalGst: number;
  roundOff: number; grandTotal: number; lines: Array<BillLine & { gross: number; allocatedDiscount: number; taxable: number; tax: number; amount: number }>;
}
/**
 * Mirrors calculateInvoice in packages/backend/src/utils/gst.ts step by step. Both sides must agree to the
 * paisa: a total that is one rupee higher here makes the API refuse the payment.
 * packages/backend/test/totals.test.ts compares the two.
 */
export function calculateBill(lines: BillLine[], gstType: GstType, billDiscount = 0, shouldRoundOff = true): BillTotals {
  const prepared = lines.map((line) => {
    const gross = round(round(asNumber(line.quantity), 3) * round(asNumber(line.rate)));
    const discount = round(asNumber(line.discount));
    return { line, gross, discount, base: Math.max(0, round(gross - discount)) };
  });
  const baseTotal = round(prepared.reduce((sum, entry) => sum + entry.base, 0));
  const discount = round(clamp(asNumber(billDiscount), 0, baseTotal));

  // The bill discount is shared out by line value. The last line takes what rounding left over.
  let remaining = discount;
  const shares = prepared.map((entry, index) => {
    if (index === prepared.length - 1) return remaining;
    const share = Math.min(baseTotal > 0 ? round((entry.base * discount) / baseTotal) : 0, entry.base, remaining);
    remaining = round(remaining - share);
    return share;
  });
  const last = prepared.length - 1;
  if (last >= 0 && shares[last] > prepared[last].base) {
    let excess = round(shares[last] - prepared[last].base);
    shares[last] = prepared[last].base;
    for (let index = last - 1; index >= 0 && excess > 0; index -= 1) {
      const reduction = Math.min(excess, shares[index]);
      shares[index] = round(shares[index] - reduction);
      excess = round(excess - reduction);
    }
  }

  let taxableAmount = 0, cgst = 0, sgst = 0, igst = 0;
  const computed = prepared.map(({ line, gross, base }, index) => {
    const taxable = round(base - shares[index]);
    const tax = round((taxable * asNumber(line.gstRate)) / 100);
    const lineCgst = gstType === 'INTER_STATE' ? 0 : round(tax / 2);
    taxableAmount += taxable;
    if (gstType === 'INTER_STATE') igst += tax;
    else { cgst += lineCgst; sgst += round(tax - lineCgst); }
    return { ...line, gross, allocatedDiscount: shares[index], taxable, tax, amount: round(taxable + tax) };
  });
  taxableAmount = round(taxableAmount); cgst = round(cgst); sgst = round(sgst); igst = round(igst);
  const totalGst = round(cgst + sgst + igst);
  const exactTotal = round(taxableAmount + totalGst);
  const grandTotal = shouldRoundOff ? round(exactTotal, 0) : exactTotal;
  const lineDiscount = round(prepared.reduce((sum, entry) => sum + entry.discount, 0));
  return {
    subTotal: round(prepared.reduce((sum, entry) => sum + entry.gross, 0)),
    lineDiscount, billDiscount: discount, totalDiscount: round(lineDiscount + discount),
    taxableAmount, cgst, sgst, igst, totalGst, roundOff: round(grandTotal - exactTotal), grandTotal, lines: computed,
  };
}
export function transactionLines(items: TransactionItem[]): BillLine[] {
  return items.map((line) => ({
    itemId: getId(line.item) || line.itemId || line.id || line._id || '',
    // What was printed on the bill comes first, so renaming an item never rewrites old invoices.
    name: line.name || line.item?.name || line.description || 'Item',
    hsnCode: line.hsnCode || line.item?.hsnCode || '', unit: line.unit || line.item?.unit || 'PCS',
    quantity: asNumber(line.quantity), rate: asNumber(line.rate), discount: asNumber(line.discount), gstRate: asNumber(line.gstRate, line.item?.gstRate || 0),
    custom: line.custom || line.isCustom, description: line.description, purchasePrice: line.purchasePrice,
  }));
}
/** Totals for a saved bill. What was stored wins, so a bill never changes when the shop's settings do. */
export function transactionTotals(transaction: {
  items: TransactionItem[]; gstType: GstType; discount?: number; subTotal?: number; totalDiscount?: number; taxableAmount?: number;
  cgst?: number; sgst?: number; igst?: number; totalGst?: number; roundOff?: number; grandTotal?: number; totalAmount?: number;
}): BillTotals {
  const calculated = calculateBill(transactionLines(transaction.items || []), transaction.gstType, transaction.discount || 0);
  const grandTotal = transaction.grandTotal ?? transaction.totalAmount;
  // Records without stored tax figures fall back to the calculation as a whole, so the parts always add up.
  if (transaction.totalGst === undefined || transaction.taxableAmount === undefined) {
    return { ...calculated, grandTotal: asNumber(grandTotal, calculated.grandTotal) };
  }
  return {
    ...calculated,
    subTotal: asNumber(transaction.subTotal, calculated.subTotal),
    totalDiscount: asNumber(transaction.totalDiscount, calculated.totalDiscount),
    taxableAmount: asNumber(transaction.taxableAmount),
    cgst: asNumber(transaction.cgst, calculated.cgst),
    sgst: asNumber(transaction.sgst, calculated.sgst),
    igst: asNumber(transaction.igst, calculated.igst),
    totalGst: asNumber(transaction.totalGst),
    roundOff: asNumber(transaction.roundOff, calculated.roundOff),
    grandTotal: asNumber(grandTotal, calculated.grandTotal),
  };
}

const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function belowThousand(value: number): string {
  if (value < 20) return ones[value];
  if (value < 100) return `${tens[Math.floor(value / 10)]} ${ones[value % 10]}`.trim();
  return `${ones[Math.floor(value / 100)]} Hundred${value % 100 ? ` ${belowThousand(value % 100)}` : ''}`;
}
export function amountInWords(value: number): string {
  const amount = Math.max(0, asNumber(value));
  let rupees = Math.floor(amount);
  const paise = Math.round((amount - rupees) * 100);
  if (rupees === 0 && paise === 0) return 'Zero Rupees Only';
  const parts: string[] = [];
  const crore = Math.floor(rupees / 10000000); rupees %= 10000000;
  const lakh = Math.floor(rupees / 100000); rupees %= 100000;
  const thousand = Math.floor(rupees / 1000); rupees %= 1000;
  if (crore) parts.push(`${belowThousand(crore)} Crore`);
  if (lakh) parts.push(`${belowThousand(lakh)} Lakh`);
  if (thousand) parts.push(`${belowThousand(thousand)} Thousand`);
  if (rupees) parts.push(belowThousand(rupees));
  let result = `${parts.length ? parts.join(' ') : 'Zero'} Rupees`;
  if (paise) result += ` and ${belowThousand(paise)} Paise`;
  return `${result} Only`;
}
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a'); anchor.href = url;
  // Names come from shops and customers, and may hold characters that Windows does not allow.
  anchor.download = filename.replace(/[\\/:*?"<>|]+/g, '-');
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function queryString(params: Record<string, unknown>) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
  });
  const value = query.toString(); return value ? `?${value}` : '';
}
