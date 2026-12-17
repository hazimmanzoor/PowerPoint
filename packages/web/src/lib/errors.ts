import axios from 'axios';

interface ApiErrorBody {
  message?: string;
  error?: string | { code?: string; message?: string; details?: unknown };
}

const FIELD_LABELS: Record<string, string> = {
  gstin: 'GSTIN',
  pan: 'PAN',
  hsnCode: 'HSN code',
  sku: 'SKU',
  mrp: 'MRP',
  upiId: 'UPI ID',
  bankIfsc: 'IFSC code',
  pincode: 'PIN code',
  gstRate: 'GST rate',
  gstType: 'GST type',
  items: 'line items',
  partyType: 'customer or supplier',
  lowStockThreshold: 'low stock level',
  logoUrl: 'logo',
  upiQrUrl: 'UPI QR image',
  supplierBillNumber: 'supplier bill number',
  billDate: 'bill date',
  orderDate: 'order date',
  invoicePrefix: 'invoice prefix',
};

function fieldLabel(field: string) {
  return FIELD_LABELS[field] || field.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
}
function capitalise(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
/** Default schema messages describe data types, which mean nothing to someone filling in a form. */
function isTechnical(message: string) {
  return /^(Invalid (input|option|string|number|date|email|url|key)|Too (small|big)|Unrecognized|Expected|Required$)/i.test(message);
}

export function getApiErrorDetails(error: unknown): Record<string, unknown> | undefined {
  if (!axios.isAxiosError(error)) return undefined;
  const body = error.response?.data as ApiErrorBody | undefined;
  const details = typeof body?.error === 'object' ? body.error.details : undefined;
  return details && typeof details === 'object' && !Array.isArray(details) ? (details as Record<string, unknown>) : undefined;
}

/** One readable message per rejected field, keyed by field name. */
export function getFieldErrors(error: unknown): Record<string, string> {
  const fieldErrors = getApiErrorDetails(error)?.fieldErrors;
  if (!fieldErrors || typeof fieldErrors !== 'object') return {};
  return Object.fromEntries(
    Object.entries(fieldErrors as Record<string, string[] | undefined>)
      .filter(([, messages]) => messages?.length)
      .map(([field, messages]) => {
        const readable = messages!.find((message) => !isTechnical(message));
        return [field, readable || `Check the ${fieldLabel(field)}.`];
      }),
  );
}

/** A message written for the person using the app. Error codes are for developers, so they are left out. */
export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED') return 'This is taking longer than usual. Check your connection and try again.';
    if (!error.response) return 'Cannot reach the server. Check your internet connection and try again.';

    const fields = Object.entries(getFieldErrors(error));
    if (fields.length) {
      const [field, message] = fields[0];
      const mentionsField = message.toLowerCase().includes(fieldLabel(field).toLowerCase().split(' ')[0]);
      const first = mentionsField ? message : `${capitalise(fieldLabel(field))}: ${message}`;
      return fields.length > 1 ? `${first.replace(/\.?$/, '.')} ${fields.length - 1} more ${fields.length === 2 ? 'field needs' : 'fields need'} attention.` : first;
    }

    const body = error.response.data as ApiErrorBody | undefined;
    const message = typeof body?.error === 'object' ? body.error.message || body.message : body?.message;
    const status = error.response.status;
    if (message && status < 500) return message === 'Validation failed' ? 'Check the details you entered and try again.' : message;
    if (status === 403) return 'Your role does not allow this.';
    if (status === 404) return 'This record no longer exists.';
    if (status === 409) return 'This conflicts with an existing record. Refresh and try again.';
    if (status === 429) return 'Too many attempts. Wait a few minutes and try again.';
    if (status === 503 && message) return message;
    if (status >= 500) return 'The server could not complete this. Please try again shortly.';
    return fallback;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function reportError(error: unknown, context = 'Application') {
  if (process.env.NODE_ENV !== 'production') console.error(`[${context}]`, error);
}
