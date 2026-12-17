import { Prisma } from "@prisma/client";
import { Decimal } from "decimal.js";
import type { z } from "zod";
import { runTransaction } from "../db";
import type { purchaseCreateSchema, purchaseUpdateSchema } from "../validations/purchase";
import { AppError } from "../utils/errors";
import { calculateInvoice, type InvoiceLineInput } from "../utils/gst";
import { decimal, money, number, paymentStatus } from "../utils/money";
import {
  applyStockDeltas,
  createLedgerPayment,
  getPurchaseOrThrow,
  invoiceTotalsForDatabase,
  lineStockDelta,
  loadInvoiceItems,
  mergeStockDeltas,
  nextDocumentNumber,
  purchaseInclude,
  resolvePaidAmount,
  shouldRoundOff,
  type Tx,
} from "./common";

export type PurchaseInput = z.infer<typeof purchaseCreateSchema>;
export type PurchaseUpdate = z.infer<typeof purchaseUpdateSchema>;

async function validateSupplier(tx: Tx, shopId: string, supplierId: string) {
  const supplier = await tx.supplier.findFirst({ where: { id: supplierId, shopId } });
  if (!supplier) throw new AppError("Supplier not found in this shop", 404, "SUPPLIER_NOT_FOUND");
  return supplier;
}

function purchaseLineData(shopId: string, lines: ReturnType<typeof calculateInvoice>["lines"]) {
  return lines.map((line) => ({
    shopId,
    itemId: line.itemId as string,
    itemName: line.itemName,
    hsnCode: line.hsnCode,
    unit: line.unit as Prisma.PurchaseItemCreateWithoutPurchaseInput["unit"],
    quantity: number(line.quantity),
    rate: number(line.rate),
    discount: number(line.discount),
    gstRate: number(line.gstRate),
    taxableAmount: number(line.taxableAmount),
    cgstAmount: number(line.cgstAmount),
    sgstAmount: number(line.sgstAmount),
    igstAmount: number(line.igstAmount),
    totalAmount: number(line.totalAmount),
  }));
}

function existingLines(purchase: Prisma.PurchaseGetPayload<{ include: typeof purchaseInclude }>): InvoiceLineInput[] {
  return purchase.items.map((line) => ({
    itemId: line.itemId,
    quantity: line.quantity,
    rate: line.rate,
    discount: line.discount,
    gstRate: line.gstRate,
  }));
}

async function createPurchaseRecord(tx: Tx, shopId: string, userId: string, input: PurchaseInput) {
    const status = input.status ?? "COMPLETED";
    const supplier = await validateSupplier(tx, shopId, input.supplierId);
    const itemRecords = await loadInvoiceItems(tx, shopId, input.items);
    const totals = calculateInvoice(input.items, itemRecords, input.gstType, input.discount, await shouldRoundOff(tx, shopId));
    const { paidAmount, balanceAmount } = status === "DRAFT"
      ? { paidAmount: new Decimal(0), balanceAmount: totals.grandTotal }
      : resolvePaidAmount(totals.grandTotal, input.paymentType, input.paidAmount);
    const document = await nextDocumentNumber(tx, shopId, "purchase");
    const billNumber = input.billNumber ?? document.number;

    const purchase = await tx.purchase.create({
      data: {
        shopId,
        supplierId: supplier.id,
        createdById: userId,
        billNumber,
        supplierBillNumber: input.supplierBillNumber ?? null,
        billSequence: document.sequence,
        billDate: input.billDate,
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
        items: { create: purchaseLineData(shopId, totals.lines) },
      },
    });
    if (status === "COMPLETED") {
      await applyStockDeltas(tx, shopId, lineStockDelta(input.items, 1));
      await tx.supplier.update({ where: { id: supplier.id }, data: { balance: { increment: number(balanceAmount) } } });
      if (paidAmount.gt(0)) {
        await createLedgerPayment(tx, {
          shopId,
          createdById: userId,
          partyType: "SUPPLIER",
          direction: "PAYMENT",
          supplierId: supplier.id,
          purchaseId: purchase.id,
          amount: paidAmount,
          paymentDate: input.billDate,
          paymentMode: input.paymentMode ?? "CASH",
          notes: `Initial payment for ${billNumber}`,
        });
      }
    }
    return tx.purchase.findUniqueOrThrow({ where: { id: purchase.id }, include: purchaseInclude });
}

export async function createPurchase(shopId: string, userId: string, input: PurchaseInput, existingTx?: Tx) {
  if (existingTx) return createPurchaseRecord(existingTx, shopId, userId, input);
  return runTransaction((tx) => createPurchaseRecord(tx, shopId, userId, input));
}

export async function updatePurchase(shopId: string, userId: string, id: string, input: PurchaseUpdate) {
  return runTransaction(async (tx) => {
    const old = await getPurchaseOrThrow(tx, shopId, id);
    if (old.status === "CANCELLED") throw new AppError("A cancelled purchase cannot be edited", 409, "PURCHASE_CANCELLED");
    const nextStatus = input.status ?? old.status;
    if (old.status === "COMPLETED" && nextStatus === "DRAFT" && (decimal(old.paidAmount).gt(0) || old.payments.length > 0)) {
      throw new AppError("Remove or reverse all payments before returning this purchase to draft", 409, "DRAFT_WITH_PAYMENTS");
    }

    const supplierId = input.supplierId ?? old.supplierId;
    if (supplierId !== old.supplierId && decimal(old.paidAmount).gt(0)) {
      throw new AppError("Supplier cannot be changed after a payment has been recorded", 409, "SUPPLIER_HAS_PAYMENTS");
    }
    const supplier = await validateSupplier(tx, shopId, supplierId);
    const lines = input.items ?? existingLines(old);
    const itemRecords = await loadInvoiceItems(tx, shopId, lines);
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
    }

    let stockDeltas = new Map<string, Decimal>();
    if (old.status === "COMPLETED" && nextStatus === "COMPLETED") {
      stockDeltas = mergeStockDeltas(lineStockDelta(existingLines(old), -1), lineStockDelta(lines, 1));
    } else if (old.status === "DRAFT" && nextStatus === "COMPLETED") {
      stockDeltas = lineStockDelta(lines, 1);
    } else if (old.status === "COMPLETED" && nextStatus === "DRAFT") {
      stockDeltas = lineStockDelta(existingLines(old), -1);
    }
    await applyStockDeltas(tx, shopId, stockDeltas);

    if (old.status === "COMPLETED") {
      await tx.supplier.update({ where: { id: old.supplierId }, data: { balance: { decrement: old.balanceAmount } } });
    }
    if (nextStatus === "COMPLETED") {
      await tx.supplier.update({ where: { id: supplierId }, data: { balance: { increment: number(balanceAmount) } } });
    }

    await tx.purchaseItem.deleteMany({ where: { purchaseId: old.id, shopId } });
    await tx.purchaseItem.createMany({
      data: purchaseLineData(shopId, totals.lines).map((line) => ({ ...line, purchaseId: old.id })),
    });
    await tx.purchase.update({
      where: { id: old.id },
      data: {
        supplierId,
        supplierBillNumber: input.supplierBillNumber !== undefined ? input.supplierBillNumber : old.supplierBillNumber,
        billNumber: input.billNumber ?? old.billNumber,
        billDate: input.billDate ?? old.billDate,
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
          partyType: "SUPPLIER",
          direction: paidDelta.gt(0) ? "PAYMENT" : "RECEIPT",
          supplierId,
          purchaseId: old.id,
          amount: paidDelta.abs(),
          paymentDate: input.billDate ?? old.billDate,
          paymentMode: input.paymentMode ?? old.paymentMode ?? "CASH",
          notes: old.status === "DRAFT" ? "Payment on draft completion" : paidDelta.gt(0) ? "Additional payment on bill edit" : "Payment reversal on bill edit",
        });
      }
    }
    return tx.purchase.findUniqueOrThrow({ where: { id: old.id }, include: purchaseInclude });
  });
}

export async function cancelPurchase(shopId: string, id: string) {
  return runTransaction(async (tx) => {
    const purchase = await getPurchaseOrThrow(tx, shopId, id);
    if (purchase.status === "CANCELLED") return purchase;
    if (purchase.status === "COMPLETED") {
      await applyStockDeltas(tx, shopId, lineStockDelta(existingLines(purchase), -1));
      await tx.supplier.update({ where: { id: purchase.supplierId }, data: { balance: { decrement: purchase.balanceAmount } } });
    }
    await tx.purchase.update({ where: { id: purchase.id }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    return tx.purchase.findUniqueOrThrow({ where: { id: purchase.id }, include: purchaseInclude });
  });
}
