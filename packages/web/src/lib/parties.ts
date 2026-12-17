import { isPhone } from './contact';
import type { CsvCell } from './csv';
import { asNumber, formatCurrency, formatDate, toDateInput, today } from './utils';
import { describePeriod, type Period } from './period';
import type { PdfSource } from './use-pdf';
import type { Customer, PartyKind, Shop, Statement, Supplier } from './types';

export type Party = Customer | Supplier;
/** What a customer owes the shop, or the shop owes a supplier. Below zero it is money held in advance. */
export const balanceOf = (party?: Party | null) => asNumber(party?.outstandingBalance ?? party?.balance);

/** "Owes ₹2,300" for a customer, "You owe ₹2,300" for a supplier. Empty when the account is settled. */
export function balanceText(kind: PartyKind, party: Party) {
  const balance = balanceOf(party);
  if (!balance) return '';
  if (balance < 0) return `${formatCurrency(-balance)} in advance`;
  return kind === 'customer' ? `Owes ${formatCurrency(balance)}` : `You owe ${formatCurrency(balance)}`;
}

/** The words on each side differ: a customer is billed and pays, a supplier bills and is paid. */
export const PARTY = {
  customer: {
    list: '/customers',
    plural: 'Customers',
    bills: 'Sales',
    newBill: 'New sale',
    newBillHref: (id: string) => `/sales/new?customerId=${id}`,
    pay: 'Record receipt',
    paid: 'Received',
    owing: 'Owes you',
    entry: { SALE: 'Invoice', PURCHASE: 'Bill', RECEIPT: 'Payment received', PAYMENT: 'Refund', ADJUSTMENT: 'Adjustment' },
  },
  supplier: {
    list: '/suppliers',
    plural: 'Suppliers',
    bills: 'Purchases',
    newBill: 'New purchase',
    newBillHref: (id: string) => `/purchases/new?supplierId=${id}`,
    pay: 'Record payment',
    paid: 'Paid',
    owing: 'You owe',
    entry: { SALE: 'Invoice', PURCHASE: 'Bill', RECEIPT: 'Refund', PAYMENT: 'Payment made', ADJUSTMENT: 'Adjustment' },
  },
} as const;

/** What a statement line was. The API adds plain notes such as "receipt entry" when nobody wrote any. */
export function entryText(kind: PartyKind, entry: Statement['entries'][number]) {
  const note = entry.type === 'SALE' || entry.type === 'PURCHASE' || /^\w+ entry$/.test(entry.description) ? '' : entry.description;
  return [PARTY[kind].entry[entry.type], note].filter(Boolean).join(' · ');
}

const signed = (amount: number) => (amount < 0 ? `${formatCurrency(-amount)} in advance` : formatCurrency(amount));

/** The same statement as a PDF. It is loaded when the file is made, so a list can offer it for every row. */
export const statementPdf = (kind: PartyKind, party: Party, shop: Shop | null, period: Period, load: () => Promise<Statement>): PdfSource => ({
  filename: `${party.name} statement`,
  create: async (pdf) => {
    const statement = await load();
    return pdf.createTablePdf({
      title: 'Account statement',
      subtitle: describePeriod(period),
      shop,
      party,
      headers: ['Date', 'Particulars', 'Number', 'Billed', PARTY[kind].paid, 'Balance'],
      rows: statement.entries.map((entry) => [
        formatDate(entry.date),
        entryText(kind, entry),
        entry.reference,
        entry.debit ? formatCurrency(entry.debit) : '',
        entry.credit ? formatCurrency(entry.credit) : '',
        signed(entry.balance),
      ]),
      summary: [
        ['Opening balance', signed(statement.openingBalance)],
        ['Billed', formatCurrency(statement.totalDebit)],
        [PARTY[kind].paid, formatCurrency(statement.totalCredit)],
        [`Balance on ${formatDate(period.to || today())}`, signed(statement.closingBalance)],
      ],
    });
  },
});
export function statementMessage(party: Party, shop: Shop | null) {
  const name = shop?.name || 'Power Point Electricals';
  return {
    phone: party.phone,
    email: party.email,
    subject: `Account statement from ${name}`,
    message: `Hello ${party.name}, here is your account statement. Thank you, ${name}.`,
  };
}

/** For spreadsheets: plain numbers and dates, one line per entry. */
export const statementRows = (kind: PartyKind, statement: Statement): CsvCell[][] => [
  ['Date', 'Particulars', 'Number', 'Billed', PARTY[kind].paid, 'Balance'],
  ['', 'Opening balance', '', '', '', statement.openingBalance],
  ...statement.entries.map((entry) => [toDateInput(entry.date), entryText(kind, entry), entry.reference, entry.debit || '', entry.credit || '', entry.balance]),
];

export const reminderText = (customer: Customer, shop: Shop | null) =>
  `Hello ${customer.name}, this is ${shop?.name || 'Power Point Electricals'}. Our records show an outstanding balance of ${formatCurrency(balanceOf(customer))}. Please let us know if you have already made the payment. Thank you.`;
export const canRemind = (customer: Customer) => balanceOf(customer) > 0 && isPhone(customer.phone);
