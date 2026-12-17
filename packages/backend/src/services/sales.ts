import { Prisma } from "@prisma/client";
import { Decimal } from "decimal.js";
import { runTransaction } from "../db";
import type { z } from "zod";
import type { saleCreateSchema, saleUpdateSchema } from "../validations/sale";
import { AppError } from "../utils/errors";
import { calculateInvoice, type InvoiceLineInput } from "../utils/gst";
import { decimal, money, number, paymentStatus } from "../utils/money";
import {
  applyStockDeltas,
  createLedgerPayment,
  getSaleOrThrow,
  invoiceTotalsForDatabase,
  lineStockDelta,
  loadInvoiceItems,
  mergeStockDeltas,
  nextDocumentNumber,
  resolvePaidAmount,
  saleInclude,
  shouldRoundOff,
  type Tx,
} from "./common";

export type SaleInput = z.infer<typeof saleCreateSchema>;
export type SaleUpdate = z.infer<typeof saleUpdateSchema>;

async function validateCustomer(tx: Tx, shopId: string, customerId: string | null | undefined) {
  if (!customerId) return null;
  const customer = await tx.customer.findFirst({ where: { id: customerId, shopId } });
  if (!customer) throw new AppError("Customer not found in this shop", 404, "CUSTOMER_NOT_FOUND");
  return customer;
}

function assertCreditLimit(customer: { name: string; balance: Decimal.Value; creditLimit: Decimal.Value } | null, projected: Decimal) {
  if (customer && decimal(customer.creditLimit).gt(0) && projected.gt(customer.creditLimit)) {
    throw new AppError(`Sale would exceed ${customer.name}'s credit limit of ${customer.creditLimit}`, 409, "CREDIT_LIMIT_EXCEEDED");
  }
}

function saleLineData(shopId: string, lines: ReturnType<typeof calculateInvoice>["lines"]) {
  return lines.map((line) => ({
    shopId,
    itemId: line.itemId,
    isCustom: line.isCustom,
    itemName: line.itemName,
    description: line.description,
    hsnCode: line.hsnCode,
    unit: line.unit as Prisma.SaleItemCreateWithoutSaleInput["unit"],
    quantity: number(line.quantity),
    rate: number(line.rate),
    discount: number(line.discount),
    gstRate: number(line.gstRate),
    purchasePrice: number(line.purchasePrice),
    taxableAmount: number(line.taxableAmount),
    cgstAmount: number(line.cgstAmount),
    sgstAmount: number(line.sgstAmount),
    igstAmount: number(line.igstAmount),
    totalAmount: number(line.totalAmount),
  }));
}

function existingLines(sale: Prisma.SaleGetPayload<{ include: typeof saleInclude }>): InvoiceLineInput[] {
  return sale.items.map<InvoiceLineInput>((line) => {
    if (line.isCustom || !line.itemId) {
      return {
        custom: true,
        name: line.itemName,
        description: line.description,
        hsnCode: line.hsnCode,
        unit: line.unit,
        quantity: line.quantity,
        rate: line.rate,
        discount: line.discount,
        gstRate: line.gstRate,
        purchasePrice: line.purchasePrice,
      };
    }
    return {
      itemId: line.itemId,
      quantity: line.quantity,
      rate: line.rate,
      discount: line.discount,
      gstRate: line.gstRate,
    };
  });
}

async function createSaleRecord(tx: Tx, shopId: string, userId: string, input: SaleInput) {
    const status = input.status ?? "COMPLETED";
    let customer = await validateCustomer(tx, shopId, input.customerId);
    if (!customer && !input.customerId && input.customerName?.trim()) {
      const name = input.customerName.trim();
      const phone = input.customerPhone?.trim() || null;
      customer = phone
        ? await tx.customer.findFirst({ where: { shopId, phone } })
        : await tx.customer.findFirst({ where: { shopId, name: { equals: name, mode: "insensitive" } } });
      if (!customer) customer = await tx.customer.create({ data: { shopId, name, phone } });
    }
    const customerId = customer?.id ?? input.customerId ?? null;
    const itemRecords = await loadInvoiceItems(tx, shopId, input.items);
    const totals = calculateInvoice(input.items, itemRecords, input.gstType, input.discount, await shouldRoundOff(tx, shopId));
    const { paidAmount, balanceAmount } = status === "DRAFT"
      ? { paidAmount: new Decimal(0), balanceAmount: totals.grandTotal }
      : resolvePaidAmount(totals.grandTotal, input.paymentType, input.paidAmount);
    if (status === "COMPLETED") assertCreditLimit(customer, decimal(customer?.balance).plus(balanceAmount));
    const document = await nextDocumentNumber(tx, shopId, "invoice", input.invoiceDate);

    const sale = await tx.sale.create({
      data: {
        shopId,
        customerId,
        customerName: customerId ? null : input.customerName ?? null,
        customerPhone: customerId ? null : input.customerPhone ?? null,
        createdById: userId,
        invoiceNumber: document.number,
        invoiceSequence: document.sequence,
        invoiceDate: input.invoiceDate,
        dueDate: input.dueDate ?? null,
        gstType: input.gstType,
        paymentType: input.paymentType,
        status,
        paymentMode: input.paymentMode ?? (status === "COMPLETED" && paidAmount.gt(0) ? "CASH" : null),
        ...invoiceTotalsForDatabase(totals),
        paidAmount: number(paidAmount),
        balanceAmount: number(balanceAmount),
        paymentStatus: status === "DRAFT" ? "UNPAID" : paymentStatus(totals.grandTotal, paidAmount),
        notes: input.notes ?? null,
        items: { create: saleLineData(shopId, totals.lines) },
      },
    });

    if (status === "COMPLETED") {
      await applyStockDeltas(tx, shopId, lineStockDelta(input.items, -1));
      if (customer) {
        await tx.customer.update({ where: { id: customer.id }, data: { balance: { increment: number(balanceAmount) } } });
      }
      if (paidAmount.gt(0)) {
        await createLedgerPayment(tx, {
          shopId,
          createdById: userId,
          partyType: "CUSTOMER",
          direction: "RECEIPT",
          customerId,
          saleId: sale.id,
          amount: paidAmount,
          paymentDate: input.invoiceDate,
          paymentMode: input.paymentMode ?? "CASH",
          notes: `Initial receipt for ${document.number}`,
        });
      }
    }
    return tx.sale.findUniqueOrThrow({ where: { id: sale.id }, include: saleInclude });
}

export async function createSale(shopId: string, userId: string, input: SaleInput, existingTx?: Tx) {
  if (existingTx) return createSaleRecord(existingTx, shopId, userId, input);
  return runTransaction((tx) => createSaleRecord(tx, shopId, userId, input));
}

export async function updateSale(shopId: string, userId: string, id: string, input: SaleUpdate) {
  return runTransaction(async (tx) => {
    const old = await getSaleOrThrow(tx, shopId, id);
    if (old.status === "CANCELLED") throw new AppError("A cancelled sale cannot be edited", 409, "SALE_CANCELLED");
    const nextStatus = input.status ?? old.status;
    if (old.status === "COMPLETED" && nextStatus === "DRAFT" && (decimal(old.paidAmount).gt(0) || old.payments.length > 0)) {
      throw new AppError("Remove or reverse all receipts before returning this sale to draft", 409, "DRAFT_WITH_PAYMENTS");
    }

    const customerId = input.customerId !== undefined ? input.customerId : old.customerId;
    if (customerId !== old.customerId && decimal(old.paidAmount).gt(0)) {
      throw new AppError("Customer cannot be changed after a receipt has been recorded", 409, "CUSTOMER_HAS_RECEIPTS");
    }
    const customer = await validateCustomer(tx, shopId, customerId);
    const customerName = customerId ? null : input.customerName !== undefined ? input.customerName : old.customerName;
    const customerPhone = customerId ? null : input.customerPhone !== undefined ? input.customerPhone : old.customerPhone;
    const lines = input.items ?? existingLines(old);
    // A completed bill keeps the cost it was sold at, so a later price change doesn't alter its profit.
    const soldAtCost = new Map(old.status === "COMPLETED" ? old.items.map((line) => [line.itemId, line.purchasePrice]) : []);
    const itemRecords = (await loadInvoiceItems(tx, shopId, lines))
      .map((item) => ({ ...item, purchasePrice: soldAtCost.get(item.id) ?? item.purchasePrice }));
    const totals = calculateInvoice(
      lines,
      itemRecords,
      input.gstType ?? old.gstType,
      money(input.discount ?? old.orderDiscount),
      await shouldRoundOff(tx, shopId),
    );
    const paymentType = input.paymentType ?? old.paymentType;
    let paidAmount = new Decimal(0);
    let balanceAmount = totals.grandTotal;
    if (nextStatus === "COMPLETED") {
      ({ paidAmount, balanceAmount } = resolvePaidAmount(
        totals.grandTotal,
        paymentType,
        old.status === "DRAFT" ? input.paidAmount : input.paidAmount ?? old.paidAmount,
        old.status === "DRAFT",
      ));
      if (customer) {
        const sameCustomerOutstanding = old.status === "COMPLETED" && old.customerId === customer.id
          ? decimal(old.balanceAmount)
          : new Decimal(0);
        assertCreditLimit(customer, decimal(customer.balance).minus(sameCustomerOutstanding).plus(balanceAmount));
      }
    }

    let stockDeltas = new Map<string, Decimal>();
    if (old.status === "COMPLETED" && nextStatus === "COMPLETED") {
      stockDeltas = mergeStockDeltas(lineStockDelta(existingLines(old), 1), lineStockDelta(lines, -1));
    } else if (old.status === "DRAFT" && nextStatus === "COMPLETED") {
      stockDeltas = lineStockDelta(lines, -1);
    } else if (old.status === "COMPLETED" && nextStatus === "DRAFT") {
      stockDeltas = lineStockDelta(existingLines(old), 1);
    }
    await applyStockDeltas(tx, shopId, stockDeltas);

    if (old.status === "COMPLETED" && old.customerId) {
      await tx.customer.update({ where: { id: old.customerId }, data: { balance: { decrement: old.balanceAmount } } });
    }
    if (nextStatus === "COMPLETED" && customerId) {
      await tx.customer.update({ where: { id: customerId }, data: { balance: { increment: number(balanceAmount) } } });
    }

    await tx.saleItem.deleteMany({ where: { saleId: old.id, shopId } });
    await tx.saleItem.createMany({ data: saleLineData(shopId, totals.lines).map((line) => ({ ...line, saleId: old.id })) });
    await tx.sale.update({
      where: { id: old.id },
      data: {
        customerId,
        customerName,
        customerPhone,
        invoiceDate: input.invoiceDate ?? old.invoiceDate,
        dueDate: input.dueDate !== undefined ? input.dueDate : old.dueDate,
        gstType: input.gstType ?? old.gstType,
        paymentType,
        status: nextStatus,
        paymentMode: input.paymentMode !== undefined ? input.paymentMode : old.paymentMode,
        ...invoiceTotalsForDatabase(totals),
        paidAmount: number(paidAmount),
        balanceAmount: number(balanceAmount),
        paymentStatus: nextStatus === "DRAFT" ? "UNPAID" : paymentStatus(totals.grandTotal, paidAmount),
        notes: input.notes !== undefined ? input.notes : old.notes,
      },
    });

    if (nextStatus === "COMPLETED") {
      const previousPaid = old.status === "COMPLETED" ? decimal(old.paidAmount) : new Decimal(0);
      const paidDelta = paidAmount.minus(previousPaid);
      if (!paidDelta.isZero()) {
        await createLedgerPayment(tx, {
          shopId,
          createdById: userId,
          partyType: "CUSTOMER",
          direction: paidDelta.gt(0) ? "RECEIPT" : "PAYMENT",
          customerId,
          saleId: old.id,
          amount: paidDelta.abs(),
          paymentDate: input.invoiceDate ?? old.invoiceDate,
          paymentMode: input.paymentMode ?? old.paymentMode ?? "CASH",
          notes: old.status === "DRAFT" ? "Receipt on draft completion" : paidDelta.gt(0) ? "Additional receipt on invoice edit" : "Receipt reversal on invoice edit",
        });
      }
    }
    return tx.sale.findUniqueOrThrow({ where: { id: old.id }, include: saleInclude });
  });
}

export async function cancelSale(shopId: string, id: string) {
  return runTransaction(async (tx) => {
    const sale = await getSaleOrThrow(tx, shopId, id);
    if (sale.status === "CANCELLED") return sale;
    if (sale.status === "COMPLETED") {
      await applyStockDeltas(tx, shopId, lineStockDelta(existingLines(sale), 1));
      if (sale.customerId) {
        await tx.customer.update({ where: { id: sale.customerId }, data: { balance: { decrement: sale.balanceAmount } } });
      }
    }
    await tx.sale.update({ where: { id: sale.id }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    return tx.sale.findUniqueOrThrow({ where: { id: sale.id }, include: saleInclude });
  });
}
