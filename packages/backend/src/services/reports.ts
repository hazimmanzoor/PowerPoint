import { Prisma, type PaymentMode } from "@prisma/client";
import { Decimal } from "decimal.js";
import { prisma } from "../db";
import { dateRange, endOfDay, startOfDay, startOfMonth } from "../utils/dates";
import { decimal, money, number, quantity, type Numeric } from "../utils/money";
import { isLowStock } from "../utils/stock";

const saleReportInclude = { customer: true, items: true } satisfies Prisma.SaleInclude;

async function salesFinancials(shopId: string, startDate?: Date, endDate?: Date) {
  const sales = await prisma.sale.findMany({
    where: { shopId, status: "COMPLETED", ...(dateRange(startDate, endDate) ? { invoiceDate: dateRange(startDate, endDate) } : {}) },
    include: saleReportInclude,
    orderBy: { invoiceDate: "asc" },
  });
  const totals = {
    count: sales.length,
    subtotal: new Decimal(0), discount: new Decimal(0), taxableAmount: new Decimal(0),
    cgstAmount: new Decimal(0), sgstAmount: new Decimal(0), igstAmount: new Decimal(0), totalGst: new Decimal(0),
    grandTotal: new Decimal(0), paidAmount: new Decimal(0), balanceAmount: new Decimal(0), cogs: new Decimal(0),
  };
  for (const sale of sales) {
    totals.subtotal = totals.subtotal.plus(sale.subtotal);
    totals.discount = totals.discount.plus(sale.discount);
    totals.taxableAmount = totals.taxableAmount.plus(sale.taxableAmount);
    totals.cgstAmount = totals.cgstAmount.plus(sale.cgstAmount);
    totals.sgstAmount = totals.sgstAmount.plus(sale.sgstAmount);
    totals.igstAmount = totals.igstAmount.plus(sale.igstAmount);
    totals.totalGst = totals.totalGst.plus(sale.totalGst);
    totals.grandTotal = totals.grandTotal.plus(sale.grandTotal);
    totals.paidAmount = totals.paidAmount.plus(sale.paidAmount);
    totals.balanceAmount = totals.balanceAmount.plus(sale.balanceAmount);
    for (const line of sale.items) totals.cogs = totals.cogs.plus(decimal(line.quantity).times(line.purchasePrice));
  }
  return { sales, totals };
}

async function dashboardSalesFinancials(shopId: string, startDate?: Date, endDate?: Date) {
  const sales = await prisma.sale.findMany({
    where: { shopId, status: "COMPLETED", ...(dateRange(startDate, endDate) ? { invoiceDate: dateRange(startDate, endDate) } : {}) },
    select: {
      invoiceDate: true, subtotal: true, discount: true, taxableAmount: true, cgstAmount: true, sgstAmount: true,
      igstAmount: true, totalGst: true, grandTotal: true, paidAmount: true, balanceAmount: true,
      items: { select: { quantity: true, purchasePrice: true } },
    },
    orderBy: { invoiceDate: "asc" },
  });
  const totals = {
    count: sales.length,
    subtotal: new Decimal(0), discount: new Decimal(0), taxableAmount: new Decimal(0),
    cgstAmount: new Decimal(0), sgstAmount: new Decimal(0), igstAmount: new Decimal(0), totalGst: new Decimal(0),
    grandTotal: new Decimal(0), paidAmount: new Decimal(0), balanceAmount: new Decimal(0), cogs: new Decimal(0),
  };
  for (const sale of sales) {
    totals.subtotal = totals.subtotal.plus(sale.subtotal);
    totals.discount = totals.discount.plus(sale.discount);
    totals.taxableAmount = totals.taxableAmount.plus(sale.taxableAmount);
    totals.cgstAmount = totals.cgstAmount.plus(sale.cgstAmount);
    totals.sgstAmount = totals.sgstAmount.plus(sale.sgstAmount);
    totals.igstAmount = totals.igstAmount.plus(sale.igstAmount);
    totals.totalGst = totals.totalGst.plus(sale.totalGst);
    totals.grandTotal = totals.grandTotal.plus(sale.grandTotal);
    totals.paidAmount = totals.paidAmount.plus(sale.paidAmount);
    totals.balanceAmount = totals.balanceAmount.plus(sale.balanceAmount);
    for (const line of sale.items) totals.cogs = totals.cogs.plus(decimal(line.quantity).times(line.purchasePrice));
  }
  return { sales, totals };
}

function roundedTotals<T extends Record<string, Decimal | number>>(totals: T): Record<string, Decimal | number> {
  return Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, value instanceof Decimal ? money(value) : value]));
}

type RevenueSeriesSale = {
  invoiceDate: Date;
  grandTotal: Numeric;
  taxableAmount: Numeric;
  items: Array<{ quantity: Numeric; purchasePrice: Numeric }>;
};

function dailyRevenueSeries(sales: RevenueSeriesSale[]) {
  const groups = new Map<string, { label: string; revenue: Decimal; profit: Decimal }>();
  for (const sale of sales) {
    const key = sale.invoiceDate.toISOString().slice(0, 10);
    const group = groups.get(key) ?? {
      label: sale.invoiceDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "UTC" }),
      revenue: new Decimal(0),
      profit: new Decimal(0),
    };
    const cogs = sale.items.reduce((total, line) => total.plus(decimal(line.quantity).times(line.purchasePrice)), new Decimal(0));
    group.revenue = group.revenue.plus(sale.grandTotal);
    group.profit = group.profit.plus(decimal(sale.taxableAmount).minus(cogs));
    groups.set(key, group);
  }
  return [...groups.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([date, group]) => ({
    date,
    label: group.label,
    revenue: money(group.revenue).toNumber(),
    profit: money(group.profit).toNumber(),
  }));
}

export async function dashboardReport(shopId: string, startDate?: Date, endDate?: Date, canSeeBillProfit = false) {
  const periodStart = startDate ?? startOfMonth();
  const periodEnd = endDate ?? startOfDay();
  const todayRange = dateRange(startOfDay(), startOfDay());
  const [{ totals, sales }, purchases, expenses, items, customers, suppliers, recentSales, recentPurchases, todayPurchases, today, month] = await Promise.all([
    dashboardSalesFinancials(shopId, periodStart, periodEnd),
    prisma.purchase.aggregate({ where: { shopId, status: "COMPLETED", billDate: dateRange(periodStart, periodEnd) }, _count: true, _sum: { grandTotal: true, balanceAmount: true } }),
    prisma.expense.aggregate({ where: { shopId, expenseDate: dateRange(periodStart, periodEnd) }, _count: true, _sum: { amount: true } }),
    prisma.item.findMany({ where: { shopId }, select: { id: true, name: true, sku: true, hsnCode: true, unit: true, stock: true, lowStockThreshold: true, purchasePrice: true, isActive: true } }),
    prisma.customer.aggregate({ where: { shopId }, _count: true, _sum: { balance: true } }),
    prisma.supplier.aggregate({ where: { shopId }, _count: true, _sum: { balance: true } }),
    prisma.sale.findMany({ where: { shopId }, include: { customer: { select: { id: true, name: true } }, items: { select: { taxableAmount: true, purchasePrice: true, quantity: true } } }, orderBy: { createdAt: "desc" }, take: 8 }),
    prisma.purchase.findMany({ where: { shopId }, include: { supplier: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" }, take: 8 }),
    prisma.purchase.aggregate({ where: { shopId, status: "COMPLETED", billDate: todayRange }, _count: true, _sum: { grandTotal: true } }),
    prisma.sale.aggregate({ where: { shopId, status: "COMPLETED", invoiceDate: todayRange }, _count: true, _sum: { grandTotal: true } }),
    prisma.sale.aggregate({ where: { shopId, status: "COMPLETED", invoiceDate: dateRange(startOfMonth(), startOfDay()) }, _sum: { grandTotal: true } }),
  ]);
  const purchaseTotal = decimal(purchases._sum.grandTotal ?? 0);
  const expenseTotal = decimal(expenses._sum.amount ?? 0);
  const grossProfit = totals.taxableAmount.minus(totals.cogs);
  const visibleRecentSales = recentSales.map(({ items: saleItems, ...sale }) => ({
    ...sale,
    ...(canSeeBillProfit ? { grossProfit: money(saleItems.reduce((sum, line) => sum.plus(decimal(line.taxableAmount).minus(decimal(line.purchasePrice).times(line.quantity))), new Decimal(0))) } : {}),
  }));
  const activeItems = items.filter((item) => item.isActive);
  const lowStockItems = activeItems.filter(isLowStock).sort((a, b) => decimal(a.stock).minus(b.stock).toNumber());
  return {
    period: { startDate: periodStart, endDate: periodEnd },
    sales: roundedTotals(totals),
    revenueSeries: dailyRevenueSeries(sales),
    purchases: { count: purchases._count, total: money(purchaseTotal), outstanding: money(purchases._sum.balanceAmount ?? 0) },
    expenses: { count: expenses._count, total: money(expenseTotal) },
    profit: { gross: money(grossProfit), net: money(grossProfit.minus(expenseTotal)) },
    todaySales: money(today._sum.grandTotal ?? 0),
    todaySalesCount: today._count,
    todayPurchases: money(todayPurchases._sum.grandTotal ?? 0),
    todayPurchasesCount: todayPurchases._count,
    monthSales: money(month._sum.grandTotal ?? 0),
    customers: customers._count,
    suppliers: suppliers._count,
    customerOutstanding: customers._sum.balance ?? 0,
    supplierOutstanding: suppliers._sum.balance ?? 0,
    inventory: {
      items: activeItems.length,
      // Stock of an item that is no longer sold is still worth something, as in the stock report.
      units: quantity(items.reduce((sum, item) => sum.plus(item.stock), new Decimal(0))),
      value: money(items.reduce((sum, item) => sum.plus(decimal(item.stock).times(item.purchasePrice)), new Decimal(0))),
      lowStockCount: lowStockItems.length,
    },
    lowStockItems: lowStockItems.slice(0, 10),
    recentSales: visibleRecentSales,
    recentPurchases,
  };
}

/** One line for each GST rate on an invoice, which is how GSTR-1 asks for it, with the tax exactly as it was billed. */
function taxByRate(lines: Array<{ gstRate: Numeric; taxableAmount: Numeric; cgstAmount: Numeric; sgstAmount: Numeric; igstAmount: Numeric }>) {
  const fields = ["taxableAmount", "cgstAmount", "sgstAmount", "igstAmount"] as const;
  const rates = new Map<number, Record<(typeof fields)[number], Decimal>>();
  for (const line of lines) {
    const rate = number(line.gstRate);
    const total = rates.get(rate);
    rates.set(rate, Object.fromEntries(fields.map((field) => [field, decimal(line[field]).plus(total?.[field] ?? 0)])) as Record<(typeof fields)[number], Decimal>);
  }
  return [...rates.entries()].sort(([a], [b]) => a - b).map(([gstRate, total]) => ({ gstRate, ...roundedTotals(total) }));
}

export async function gstr1Report(shopId: string, startDate?: Date, endDate?: Date) {
  const [{ sales, totals }, shop] = await Promise.all([
    salesFinancials(shopId, startDate, endDate),
    prisma.shop.findUnique({ where: { id: shopId }, select: { state: true, stateCode: true } }),
  ]);
  const invoices = sales.map((sale) => ({
    id: sale.id,
    invoiceNumber: sale.invoiceNumber,
    invoiceDate: sale.invoiceDate,
    customerId: sale.customerId,
    customerName: sale.customer?.name ?? sale.customerName ?? "Walk-in customer",
    gstin: sale.customer?.gstin ?? null,
    // Over the counter, the goods are supplied where the shop is.
    placeOfSupply: sale.customer?.stateCode ?? sale.customer?.state ?? (sale.gstType === "INTRA" ? shop?.stateCode ?? shop?.state : null) ?? null,
    gstType: sale.gstType,
    taxableAmount: sale.taxableAmount,
    cgstAmount: sale.cgstAmount,
    sgstAmount: sale.sgstAmount,
    igstAmount: sale.igstAmount,
    totalGst: sale.totalGst,
    grandTotal: sale.grandTotal,
    rates: taxByRate(sale.items),
    items: sale.items.map((line) => ({ hsnCode: line.hsnCode, description: line.itemName, quantity: line.quantity, unit: line.unit, rate: line.rate, gstRate: line.gstRate, taxableAmount: line.taxableAmount })),
  }));
  return {
    period: { startDate: startDate ?? null, endDate: endDate ?? null },
    summary: roundedTotals(totals),
    b2b: invoices.filter((invoice) => Boolean(invoice.gstin)),
    b2c: invoices.filter((invoice) => !invoice.gstin),
  };
}

export async function gstr3bReport(shopId: string, startDate?: Date, endDate?: Date) {
  const [{ totals: outward }, purchases] = await Promise.all([
    salesFinancials(shopId, startDate, endDate),
    prisma.purchase.findMany({ where: { shopId, status: "COMPLETED", ...(dateRange(startDate, endDate) ? { billDate: dateRange(startDate, endDate) } : {}) } }),
  ]);
  const inputTax = purchases.reduce((totals, purchase) => ({
    taxableAmount: totals.taxableAmount.plus(purchase.taxableAmount),
    cgstAmount: totals.cgstAmount.plus(purchase.cgstAmount),
    sgstAmount: totals.sgstAmount.plus(purchase.sgstAmount),
    igstAmount: totals.igstAmount.plus(purchase.igstAmount),
    totalGst: totals.totalGst.plus(purchase.totalGst),
  }), { taxableAmount: new Decimal(0), cgstAmount: new Decimal(0), sgstAmount: new Decimal(0), igstAmount: new Decimal(0), totalGst: new Decimal(0) });
  return {
    period: { startDate: startDate ?? null, endDate: endDate ?? null },
    outwardSupplies: roundedTotals(outward),
    eligibleInputTaxCredit: roundedTotals({ ...inputTax, count: purchases.length }),
    netTaxLiability: {
      cgstAmount: money(outward.cgstAmount.minus(inputTax.cgstAmount)),
      sgstAmount: money(outward.sgstAmount.minus(inputTax.sgstAmount)),
      igstAmount: money(outward.igstAmount.minus(inputTax.igstAmount)),
      totalGst: money(outward.totalGst.minus(inputTax.totalGst)),
    },
    note: "This is a management summary, not a filed GST return. Verify eligibility and adjustments before filing.",
  };
}

export async function stockReport(shopId: string, startDate?: Date, endDate?: Date) {
  // Worked back from today's stock, so bills from before the period don't matter.
  const since = startDate ? { gte: startDate } : undefined;
  const [items, sales, purchases] = await Promise.all([
    prisma.item.findMany({ where: { shopId }, orderBy: { name: "asc" } }),
    prisma.sale.findMany({
      where: { shopId, status: "COMPLETED", ...(since ? { invoiceDate: since } : {}) },
      select: { invoiceDate: true, items: { select: { itemId: true, quantity: true } } },
    }),
    prisma.purchase.findMany({
      where: { shopId, status: "COMPLETED", ...(since ? { billDate: since } : {}) },
      select: { billDate: true, items: { select: { itemId: true, quantity: true } } },
    }),
  ]);
  const periodEnd = endOfDay(endDate ?? startOfDay());
  const movementTotals = new Map<string, { stockIn: Decimal; stockOut: Decimal; afterPeriod: Decimal }>();
  const addMovement = (itemId: string | null, date: Date, quantity: Decimal, direction: "IN" | "OUT") => {
    if (!itemId) return;
    const totals = movementTotals.get(itemId) ?? { stockIn: new Decimal(0), stockOut: new Decimal(0), afterPeriod: new Decimal(0) };
    if (date > periodEnd) totals.afterPeriod = direction === "IN" ? totals.afterPeriod.plus(quantity) : totals.afterPeriod.minus(quantity);
    else if (!startDate || date >= startDate) {
      if (direction === "IN") totals.stockIn = totals.stockIn.plus(quantity);
      else totals.stockOut = totals.stockOut.plus(quantity);
    }
    movementTotals.set(itemId, totals);
  };
  for (const document of purchases) for (const line of document.items) addMovement(line.itemId, document.billDate, decimal(line.quantity), "IN");
  for (const document of sales) for (const line of document.items) addMovement(line.itemId, document.invoiceDate, decimal(line.quantity), "OUT");
  const valued = items.map((item) => {
    const movement = movementTotals.get(item.id) ?? { stockIn: new Decimal(0), stockOut: new Decimal(0), afterPeriod: new Decimal(0) };
    const closingStock = decimal(item.stock).minus(movement.afterPeriod);
    const openingStock = closingStock.minus(movement.stockIn).plus(movement.stockOut);
    return {
      ...item,
      openingStock: quantity(openingStock),
      stockIn: quantity(movement.stockIn),
      stockOut: quantity(movement.stockOut),
      closingStock: quantity(closingStock),
      stockValue: money(closingStock.times(item.purchasePrice)),
      retailValue: money(closingStock.times(item.sellingPrice)),
      lowStock: item.isActive && isLowStock(item),
    };
  });
  return {
    period: { startDate: startDate ?? null, endDate: endDate ?? null },
    basis: "Opening/closing quantities are reconstructed from current stock and retained completed sale/purchase lines. Manual adjustments, transfers, returns, and deleted historical documents are not represented; current item prices are used for valuation. Low-stock status is the current on-hand snapshot.",
    items: valued,
    totalItems: valued.length,
    totalUnits: quantity(valued.reduce((sum, item) => sum.plus(item.closingStock), new Decimal(0))),
    totalStockValue: money(valued.reduce((sum, item) => sum.plus(item.stockValue), new Decimal(0))),
    totalRetailValue: money(valued.reduce((sum, item) => sum.plus(item.retailValue), new Decimal(0))),
    lowStockCount: valued.filter((item) => item.lowStock).length,
  };
}

export async function profitLossReport(shopId: string, startDate?: Date, endDate?: Date) {
  const [{ totals }, expenses] = await Promise.all([
    salesFinancials(shopId, startDate, endDate),
    prisma.expense.findMany({ where: { shopId, ...(dateRange(startDate, endDate) ? { expenseDate: dateRange(startDate, endDate) } : {}) }, select: { category: true, amount: true } }),
  ]);
  const categories = new Map<string, Decimal>();
  for (const expense of expenses) categories.set(expense.category, (categories.get(expense.category) ?? new Decimal(0)).plus(expense.amount));
  const expenseItems = [...categories.entries()].map(([category, amount]) => ({ category, amount: money(amount) }));
  const expenseTotal = expenses.reduce((sum, expense) => sum.plus(expense.amount), new Decimal(0));
  const grossProfit = totals.taxableAmount.minus(totals.cogs);
  return {
    period: { startDate: startDate ?? null, endDate: endDate ?? null },
    revenue: { netSales: money(totals.taxableAmount), grossSales: money(totals.grandTotal), gstCollected: money(totals.totalGst), invoiceCount: totals.count },
    costOfGoodsSold: money(totals.cogs),
    grossProfit: money(grossProfit),
    operatingExpenses: { items: expenseItems, total: money(expenseTotal) },
    netProfit: money(grossProfit.minus(expenseTotal)),
    profitMarginPercent: totals.taxableAmount.gt(0) ? money(grossProfit.minus(expenseTotal).dividedBy(totals.taxableAmount).times(100)) : 0,
  };
}

const paymentParties = {
  customer: { select: { name: true } },
  supplier: { select: { name: true } },
  sale: { select: { customerName: true } },
} satisfies Prisma.PaymentInclude;

/** Who a payment came from or went to. A counter sale has no customer record, only perhaps a name on the bill. */
const partyOf = (payment: Prisma.PaymentGetPayload<{ include: typeof paymentParties }>) =>
  payment.customer?.name || payment.supplier?.name || payment.sale?.customerName || "Walk-in customer";

export async function cashBookReport(shopId: string, startDate?: Date, endDate?: Date, paymentMode?: PaymentMode) {
  const range = dateRange(startDate, endDate);
  const [payments, expenses] = await Promise.all([
    prisma.payment.findMany({
      where: {
        shopId,
        direction: { in: ["RECEIPT", "PAYMENT"] },
        paymentMode: { not: "ADJUSTMENT", ...(paymentMode ? { equals: paymentMode } : {}) },
        ...(range ? { paymentDate: range } : {}),
      },
      include: paymentParties,
      orderBy: { paymentDate: "asc" },
    }),
    prisma.expense.findMany({
      where: {
        shopId,
        paymentMode: { not: "ADJUSTMENT", ...(paymentMode ? { equals: paymentMode } : {}) },
        ...(range ? { expenseDate: range } : {}),
      },
      orderBy: { expenseDate: "asc" },
    }),
  ]);

  const entries = [
    ...payments.map((payment) => ({
      id: payment.id,
      date: payment.paymentDate,
      direction: payment.direction as "RECEIPT" | "PAYMENT",
      kind: "TRANSACTION" as const,
      paymentMode: payment.paymentMode,
      // Either side can do either: a supplier refunds the shop, and the shop refunds a customer.
      particulars: `${payment.direction === "RECEIPT" ? "Receipt from" : "Payment to"} ${partyOf(payment)}`,
      reference: payment.reference || payment.paymentNumber,
      amount: payment.amount,
    })),
    ...expenses.map((expense) => ({
      id: expense.id,
      date: expense.expenseDate,
      direction: "PAYMENT" as const,
      kind: "EXPENSE" as const,
      paymentMode: expense.paymentMode,
      particulars: expense.description || `${expense.category.replaceAll("_", " ")} expense`,
      reference: expense.reference || undefined,
      amount: expense.amount,
    })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime() || a.id.localeCompare(b.id));

  const totals = entries.reduce((result, entry) => {
    if (entry.direction === "RECEIPT") result.receipts = result.receipts.plus(entry.amount);
    else result.payments = result.payments.plus(entry.amount);
    return result;
  }, { receipts: new Decimal(0), payments: new Decimal(0) });

  let running = new Decimal(0);
  const ledger = entries.map((entry) => {
    running = entry.direction === "RECEIPT" ? running.plus(entry.amount) : running.minus(entry.amount);
    return { ...entry, amount: money(entry.amount), movementBalance: money(running) };
  });

  return {
    period: { startDate: startDate ?? null, endDate: endDate ?? null },
    basis: "Recorded cash and non-cash receipts/payments and expenses; unpaid invoices are excluded. Movement balance starts at zero because no opening cash/bank balance is configured.",
    entries: ledger,
    totals: {
      receipts: money(totals.receipts),
      payments: money(totals.payments),
      netMovement: money(totals.receipts.minus(totals.payments)),
      count: ledger.length,
    },
  };
}

type AnalyticsDocument = {
  partyId: string;
  partyName: string;
  grandTotal: number;
  taxableAmount: number;
  totalGst: number;
  paidAmount: number;
  balanceAmount: number;
  items: Array<{ itemId: string | null; itemName: string; quantity: number; totalAmount: number }>;
};

function aggregateTradeDocuments(documents: AnalyticsDocument[]) {
  const totals = { documents: documents.length, value: new Decimal(0), taxable: new Decimal(0), tax: new Decimal(0), paid: new Decimal(0), outstanding: new Decimal(0) };
  const parties = new Map<string, { name: string; documents: number; value: Decimal; outstanding: Decimal }>();
  const items = new Map<string, { name: string; quantity: Decimal; value: Decimal }>();
  for (const doc of documents) {
    totals.value = totals.value.plus(doc.grandTotal);
    totals.taxable = totals.taxable.plus(doc.taxableAmount);
    totals.tax = totals.tax.plus(doc.totalGst);
    totals.paid = totals.paid.plus(doc.paidAmount);
    totals.outstanding = totals.outstanding.plus(doc.balanceAmount);
    const party = parties.get(doc.partyId) ?? { name: doc.partyName, documents: 0, value: new Decimal(0), outstanding: new Decimal(0) };
    party.documents += 1;
    party.value = party.value.plus(doc.grandTotal);
    party.outstanding = party.outstanding.plus(doc.balanceAmount);
    parties.set(doc.partyId, party);
    for (const line of doc.items) {
      const key = line.itemId ?? `custom:${line.itemName}`;
      const item = items.get(key) ?? { name: line.itemName, quantity: new Decimal(0), value: new Decimal(0) };
      item.quantity = item.quantity.plus(line.quantity);
      item.value = item.value.plus(line.totalAmount);
      items.set(key, item);
    }
  }
  return {
    totals: Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, value instanceof Decimal ? money(value).toNumber() : value])),
    parties: [...parties.values()].map((party) => ({ name: party.name, documents: party.documents, value: money(party.value).toNumber(), outstanding: money(party.outstanding).toNumber() })).sort((a, b) => b.value - a.value).slice(0, 20),
    items: [...items.values()].map((item) => ({ name: item.name, quantity: quantity(item.quantity).toNumber(), value: money(item.value).toNumber() })).sort((a, b) => b.value - a.value).slice(0, 20),
  };
}

export async function salesPurchaseAnalytics(shopId: string, startDate?: Date, endDate?: Date) {
  const range = dateRange(startDate, endDate);
  const [sales, purchases] = await Promise.all([
    prisma.sale.findMany({
      where: { shopId, status: "COMPLETED", ...(range ? { invoiceDate: range } : {}) },
      select: {
        grandTotal: true, taxableAmount: true, totalGst: true, paidAmount: true, balanceAmount: true,
        customerId: true, customerName: true, customer: { select: { name: true } },
        items: { select: { itemId: true, itemName: true, quantity: true, totalAmount: true } },
      },
      orderBy: { invoiceDate: "asc" },
    }),
    prisma.purchase.findMany({
      where: { shopId, status: "COMPLETED", ...(range ? { billDate: range } : {}) },
      select: {
        grandTotal: true, taxableAmount: true, totalGst: true, paidAmount: true, balanceAmount: true,
        supplierId: true, supplier: { select: { name: true } },
        items: { select: { itemId: true, itemName: true, quantity: true, totalAmount: true } },
      },
      orderBy: { billDate: "asc" },
    }),
  ]);
  const saleDocs: AnalyticsDocument[] = sales.map((doc) => ({
    partyId: doc.customerId ?? `walk-in:${doc.customerName ?? "Walk-in customer"}`,
    partyName: doc.customer?.name ?? doc.customerName ?? "Walk-in customer",
    grandTotal: doc.grandTotal, taxableAmount: doc.taxableAmount, totalGst: doc.totalGst, paidAmount: doc.paidAmount, balanceAmount: doc.balanceAmount, items: doc.items,
  }));
  const purchaseDocs: AnalyticsDocument[] = purchases.map((doc) => ({
    partyId: doc.supplierId, partyName: doc.supplier.name,
    grandTotal: doc.grandTotal, taxableAmount: doc.taxableAmount, totalGst: doc.totalGst, paidAmount: doc.paidAmount, balanceAmount: doc.balanceAmount, items: doc.items,
  }));
  return {
    period: { startDate: startDate ?? null, endDate: endDate ?? null },
    sales: aggregateTradeDocuments(saleDocs),
    purchases: aggregateTradeDocuments(purchaseDocs),
    basis: "Completed sales and purchases within the selected document-date range. Party and item tables show the top 20 by value. Item values sum stored line totals; order-level discounts are not allocated to individual items.",
  };
}

export async function dayBookReport(shopId: string, startDate?: Date, endDate?: Date) {
  const range = dateRange(startDate, endDate);
  const [sales, purchases, payments, expenses] = await Promise.all([
    prisma.sale.findMany({ where: { shopId, status: "COMPLETED", ...(range ? { invoiceDate: range } : {}) }, select: { id: true, invoiceNumber: true, invoiceDate: true, customerName: true, customer: { select: { name: true } }, grandTotal: true }, orderBy: { invoiceDate: "asc" } }),
    prisma.purchase.findMany({ where: { shopId, status: "COMPLETED", ...(range ? { billDate: range } : {}) }, select: { id: true, billNumber: true, billDate: true, supplier: { select: { name: true } }, grandTotal: true }, orderBy: { billDate: "asc" } }),
    prisma.payment.findMany({ where: { shopId, ...(range ? { paymentDate: range } : {}) }, include: paymentParties, orderBy: { paymentDate: "asc" } }),
    prisma.expense.findMany({ where: { shopId, ...(range ? { expenseDate: range } : {}) }, select: { id: true, expenseDate: true, category: true, description: true, vendor: true, amount: true, reference: true, paymentMode: true }, orderBy: { expenseDate: "asc" } }),
  ]);
  const entries = [
    ...sales.map((row) => ({ id: row.id, date: row.invoiceDate, type: "SALE" as const, reference: row.invoiceNumber, party: row.customer?.name || row.customerName || "Walk-in customer", paymentMode: null, amount: number(row.grandTotal) })),
    ...purchases.map((row) => ({ id: row.id, date: row.billDate, type: "PURCHASE" as const, reference: row.billNumber, party: row.supplier.name, paymentMode: null, amount: number(row.grandTotal) })),
    ...payments.map((row) => ({
      id: row.id, date: row.paymentDate,
      type: row.direction === "ADJUSTMENT" ? "ADJUSTMENT" as const : row.direction === "RECEIPT" ? "RECEIPT" as const : "PAYMENT" as const,
      reference: row.reference || row.paymentNumber,
      party: partyOf(row),
      paymentMode: row.paymentMode, amount: number(row.amount),
    })),
    ...expenses.map((row) => ({ id: row.id, date: row.expenseDate, type: "EXPENSE" as const, reference: row.reference || undefined, party: row.vendor || row.description || `${row.category.replaceAll("_", " ")} expense`, paymentMode: row.paymentMode, amount: number(row.amount) })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime() || a.id.localeCompare(b.id));
  const totals = entries.reduce((result, row) => {
    if (row.type === "SALE") result.sales = result.sales.plus(row.amount);
    if (row.type === "PURCHASE") result.purchases = result.purchases.plus(row.amount);
    if (row.type === "RECEIPT") result.receipts = result.receipts.plus(row.amount);
    if (row.type === "PAYMENT") result.payments = result.payments.plus(row.amount);
    if (row.type === "EXPENSE") result.expenses = result.expenses.plus(row.amount);
    if (row.type === "ADJUSTMENT") result.adjustments = result.adjustments.plus(row.amount);
    return result;
  }, { sales: new Decimal(0), purchases: new Decimal(0), receipts: new Decimal(0), payments: new Decimal(0), expenses: new Decimal(0), adjustments: new Decimal(0) });
  return {
    period: { startDate: startDate ?? null, endDate: endDate ?? null },
    basis: "Chronological operational register of completed invoices/bills and recorded payment/expense events. Invoice totals and their later payments are shown as separate events; do not add the rows as cash movement.",
    entries,
    totals: Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, money(value).toNumber()])),
  };
}

export async function stockMovementReport(shopId: string, startDate?: Date, endDate?: Date, search?: string) {
  const range = dateRange(startDate, endDate);
  const needle = search?.trim().toLocaleLowerCase();
  const [sales, purchases] = await Promise.all([
    prisma.sale.findMany({
      where: { shopId, status: "COMPLETED", ...(range ? { invoiceDate: range } : {}) },
      select: { id: true, invoiceNumber: true, invoiceDate: true, customerName: true, customerPhone: true, customer: { select: { name: true, phone: true, gstin: true } }, items: { select: { itemId: true, itemName: true, description: true, hsnCode: true, unit: true, quantity: true, item: { select: { sku: true, barcode: true, brand: true, category: true } } } } },
      orderBy: { invoiceDate: "asc" },
    }),
    prisma.purchase.findMany({
      where: { shopId, status: "COMPLETED", ...(range ? { billDate: range } : {}) },
      select: { id: true, billNumber: true, billDate: true, supplier: { select: { name: true, phone: true, gstin: true } }, items: { select: { itemId: true, itemName: true, hsnCode: true, unit: true, quantity: true, item: { select: { sku: true, barcode: true, brand: true, category: true } } } } },
      orderBy: { billDate: "asc" },
    }),
  ]);
  const entries = [
    ...purchases.flatMap((doc) => doc.items.map((line, index) => ({
      id: `${doc.id}:${line.itemId}:${index}`, date: doc.billDate, direction: "IN" as const, source: "PURCHASE" as const,
      reference: doc.billNumber, party: doc.supplier.name, partyPhone: doc.supplier.phone, partyGstin: doc.supplier.gstin, itemId: line.itemId, itemName: line.itemName, description: line.hsnCode,
      sku: line.item?.sku ?? null, barcode: line.item?.barcode ?? null, brand: line.item?.brand ?? null, category: line.item?.category ?? null, unit: line.unit, quantity: number(line.quantity),
    }))),
    ...sales.flatMap((doc) => doc.items.map((line, index) => ({ line, index })).filter(({ line }) => line.itemId).map(({ line, index }) => ({
      id: `${doc.id}:${line.itemId}:${index}`, date: doc.invoiceDate, direction: "OUT" as const, source: "SALE" as const,
      reference: doc.invoiceNumber, party: doc.customer?.name || doc.customerName || "Walk-in customer", partyPhone: doc.customer?.phone || doc.customerPhone, partyGstin: doc.customer?.gstin, itemId: line.itemId!, itemName: line.itemName, description: line.description || line.hsnCode,
      sku: line.item?.sku ?? null, barcode: line.item?.barcode ?? null, brand: line.item?.brand ?? null, category: line.item?.category ?? null, unit: line.unit, quantity: number(line.quantity),
    }))),
  ].filter((entry) => !needle || [entry.itemName, entry.description, entry.sku, entry.barcode, entry.brand, entry.category, entry.reference, entry.party, entry.partyPhone, entry.partyGstin].some((value) => value?.toLocaleLowerCase().includes(needle)) || (Number.isFinite(Number(needle)) && entry.quantity === Number(needle)))
    .sort((a, b) => a.date.getTime() - b.date.getTime() || a.id.localeCompare(b.id));
  const totals = entries.reduce((result, entry) => {
    if (entry.direction === "IN") result.stockIn = result.stockIn.plus(entry.quantity);
    else result.stockOut = result.stockOut.plus(entry.quantity);
    return result;
  }, { stockIn: new Decimal(0), stockOut: new Decimal(0) });
  return {
    period: { startDate: startDate ?? null, endDate: endDate ?? null },
    basis: "Completed purchase bills add stock and completed sales remove stock. Cancelled/draft documents and custom sale lines without an inventory item are excluded. Manual adjustments, transfers, opening stock, returns, and historical on-hand balances are not recorded by the current data model and are therefore not represented.",
    entries,
    totals: { stockIn: quantity(totals.stockIn), stockOut: quantity(totals.stockOut), netMovement: quantity(totals.stockIn.minus(totals.stockOut)), count: entries.length },
  };
}
