import type { PartyType } from "@prisma/client";
import { Decimal } from "decimal.js";
import { prisma } from "../db";
import { endOfDay, startOfDay } from "../utils/dates";
import { AppError } from "../utils/errors";
import { decimal, money } from "../utils/money";

interface StatementEntry {
  /** The bill or payment behind this line. */
  id: string;
  date: Date;
  type: string;
  reference: string;
  description: string;
  debit: Decimal;
  credit: Decimal;
  balance?: Decimal;
}

function paymentEffect(partyType: PartyType, direction: string, amount: Decimal.Value): Decimal {
  const value = decimal(amount);
  if (direction === "ADJUSTMENT") return value;
  if (partyType === "CUSTOMER") return direction === "RECEIPT" ? value.negated() : value;
  return direction === "PAYMENT" ? value.negated() : value;
}

export async function partyStatement(
  shopId: string,
  partyType: PartyType,
  partyId: string,
  startDate = new Date(0),
  endDate = startOfDay(),
) {
  const until = endOfDay(endDate);
  const party = partyType === "CUSTOMER"
    ? await prisma.customer.findFirst({ where: { id: partyId, shopId } })
    : await prisma.supplier.findFirst({ where: { id: partyId, shopId } });
  if (!party) throw new AppError("Party not found", 404, "PARTY_NOT_FOUND");

  const [documents, payments] = partyType === "CUSTOMER"
    ? await Promise.all([
        prisma.sale.findMany({ where: { shopId, customerId: partyId, status: "COMPLETED", invoiceDate: { lte: until } }, orderBy: { invoiceDate: "asc" } }),
        prisma.payment.findMany({
          where: { shopId, customerId: partyId, paymentDate: { lte: until } },
          include: { sale: { select: { status: true } } },
          orderBy: { paymentDate: "asc" },
        }).then((entries) => entries.filter((payment) => !payment.saleId || payment.sale?.status === "COMPLETED")),
      ])
    : await Promise.all([
        prisma.purchase.findMany({ where: { shopId, supplierId: partyId, status: "COMPLETED", billDate: { lte: until } }, orderBy: { billDate: "asc" } }),
        prisma.payment.findMany({
          where: { shopId, supplierId: partyId, paymentDate: { lte: until } },
          include: { purchase: { select: { status: true } } },
          orderBy: { paymentDate: "asc" },
        }).then((entries) => entries.filter((payment) => !payment.purchaseId || payment.purchase?.status === "COMPLETED")),
      ]);

  let running = money(party.openingBalance);
  const entries: StatementEntry[] = [];
  for (const document of documents) {
    const isSale = partyType === "CUSTOMER";
    const date = "invoiceDate" in document ? document.invoiceDate : document.billDate;
    const reference = "invoiceNumber" in document ? document.invoiceNumber : document.billNumber;
    const amount = money(document.grandTotal);
    entries.push({
      id: document.id,
      date,
      type: isSale ? "SALE" : "PURCHASE",
      reference,
      description: isSale ? "Sales invoice" : "Purchase bill",
      debit: amount,
      credit: new Decimal(0),
    });
  }
  for (const payment of payments) {
    const effect = paymentEffect(partyType, payment.direction, payment.amount);
    entries.push({
      id: payment.id,
      date: payment.paymentDate,
      type: payment.direction,
      reference: payment.paymentNumber,
      description: payment.notes ?? `${payment.direction.toLowerCase()} entry`,
      debit: effect.gt(0) ? money(effect) : new Decimal(0),
      credit: effect.lt(0) ? money(effect.abs()) : new Decimal(0),
    });
  }
  entries.sort((a, b) => a.date.getTime() - b.date.getTime() || a.reference.localeCompare(b.reference));
  const periodEntries: StatementEntry[] = [];
  for (const entry of entries) {
    if (entry.date < startDate) {
      running = running.plus(entry.debit).minus(entry.credit);
    } else {
      running = running.plus(entry.debit).minus(entry.credit);
      periodEntries.push({ ...entry, balance: money(running) });
    }
  }
  const openingBalance = money(periodEntries.length
    ? running.minus(periodEntries.reduce((total, entry) => total.plus(entry.debit).minus(entry.credit), new Decimal(0)))
    : running);
  return {
    party,
    partyType,
    startDate,
    endDate,
    openingBalance,
    entries: periodEntries,
    closingBalance: money(running),
    totalDebit: money(periodEntries.reduce((total, entry) => total.plus(entry.debit), new Decimal(0))),
    totalCredit: money(periodEntries.reduce((total, entry) => total.plus(entry.credit), new Decimal(0))),
  };
}
