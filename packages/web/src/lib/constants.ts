import type { PaymentMode } from './types';

/** Every unit the API accepts. Leaving one out would blank it on records that already use it. */
export const UNITS = [
  { value: 'PCS', label: 'PCS · Pieces' },
  { value: 'NOS', label: 'NOS · Numbers' },
  { value: 'BOX', label: 'BOX · Boxes' },
  { value: 'PACK', label: 'PACK · Packs' },
  { value: 'SET', label: 'SET · Sets' },
  { value: 'PAIR', label: 'PAIR · Pairs' },
  { value: 'DOZEN', label: 'DOZEN · Dozens' },
  { value: 'ROLL', label: 'ROLL · Rolls' },
  { value: 'BAG', label: 'BAG · Bags' },
  { value: 'MTR', label: 'MTR · Metres' },
  { value: 'FEET', label: 'FEET · Feet' },
  { value: 'CM', label: 'CM · Centimetres' },
  { value: 'KG', label: 'KG · Kilograms' },
  { value: 'GM', label: 'GM · Grams' },
  { value: 'LTR', label: 'LTR · Litres' },
  { value: 'ML', label: 'ML · Millilitres' },
  { value: 'OTHER', label: 'Other' },
];

export const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28];

/** GST choices, plus the record's current rate when it is not one of the usual slabs. */
export function gstRateOptions(current?: number, suffix = '') {
  const rates = current !== undefined && Number.isFinite(current) && !GST_RATES.includes(current)
    ? [...GST_RATES, current].sort((a, b) => a - b)
    : GST_RATES;
  return rates.map((rate) => ({ value: rate, label: `${rate}%${suffix}` }));
}

export const PAYMENT_MODES: Array<{ value: PaymentMode; label: string }> = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CARD', label: 'Card' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'OTHER', label: 'Other' },
];
const MODE_LABELS: Record<string, string> = { ...Object.fromEntries(PAYMENT_MODES.map(({ value, label }) => [value, label])), ADJUSTMENT: 'Adjustment' };
export const paymentModeLabel = (mode?: string | null) => (mode ? MODE_LABELS[mode] || mode : '—');

export const EXPENSE_CATEGORIES = [
  { value: 'RENT', label: 'Rent' },
  { value: 'SALARY', label: 'Salaries' },
  { value: 'ELECTRICITY', label: 'Electricity' },
  { value: 'UTILITIES', label: 'Utilities' },
  { value: 'INTERNET', label: 'Internet & phone' },
  { value: 'TRANSPORT', label: 'Transport' },
  { value: 'MARKETING', label: 'Marketing' },
  { value: 'MAINTENANCE', label: 'Repairs & maintenance' },
  { value: 'OFFICE_SUPPLIES', label: 'Office supplies' },
  { value: 'PROFESSIONAL_FEES', label: 'Professional fees' },
  { value: 'TAXES', label: 'Taxes' },
  { value: 'INSURANCE', label: 'Insurance' },
  { value: 'OTHER', label: 'Other' },
];
const CATEGORY_LABELS: Record<string, string> = Object.fromEntries(EXPENSE_CATEGORIES.map(({ value, label }) => [value, label]));
export const expenseCategoryLabel = (category?: string) => (category ? CATEGORY_LABELS[category] || category : '—');

/** The web app calls the owner ADMIN. People see the word they use for the role. */
const ROLE_LABELS: Record<string, string> = { ADMIN: 'Owner', OWNER: 'Owner', MANAGER: 'Manager', STAFF: 'Sales staff', ACCOUNTANT: 'Accountant' };
export const roleLabel = (role?: string) => ROLE_LABELS[(role || '').toUpperCase()] || 'Team member';

/** States and union territories with their GST codes, which are also the first two digits of a GSTIN. */
export const STATES = [
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '18', name: 'Assam' },
  { code: '10', name: 'Bihar' },
  { code: '04', name: 'Chandigarh' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: '07', name: 'Delhi' },
  { code: '30', name: 'Goa' },
  { code: '24', name: 'Gujarat' },
  { code: '06', name: 'Haryana' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '01', name: 'Jammu and Kashmir' },
  { code: '20', name: 'Jharkhand' },
  { code: '29', name: 'Karnataka' },
  { code: '32', name: 'Kerala' },
  { code: '38', name: 'Ladakh' },
  { code: '31', name: 'Lakshadweep' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '27', name: 'Maharashtra' },
  { code: '14', name: 'Manipur' },
  { code: '17', name: 'Meghalaya' },
  { code: '15', name: 'Mizoram' },
  { code: '13', name: 'Nagaland' },
  { code: '21', name: 'Odisha' },
  { code: '34', name: 'Puducherry' },
  { code: '03', name: 'Punjab' },
  { code: '08', name: 'Rajasthan' },
  { code: '11', name: 'Sikkim' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '36', name: 'Telangana' },
  { code: '16', name: 'Tripura' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '19', name: 'West Bengal' },
];
