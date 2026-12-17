import { asNumber, round, toDateInput, today, transactionLines, type BillLine } from './utils';
import type { Payment, Purchase, Sale, TransactionItem } from './types';

type Bill = Pick<Sale | Purchase, 'status' | 'balanceAmount' | 'paidAmount' | 'dueDate'>;

/** One word for where a bill stands. A completed bill is described by its payment, which is what people look for. */
export function billStatus(bill: Bill): string {
  if (bill.status !== 'COMPLETED') return bill.status;
  if (asNumber(bill.balanceAmount) <= 0) return 'PAID';
  if (bill.dueDate && toDateInput(bill.dueDate) < today()) return 'OVERDUE';
  return asNumber(bill.paidAmount) > 0 ? 'PARTIAL' : 'UNPAID';
}

export const customerName = (sale: Pick<Sale, 'customer' | 'customerName'>) => sale.customer?.name || sale.customerName || 'Walk-in customer';
/** The number on the supplier's own paper, which is what both sides quote. */
export const purchaseNumber = (purchase: Pick<Purchase, 'supplierInvoiceNumber' | 'billNumber'>) => purchase.supplierInvoiceNumber || purchase.billNumber;

/**
 * Lines of a saved bill or order, ready to edit. `held` is for a completed sale: its goods go back on the
 * shelf before the new quantities are taken, so they count as available.
 */
export function editableLines(items: TransactionItem[], held = false) {
  const gstEnabled = items.some((line) => asNumber(line.gstRate) > 0);
  const lines = transactionLines(items).map((line, index): BillLine => {
    const item = line.custom ? undefined : items[index].item;
    return {
      ...line,
      // Saved without GST, there are no rates to turn back on, so the item's own rate is kept ready.
      gstRate: gstEnabled ? line.gstRate : asNumber(item?.gstRate, line.gstRate),
      stock: item ? round(asNumber(item.stock) + (held ? line.quantity : 0), 3) : undefined,
    };
  });
  return { lines, gstEnabled };
}

/** The lines as the API takes them. */
export function linePayload(lines: BillLine[], gstEnabled: boolean) {
  return lines.map((line) => ({
    quantity: line.quantity,
    rate: line.rate,
    discount: line.discount,
    gstRate: gstEnabled ? line.gstRate : 0,
    ...(line.custom
      ? { custom: true, name: line.name, description: line.description || '', hsnCode: line.hsnCode, unit: line.unit, purchasePrice: asNumber(line.purchasePrice) }
      : { itemId: line.itemId }),
  }));
}

export const isAdjustment = (payment: Payment) => payment.paymentMode === 'ADJUSTMENT';
/** What a payment was, in a word. Adjustments and refunds are not ordinary receipts. */
export function paymentKind(payment: Payment) {
  if (isAdjustment(payment)) return 'Adjustment';
  if (payment.type === 'RECEIVED') return payment.supplier || payment.supplierId ? 'Refund received' : 'Received';
  return payment.customer || payment.customerId ? 'Refunded' : 'Paid';
}
