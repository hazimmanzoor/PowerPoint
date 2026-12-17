import { purchaseNumber } from './bills';
import { formatCurrency, formatDate, paymentNumber } from './utils';
import type { PdfSource } from './use-pdf';
import type { Payment, Purchase, Sale, Shop } from './types';

const shopName = (shop: Shop | null) => shop?.name || 'Power Point Electricals';

export const salePdf = (sale: Sale, shop: Shop | null): PdfSource => ({
  filename: sale.invoiceNumber || 'invoice',
  create: (pdf) => pdf.createInvoicePdf(sale, shop),
});
export const purchasePdf = (purchase: Purchase, shop: Shop | null): PdfSource => ({
  filename: purchaseNumber(purchase) || 'purchase-bill',
  create: (pdf) => pdf.createPurchasePdf(purchase, shop),
});
export const receiptPdf = (payment: Payment, shop: Shop | null): PdfSource => ({
  filename: paymentNumber(payment),
  create: (pdf) => pdf.createPaymentReceiptPdf(payment, shop),
});

/** Who an invoice goes to and what the message with it says. */
export function saleMessage(sale: Sale, shop: Shop | null) {
  const name = sale.customer?.name || sale.customerName;
  const due = sale.status === 'COMPLETED' && (sale.balanceAmount || 0) > 0 ? ` ${formatCurrency(sale.balanceAmount)} is still due${sale.dueDate ? ` by ${formatDate(sale.dueDate)}` : ''}.` : '';
  return {
    phone: sale.customer?.phone || sale.customerPhone,
    email: sale.customer?.email,
    subject: `Invoice ${sale.invoiceNumber} from ${shopName(shop)}`,
    message: `Hello${name ? ` ${name}` : ''}, here is your invoice ${sale.invoiceNumber} for ${formatCurrency(sale.grandTotal)}.${due} Thank you, ${shopName(shop)}.`,
  };
}

export function receiptMessage(payment: Payment, shop: Shop | null) {
  const party = payment.customer || payment.supplier;
  const kind = payment.type === 'RECEIVED' ? 'receipt' : 'payment voucher';
  return {
    phone: party?.phone,
    email: party?.email,
    subject: `${payment.type === 'RECEIVED' ? 'Receipt' : 'Payment voucher'} ${paymentNumber(payment)} from ${shopName(shop)}`,
    message: `Hello${party?.name ? ` ${party.name}` : ''}, here is the ${kind} ${paymentNumber(payment)} for ${formatCurrency(Math.abs(payment.amount))}, dated ${formatDate(payment.paymentDate)}. Thank you, ${shopName(shop)}.`,
  };
}
