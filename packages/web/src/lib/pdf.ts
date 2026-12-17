import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import type { Customer, Payment, Purchase, Sale, Shop, Supplier } from './types';
import { amountInWords, asNumber, formatDate, formatNumber, paymentNumber, round, titleCase, transactionTotals } from './utils';
import { API_URL } from './api';

/*
 * A4 documents that match the sheets on screen. Every block is measured before it is drawn, so a long
 * address, footer or amount in words moves what follows instead of printing over it.
 */

type RGB = [number, number, number];
const INK: RGB = [20, 19, 17];
const SOFT: RGB = [78, 75, 69];
const MUTED: RGB = [116, 111, 103];
const RULE: RGB = [221, 217, 209];
const DANGER: RGB = [166, 38, 28];

const MARGIN = 40;
const TOP = 62;
const BOTTOM = 58;
const FALLBACK_LOGO = '/bill-logo.jpg';

/** The PDF viewer's own Helvetica keeps files small, but has no rupee or minus sign. */
const plain = (value: string) => value.replace(/₹\s*/g, 'Rs. ').replace(/−/g, '-');
const amount = (value?: number | null) =>
  new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(round(asNumber(value)));
const money = (value?: number | null) => `${asNumber(value) < 0 ? '-' : ''}Rs. ${amount(Math.abs(asNumber(value)))}`;
const modeLabel = (mode?: string | null) => (!mode ? '—' : mode === 'UPI' ? 'UPI' : titleCase(mode).replace(/ (\w)/g, (_, letter: string) => ` ${letter.toLowerCase()}`));
const shopNameOf = (shop?: Shop | null) => shop?.name?.trim() || 'Power Point Electricals';

const pageRight = (doc: jsPDF) => doc.internal.pageSize.getWidth() - MARGIN;
const pageBottom = (doc: jsPDF) => doc.internal.pageSize.getHeight() - BOTTOM;

interface TextStyle {
  size?: number;
  bold?: boolean;
  color?: RGB;
  leading?: number;
  align?: 'left' | 'right';
  /** Wraps inside this width. */
  width?: number;
  maxLines?: number;
}

function setStyle(doc: jsPDF, { size = 9, bold = false, color = INK }: TextStyle) {
  doc.setFont('helvetica', bold ? 'bold' : 'normal');
  doc.setFontSize(size);
  doc.setTextColor(...color);
}

function fit(doc: jsPDF, value: string, width: number) {
  if (doc.getTextWidth(value) <= width) return value;
  let text = value;
  while (text && doc.getTextWidth(`${text}…`) > width) text = text.slice(0, -1);
  return `${text.trimEnd()}…`;
}

/** Writes text with its first baseline at y and returns the baseline for whatever comes next. */
function write(doc: jsPDF, value: string, x: number, y: number, style: TextStyle = {}) {
  setStyle(doc, style);
  const { size = 9, leading = size * 1.42, align = 'left', width, maxLines = Infinity } = style;
  const text = plain(value);
  let lines = width ? (doc.splitTextToSize(text, width) as string[]) : [text];
  if (width && lines.length > maxLines) lines = [...lines.slice(0, maxLines - 1), fit(doc, lines.slice(maxLines - 1).join(' '), width)];
  lines.forEach((line, index) => doc.text(line, x, y + index * leading, { align }));
  return y + lines.length * leading;
}

const label = (doc: jsPDF, value: string, x: number, y: number) => write(doc, value.toUpperCase(), x, y, { size: 7, bold: true, color: MUTED, leading: 14 });

function rule(doc: jsPDF, y: number, from = MARGIN, to = pageRight(doc), color: RGB = RULE) {
  doc.setDrawColor(...color);
  doc.setLineWidth(0.6);
  doc.line(from, y, to, y);
}

/** Height of a block, found by drawing it on a page nobody sees. */
const heightOf = (draw: (doc: jsPDF, y: number) => number) => draw(new jsPDF({ unit: 'pt', format: 'a4' }), 0);

/** Starts a new page when the next block does not fit on this one. */
function room(doc: jsPDF, y: number, height: number) {
  if (y + height <= pageBottom(doc)) return y;
  doc.addPage();
  return TOP;
}

interface Picture {
  data: string;
  width: number;
  height: number;
}

function imageUrl(url: string) {
  if (/^(data:|blob:|https?:\/\/)/i.test(url)) return url;
  return new URL(url, `${typeof window === 'undefined' ? new URL(API_URL).origin : window.location.origin}/`).toString();
}

/** Loads any picture the browser can show and shrinks it to what paper needs. A slow or broken one is left out. */
async function loadPicture(url: string | undefined | null, pixels: number, timeoutMs = 2500): Promise<Picture | null> {
  if (!url?.trim() || typeof window === 'undefined') return null;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  let source = '';
  try {
    const response = await fetch(imageUrl(url.trim()), { signal: controller.signal });
    if (!response.ok) return null;
    source = URL.createObjectURL(await response.blob());
    const image = new Image();
    image.src = source;
    await image.decode();
    const scale = Math.min(1, pixels / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { data: canvas.toDataURL('image/jpeg', 0.92), width: canvas.width, height: canvas.height };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
    if (source) URL.revokeObjectURL(source);
  }
}

/** Centres a picture in a square without stretching it. */
function place(doc: jsPDF, picture: Picture, x: number, y: number, size: number) {
  const scale = size / Math.max(picture.width, picture.height);
  const width = picture.width * scale;
  const height = picture.height * scale;
  doc.addImage(picture.data, 'JPEG', x + (size - width) / 2, y + (size - height) / 2, width, height, undefined, 'FAST');
}

/** Shop details on the left, what this paper is on the right. Returns the line under both. */
async function letterhead(doc: jsPDF, shop: Shop | null | undefined, title: string, number: string, stamp?: string) {
  const right = pageRight(doc);
  const ownLogo = await loadPicture(shop?.logoUrl, 320);
  const logo = ownLogo || (await loadPicture(FALLBACK_LOGO, 320));
  if (logo && !ownLogo) {
    doc.setFillColor(10, 10, 10);
    doc.roundedRect(MARGIN, 36, 52, 52, 3, 3, 'F');
    place(doc, logo, MARGIN + 2, 38, 48);
  } else if (logo) {
    place(doc, logo, MARGIN, 36, 52);
  }

  const x = logo ? MARGIN + 66 : MARGIN;
  const titleWidth = 180;
  const width = right - titleWidth - 24 - x;
  let left = write(doc, shopNameOf(shop), x, 48, { size: 14, bold: true, width, leading: 17, maxLines: 3 });
  const details = [
    [shop?.address, shop?.city, [shop?.state, shop?.pincode].filter(Boolean).join(' ')].filter(Boolean).join(', '),
    [shop?.phone, shop?.email].filter(Boolean).join('  ·  '),
    [shop?.gstin && `GSTIN ${shop.gstin}`, shop?.pan && `PAN ${shop.pan}`].filter(Boolean).join('  ·  '),
  ].filter(Boolean);
  left -= 2;
  for (const detail of details) left = write(doc, detail, x, left, { size: 8.5, color: SOFT, width, leading: 12 });

  let side = write(doc, title, right, 51, { size: 20, align: 'right', width: titleWidth, leading: 24 });
  side = write(doc, number, right, side - 4, { size: 9.5, bold: true, align: 'right', width: titleWidth, leading: 13 });
  if (stamp) {
    setStyle(doc, { size: 8, bold: true, color: DANGER });
    const box = doc.getTextWidth(stamp.toUpperCase()) + 14;
    doc.setDrawColor(...DANGER);
    doc.setLineWidth(0.8);
    doc.roundedRect(right - box, side - 2, box, 16, 2, 2, 'S');
    doc.text(stamp.toUpperCase(), right - 7, side + 9, { align: 'right' });
    side += 24;
  }
  const bottom = Math.max(left, side, logo ? 100 : 0) + 6;
  rule(doc, bottom);
  return bottom;
}

/** Name and address of the customer or supplier. */
function partyBlock(doc: jsPDF, heading: string, name: string, party: Customer | Supplier | undefined, phone: string | undefined, y: number, width: number) {
  let next = label(doc, heading, MARGIN, y);
  next = write(doc, name, MARGIN, next + 1, { size: 11, bold: true, width, leading: 14 });
  const lines = [
    [party?.address, party?.city, [party?.state, party?.pincode].filter(Boolean).join(' ')].filter(Boolean).join(', '),
    phone || '',
    party?.gstin ? `GSTIN ${party.gstin}` : '',
    party?.pan ? `PAN ${party.pan}` : '',
  ].filter(Boolean);
  for (const line of lines) next = write(doc, line, MARGIN, next, { size: 8.5, color: SOFT, width, leading: 12 });
  return next;
}

/** Labelled values in two columns. */
function fieldGrid(doc: jsPDF, fields: Array<[string, string]>, x: number, y: number) {
  const column = (pageRight(doc) - x) / 2;
  let top = y;
  for (let index = 0; index < fields.length; index += 2) {
    const ends = fields.slice(index, index + 2).map(([name, value], side) => {
      const left = x + side * column;
      return write(doc, value, left, label(doc, name, left, top), { size: 9.5, width: column - 10, leading: 12.5 });
    });
    top = Math.max(...ends) + 9;
  }
  return top;
}

/** Text of any length under a small heading, carried over to new pages line by line. */
function flow(doc: jsPDF, heading: string, value: string, y: number) {
  const style: TextStyle = { size: 8.5, color: SOFT };
  setStyle(doc, style);
  const lines = doc.splitTextToSize(plain(value.trim()), pageRight(doc) - MARGIN) as string[];
  let next = label(doc, heading, MARGIN, room(doc, y, 14 + Math.min(3, lines.length) * 12));
  for (const line of lines) {
    next = room(doc, next, 12);
    next = write(doc, line, MARGIN, next, { ...style, leading: 12 });
  }
  return next + 12;
}

function signature(doc: jsPDF, shop: Shop | null | undefined, y: number, width: number) {
  const right = pageRight(doc);
  const line = write(doc, `For ${shopNameOf(shop)}`, right, y, { size: 8.5, color: SOFT, align: 'right', width, leading: 12 }) + 30;
  rule(doc, line, right - Math.min(width, 150), right, MUTED);
  return write(doc, 'Authorised signature', right, line + 13, { size: 8, color: MUTED, align: 'right' });
}

/** Page numbers everywhere, and from page two what the paper is. Runs last, once the pages are known. */
function finish(doc: jsPDF, shop: Shop | null | undefined, title: string, number: string, note: string) {
  const right = pageRight(doc);
  const height = doc.internal.pageSize.getHeight();
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    if (page > 1) {
      setStyle(doc, { size: 8.5, bold: true });
      doc.text(fit(doc, plain(shopNameOf(shop)), 280), MARGIN, 34);
      write(doc, [title, number].filter(Boolean).join('  ·  '), right, 34, { size: 8.5, color: MUTED, align: 'right' });
      rule(doc, 43);
    }
    rule(doc, height - 38);
    write(doc, note, MARGIN, height - 25, { size: 7.5, color: MUTED });
    write(doc, `Page ${page} of ${pages}`, right, height - 25, { size: 7.5, color: MUTED, align: 'right' });
  }
  return doc;
}

type CellAlign = 'left' | 'right';

function table(doc: jsPDF, startY: number, head: string[], body: string[][], aligns: CellAlign[], widths: Array<number | undefined>, size = 8.5) {
  const padding = size < 8.5 ? 4 : 5;
  autoTable(doc, {
    startY,
    margin: { left: MARGIN, right: MARGIN, top: TOP - 6, bottom: BOTTOM },
    head: [head.map((value, index) => ({ content: plain(value).toUpperCase(), styles: { halign: aligns[index] } }))],
    body: body.map((row) => row.map(plain)),
    theme: 'plain',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    styles: {
      font: 'helvetica',
      fontSize: size,
      textColor: INK,
      cellPadding: { top: padding + 1.5, bottom: padding + 1.5, left: padding, right: padding },
      lineColor: RULE,
      lineWidth: { bottom: 0.5 },
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: { fontSize: 6.8, fontStyle: 'bold', textColor: MUTED, lineColor: RULE, lineWidth: { bottom: 0.8 } },
    // The text lines up with the margins: no padding outside the first and last column.
    columnStyles: Object.fromEntries(head.map((_, index) => [index, { halign: aligns[index], ...(widths[index] ? { cellWidth: widths[index] } : {}) }])),
    didParseCell: ({ cell, column }) => {
      const padded = cell.styles.cellPadding;
      if (typeof padded !== 'object' || Array.isArray(padded)) return;
      if (column.index === 0) cell.styles.cellPadding = { ...padded, left: 0 };
      if (column.index === head.length - 1) cell.styles.cellPadding = { ...padded, right: 0 };
    },
  });
  return (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? startY;
}

const newDocument = (landscape = false) => new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'pt', format: 'a4', compress: true });
const stampFor = (status?: string) => (status === 'CANCELLED' ? 'Cancelled' : status === 'DRAFT' ? 'Draft' : undefined);

function bankRows(shop?: Shop | null): Array<[string, string]> {
  const rows: Array<[string, string | undefined]> = [
    ['Account name', shop?.bankAccountName],
    ['Account no.', shop?.bankAccountNumber],
    ['Bank', [shop?.bankName, shop?.bankBranch].filter(Boolean).join(', ')],
    ['IFSC', shop?.bankIfsc],
    ['UPI', shop?.upiId],
  ];
  return rows.filter((row): row is [string, string] => !!row[1]?.trim());
}

async function billPdf(bill: Sale | Purchase, shop: Shop | null | undefined, isSale: boolean): Promise<jsPDF> {
  const doc = newDocument();
  const right = pageRight(doc);
  const width = right - MARGIN;
  const sale = bill as Sale;
  const purchase = bill as Purchase;
  const totals = transactionTotals(bill);
  const title = isSale ? 'Tax invoice' : 'Purchase bill';
  const number = (isSale ? sale.invoiceNumber : purchase.billNumber) || '';
  const interState = bill.gstType === 'INTER_STATE';
  const qr = isSale ? await loadPicture(shop?.upiQrUrl, 640) : null;

  const headerBottom = await letterhead(doc, shop, title, number, stampFor(bill.status));
  const party = isSale ? sale.customer : purchase.supplier;
  const partyName = isSale ? sale.customer?.name || sale.customerName || 'Walk-in customer' : purchase.supplier?.name || 'Supplier';
  const detailsX = MARGIN + width * 0.56;
  const partyBottom = partyBlock(doc, isSale ? 'Billed to' : 'Bought from', partyName, party, party?.phone || (isSale ? sale.customerPhone : undefined), headerBottom + 20, width * 0.5);
  const fieldsBottom = fieldGrid(
    doc,
    [
      [isSale ? 'Invoice date' : 'Bill date', formatDate(bill.invoiceDate)],
      ['Due date', bill.dueDate ? formatDate(bill.dueDate) : '—'],
      ['Payment', bill.paymentType === 'CREDIT' ? 'On credit' : modeLabel(bill.paymentMode)],
      ['GST', round(totals.totalGst) === 0 ? 'No GST / zero rated' : interState ? 'IGST' : 'CGST + SGST'],
      ...(!isSale && purchase.supplierInvoiceNumber ? [['Supplier bill no.', purchase.supplierInvoiceNumber] as [string, string]] : []),
    ],
    detailsX,
    headerBottom + 20,
  );

  const discounted = totals.lines.some((line) => line.discount + line.allocatedDiscount > 0);
  const columns: Array<{ head: string; align: CellAlign; width?: number; cell: (line: (typeof totals.lines)[number]) => string }> = [
    { head: 'Item', align: 'left', cell: (line) => (line.description && line.description !== line.name ? `${line.name}\n${line.description}` : line.name) },
    { head: 'HSN', align: 'left', width: 50, cell: (line) => line.hsnCode || '—' },
    { head: 'Qty', align: 'right', width: 52, cell: (line) => `${formatNumber(line.quantity)} ${line.unit}` },
    { head: 'Rate', align: 'right', width: 64, cell: (line) => amount(line.rate) },
    ...(discounted ? [{ head: 'Discount', align: 'right' as const, width: 58, cell: (line: (typeof totals.lines)[number]) => amount(line.discount + line.allocatedDiscount) }] : []),
    { head: 'GST', align: 'right', width: 58, cell: (line) => `${amount(line.tax)}\n(${formatNumber(line.gstRate)}%)` },
    { head: 'Amount', align: 'right', width: 72, cell: (line) => amount(line.amount) },
  ];
  const tableBottom = table(
    doc,
    Math.max(partyBottom, fieldsBottom) + 8,
    columns.map((column) => column.head),
    totals.lines.map((line) => columns.map((column) => column.cell(line))),
    columns.map((column) => column.align),
    columns.map((column) => column.width),
  );

  const sumWidth = 208;
  const sumX = right - sumWidth;
  const leftWidth = width - sumWidth - 36;
  const sums: Array<[string, string]> = [
    ['Subtotal', money(totals.subTotal)],
    ...(totals.totalDiscount > 0 ? [['Discount', money(-totals.totalDiscount)] as [string, string]] : []),
    ['Taxable value', money(totals.taxableAmount)],
    ...((interState ? [['IGST', money(totals.igst)]] : [['CGST', money(totals.cgst)], ['SGST', money(totals.sgst)]]) as Array<[string, string]>),
    ...(round(totals.roundOff) !== 0 ? [['Round off', money(totals.roundOff)] as [string, string]] : []),
  ];
  const paid = asNumber(bill.paidAmount);
  const drawSums = (target: jsPDF, y: number) => {
    let next = y;
    const row = (name: string, value: string, strong = false) => {
      write(target, name, sumX, next, { size: strong ? 10 : 8.8, bold: strong, color: strong ? INK : SOFT });
      write(target, value, right, next, { size: strong ? 13 : 8.8, bold: strong, align: 'right' });
      next += strong ? 17 : 14.5;
    };
    sums.forEach(([name, value]) => row(name, value));
    rule(target, next - 5, sumX, right, INK);
    next += 11;
    row('Total', money(totals.grandTotal), true);
    if (bill.status === 'COMPLETED' && bill.balanceAmount !== undefined) {
      row(isSale ? 'Received' : 'Paid', money(paid));
      if (asNumber(bill.balanceAmount) > 0) row('Balance due', money(bill.balanceAmount));
    }
    return isSale ? signature(target, shop, next + 18, sumWidth) : next;
  };
  const drawLeft = (target: jsPDF, y: number) => {
    let next = write(target, amountInWords(totals.grandTotal), MARGIN, label(target, 'Amount in words', MARGIN, y), { size: 9.5, bold: true, width: leftWidth, leading: 13 });
    if (!isSale) return next;
    next = write(target, shop?.invoiceFooter?.trim() || 'Thank you for your business.', MARGIN, next + 5, { size: 8.5, color: SOFT, width: leftWidth, leading: 12 });
    const bank = bankRows(shop);
    const qrSize = qr ? 72 : 0;
    if (!bank.length && !qr) return next;
    const top = next + 14;
    let bankBottom = top;
    if (bank.length) {
      bankBottom = label(target, 'Bank details', MARGIN, top);
      const valueWidth = leftWidth - 64 - (qr ? qrSize + 16 : 0);
      for (const [name, value] of bank) {
        write(target, name, MARGIN, bankBottom, { size: 8, color: MUTED });
        bankBottom = write(target, value, MARGIN + 64, bankBottom, { size: 8, width: valueWidth, leading: 11 }) + 1.5;
      }
    }
    if (!qr) return bankBottom;
    const qrX = bank.length ? MARGIN + leftWidth - qrSize : MARGIN;
    label(target, 'Scan to pay', qrX, top);
    place(target, qr, qrX, top + 6, qrSize);
    return Math.max(bankBottom, top + 6 + qrSize + 8);
  };
  const blockHeight = Math.max(heightOf(drawSums), heightOf(drawLeft));
  const blockTop = room(doc, tableBottom + 24, blockHeight);
  let y = Math.max(drawSums(doc, blockTop), drawLeft(doc, blockTop)) + 18;
  if (bill.notes?.trim()) y = flow(doc, 'Notes', bill.notes, y);
  if (isSale && shop?.termsAndConditions?.trim()) flow(doc, 'Terms and conditions', shop.termsAndConditions, y);
  return finish(doc, shop, title, number, isSale ? 'Computer generated invoice' : 'Computer generated purchase bill');
}

export const createInvoicePdf = (sale: Sale, shop?: Shop | null) => billPdf(sale, shop, true);
export const createPurchasePdf = (purchase: Purchase, shop?: Shop | null) => billPdf(purchase, shop, false);

export async function createPaymentReceiptPdf(payment: Payment, shop?: Shop | null): Promise<jsPDF> {
  const doc = newDocument();
  const right = pageRight(doc);
  const width = right - MARGIN;
  const received = payment.type === 'RECEIVED';
  const adjustment = payment.paymentMode === 'ADJUSTMENT';
  const title = adjustment ? 'Balance adjustment' : received ? 'Receipt' : 'Payment voucher';
  const number = paymentNumber(payment);
  const party = payment.customer || payment.supplier;

  const headerBottom = await letterhead(doc, shop, title, number);
  const partyBottom = partyBlock(doc, adjustment ? 'Account' : received ? 'Received from' : 'Paid to', party?.name || 'Not linked to anyone', party, party?.phone, headerBottom + 20, width * 0.5);
  const fieldsBottom = fieldGrid(
    doc,
    [
      ['Date', formatDate(payment.paymentDate)],
      ['Payment mode', modeLabel(payment.paymentMode)],
      ['Reference', payment.reference || '—'],
      [received ? 'For invoice' : 'For bill', payment.sale?.invoiceNumber || payment.purchase?.billNumber || 'On account'],
    ],
    MARGIN + width * 0.56,
    headerBottom + 20,
  );
  let y = Math.max(partyBottom, fieldsBottom) + 8;
  rule(doc, y, MARGIN, right, INK);
  y += 28;
  write(doc, adjustment ? 'Adjustment' : received ? 'Amount received' : 'Amount paid', MARGIN, y, { size: 11, bold: true });
  write(doc, money(payment.amount), right, y + 2, { size: 18, bold: true, align: 'right' });
  y = write(doc, amountInWords(Math.abs(asNumber(payment.amount))), MARGIN, y + 18, { size: 9, color: SOFT, width: width * 0.6, leading: 13 }) + 6;
  rule(doc, y);
  y += 24;
  if (payment.notes?.trim()) y = flow(doc, 'Notes', payment.notes, y);
  signature(doc, shop, room(doc, y + 14, 70), 220);
  return finish(doc, shop, title, number, `Computer generated ${adjustment ? 'record' : received ? 'receipt' : 'voucher'}`);
}

export interface TablePdfOptions {
  title: string;
  subtitle?: string;
  shop?: Shop | null;
  /** Whose account it is, for a statement. */
  party?: Customer | Supplier;
  headers: string[];
  rows: Array<Array<string | number | null | undefined>>;
  summary?: Array<[string, string]>;
}

/** Reports and statements. Columns of figures are lined up on the right by themselves. */
export async function createTablePdf({ title, subtitle = '', shop, party, headers, rows, summary = [] }: TablePdfOptions): Promise<jsPDF> {
  const doc = newDocument(headers.length > 7);
  const right = pageRight(doc);
  const width = right - MARGIN;
  let y = (await letterhead(doc, shop, title, subtitle)) + 22;
  if (party) y = partyBlock(doc, 'Account of', party.name, party, party.phone, y, width) + 12;
  for (let index = 0; index < summary.length; index += 4) {
    const group = summary.slice(index, index + 4);
    const column = width / Math.min(4, summary.length);
    const ends = group.map(([name, value], position) => {
      const x = MARGIN + position * column;
      return write(doc, value, x, label(doc, name, x, y) + 1, { size: 11, bold: true, width: column - 10, leading: 14 });
    });
    y = Math.max(...ends) + 10;
  }
  const body = rows.map((row) => row.map((value) => String(value ?? '—')));
  const isFigure = (value: string) => /^[-−]?(₹|Rs\.)?\s?[\d,]+(\.\d+)?\s?(%|Dr|Cr)?$/.test(value);
  const aligns = headers.map((): CellAlign => 'left');
  for (let column = headers.length - 1; body.length && column >= 0; column -= 1) {
    const values = body.map((row) => row[column]).filter((value) => value && value !== '—');
    // A column with nothing in it follows its neighbour, as "Paid" does beside "Balance".
    if (values.length ? values.every(isFigure) : aligns[column + 1] === 'right') aligns[column] = 'right';
  }
  table(doc, summary.length ? y + 2 : y - 8, headers, body.length ? body : [headers.map((_, index) => (index ? '' : 'Nothing to show for these dates'))], aligns, [], 8);
  return finish(doc, shop, title, subtitle, 'Computer generated report');
}

/** A name every system accepts: "INV/2026/01" becomes "INV-2026-01.pdf". */
export function pdfFilename(name: string) {
  return `${name.replace(/[\\/:*?"<>|]+/g, '-').replace(/\.pdf$/i, '').trim() || 'document'}.pdf`;
}

export function downloadPdfDocument(doc: jsPDF, filename: string) {
  doc.save(pdfFilename(filename));
}
