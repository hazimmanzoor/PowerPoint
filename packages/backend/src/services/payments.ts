import type { PartyType, PaymentDirection, PaymentMode } from "@prisma/client";
import { Decimal } from "decimal.js";
import type { z } from "zod";
import { runTransaction } from "../db";
import type { paymentCreateSchema, paymentUpdateSchema } from "../validations/payment";
import { AppError } from "../utils/errors";
import { decimal, money, number, paymentStatus, toDatabase } from "../utils/money";
import { nextDocumentNumber, paymentInclude, type Tx } from "./common";

export type PaymentInput = z.infer<typeof paymentCreateSchema>;
export type PaymentUpdate = z.infer<typeof paymentUpdateSchema>;

interface EffectPayment {
  shopId: string;
  partyType: PartyType;
  direction: PaymentDirection;
  customerId?: string | null;
  supplierId?: string | null;
  saleId?: string | null;
  purchaseId?: string | null;
  amount: Decimal.Value;
}

async function resolvePayment(tx: Tx, shopId: string, input: {
  partyType: PartyType;
  customerId?: string | null;
  supplierId?: string | null;
  saleId?: string | null;
  purchaseId?: string | null;
  direction: PaymentDirection;
  amount: Decimal.Value;
}): Promise<EffectPayment> {
  let customerId = input.partyType === "CUSTOMER" ? input.customerId : null;
  let supplierId = input.partyType === "SUPPLIER" ? input.supplierId : null;
  if (input.saleId) {
    const sale = await tx.sale.findFirst({ where: { id: input.saleId, shopId } });
    if (!sale) throw new AppError("Sale not found in this shop", 404, "SALE_NOT_FOUND");
    if (sale.status !== "COMPLETED") throw new AppError("Payments can only be recorded against a completed sale", 409, "SALE_CANCELLED");
    if (customerId && sale.customerId !== customerId) throw new AppError("The sale belongs to a different customer", 422, "PARTY_MISMATCH");
    customerId = sale.customerId;
  }
  if (input.purchaseId) {
    const purchase = await tx.purchase.findFirst({ where: { id: input.purchaseId, shopId } });
    if (!purchase) throw new AppError("Purchase not found in this shop", 404, "PURCHASE_NOT_FOUND");
    if (purchase.status !== "COMPLETED") throw new AppError("Payments can only be recorded against a completed purchase", 409, "PURCHASE_CANCELLED");
    if (supplierId && purchase.supplierId !== supplierId) throw new AppError("The purchase belongs to a different supplier", 422, "PARTY_MISMATCH");
    supplierId = purchase.supplierId;
  }
  if (input.partyType === "CUSTOMER") {
    if (!customerId && !input.saleId) throw new AppError("A customer or sale is required", 422, "CUSTOMER_REQUIRED");
    if (customerId) {
      const customer = await tx.customer.findFirst({ where: { id: customerId, shopId } });
      if (!customer) throw new AppError("Customer not found in this shop", 404, "CUSTOMER_NOT_FOUND");
    }
  } else {
    if (!supplierId) throw new AppError("A supplier is required", 422, "SUPPLIER_REQUIRED");
    const supplier = await tx.supplier.findFirst({ where: { id: supplierId, shopId } });
    if (!supplier) throw new AppError("Supplier not found in this shop", 404, "SUPPLIER_NOT_FOUND");
  }
  return { ...input, shopId, customerId, supplierId };
}

async function applyEffect(tx: Tx, payment: EffectPayment, multiplier: 1 | -1): Promise<void> {
  const amount = money(payment.amount).times(multiplier);
  if (payment.partyType === "CUSTOMER") {
    if (!payment.customerId && !payment.saleId) throw new AppError("Customer is required", 422, "CUSTOMER_REQUIRED");
    if (payment.customerId) {
      const balanceDelta = payment.direction === "RECEIPT" ? amount.negated() : amount;
      await tx.customer.update({ where: { id: payment.customerId }, data: { balance: { increment: number(balanceDelta) } } });
    }
  } else {
    if (!payment.supplierId) throw new AppError("Supplier is required", 422, "SUPPLIER_REQUIRED");
    const balanceDelta = payment.direction === "PAYMENT" ? amount.negated() : amount;
    await tx.supplier.update({ where: { id: payment.supplierId }, data: { balance: { increment: number(balanceDelta) } } });
  }

  if (payment.saleId) {
    const sale = await tx.sale.findFirst({ where: { id: payment.saleId, shopId: payment.shopId } });
    if (!sale) throw new AppError("Linked sale not found", 404, "SALE_NOT_FOUND");
    if (sale.status !== "COMPLETED") throw new AppError("Payments can only be changed on a completed sale", 409, "SALE_CANCELLED");
    const paidDelta = payment.direction === "RECEIPT" ? amount : payment.direction === "PAYMENT" ? amount.negated() : new Decimal(0);
    const paidAmount = money(decimal(sale.paidAmount).plus(paidDelta));
    if (paidAmount.lt(0) || paidAmount.gt(sale.grandTotal)) {
      throw new AppError("Payment would make the sale's paid amount invalid", 409, "PAYMENT_EXCEEDS_BALANCE");
    }
    const balanceAmount = money(decimal(sale.grandTotal).minus(paidAmount));
    await tx.sale.update({
      where: { id: sale.id },
      data: { paidAmount: number(paidAmount), balanceAmount: number(balanceAmount), paymentStatus: paymentStatus(sale.grandTotal, paidAmount) },
    });
  }
  if (payment.purchaseId) {
    const purchase = await tx.purchase.findFirst({ where: { id: payment.purchaseId, shopId: payment.shopId } });
    if (!purchase) throw new AppError("Linked purchase not found", 404, "PURCHASE_NOT_FOUND");
    if (purchase.status !== "COMPLETED") throw new AppError("Payments can only be changed on a completed purchase", 409, "PURCHASE_CANCELLED");
    const paidDelta = payment.direction === "PAYMENT" ? amount : payment.direction === "RECEIPT" ? amount.negated() : new Decimal(0);
    const paidAmount = money(decimal(purchase.paidAmount).plus(paidDelta));
    if (paidAmount.lt(0) || paidAmount.gt(purchase.grandTotal)) {
      throw new AppError("Payment would make the purchase's paid amount invalid", 409, "PAYMENT_EXCEEDS_BALANCE");
    }
    const balanceAmount = money(decimal(purchase.grandTotal).minus(paidAmount));
    await tx.purchase.update({
      where: { id: purchase.id },
      data: { paidAmount: number(paidAmount), balanceAmount: number(balanceAmount), paymentStatus: paymentStatus(purchase.grandTotal, paidAmount) },
    });
  }
}

export async function createPayment(shopId: string, userId: string, input: PaymentInput) {
  return runTransaction(async (tx) => {
    const direction = input.direction ?? input.type ?? (input.partyType === "CUSTOMER" ? "RECEIPT" : "PAYMENT");
    const resolved = await resolvePayment(tx, shopId, { ...input, direction });
    await applyEffect(tx, resolved, 1);
    const document = await nextDocumentNumber(tx, shopId, "payment");
    const payment = await tx.payment.create({
      data: toDatabase({
        shopId,
        createdById: userId,
        paymentNumber: document.number,
        sequence: document.sequence,
        partyType: resolved.partyType,
        direction,
        customerId: resolved.customerId,
        supplierId: resolved.supplierId,
        saleId: resolved.saleId ?? null,
        purchaseId: resolved.purchaseId ?? null,
        amount: money(input.amount),
        paymentDate: input.paymentDate,
        paymentMode: input.paymentMode as PaymentMode,
        reference: input.reference ?? null,
        notes: input.notes ?? null,
      }),
    });
    return tx.payment.findUniqueOrThrow({ where: { id: payment.id }, include: paymentInclude });
  });
}

export async function updatePayment(shopId: string, id: string, input: PaymentUpdate) {
  return runTransaction(async (tx) => {
    const old = await tx.payment.findFirst({ where: { id, shopId } });
    if (!old) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");
    if (old.direction === "ADJUSTMENT") {
      throw new AppError("Use the party credit adjustment endpoint to change an adjustment", 409, "ADJUSTMENT_NOT_EDITABLE");
    }
    const partyType = input.partyType ?? old.partyType;
    const direction = input.direction ?? input.type ?? old.direction;
    const merged = {
      partyType,
      direction,
      customerId: input.customerId !== undefined ? input.customerId : old.customerId,
      supplierId: input.supplierId !== undefined ? input.supplierId : old.supplierId,
      saleId: input.saleId !== undefined ? input.saleId : old.saleId,
      purchaseId: input.purchaseId !== undefined ? input.purchaseId : old.purchaseId,
      amount: input.amount ?? old.amount,
    };
    await applyEffect(tx, old, -1);
    const resolved = await resolvePayment(tx, shopId, merged);
    await applyEffect(tx, resolved, 1);
    await tx.payment.update({
      where: { id: old.id },
      data: {
        partyType: resolved.partyType,
        direction,
        customerId: resolved.customerId,
        supplierId: resolved.supplierId,
        saleId: resolved.saleId ?? null,
        purchaseId: resolved.purchaseId ?? null,
        amount: number(money(resolved.amount)),
        paymentDate: input.paymentDate ?? old.paymentDate,
        paymentMode: input.paymentMode ?? old.paymentMode,
        reference: input.reference !== undefined ? input.reference : old.reference,
        notes: input.notes !== undefined ? input.notes : old.notes,
      },
    });
    return tx.payment.findUniqueOrThrow({ where: { id: old.id }, include: paymentInclude });
  });
}

export async function deletePayment(shopId: string, id: string) {
  return runTransaction(async (tx) => {
    const payment = await tx.payment.findFirst({ where: { id, shopId } });
    if (!payment) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");
    await applyEffect(tx, payment, -1);
    await tx.payment.delete({ where: { id: payment.id } });
    return { id, deleted: true };
  });
}

export async function adjustPartyCredit(
  shopId: string,
  userId: string,
  partyType: PartyType,
  partyId: string,
  input: { amount: Decimal.Value; paymentDate: Date; notes?: string; reference?: string },
) {
  return runTransaction(async (tx) => {
    const amount = money(input.amount);
    const party = partyType === "CUSTOMER"
      ? await tx.customer.findFirst({ where: { id: partyId, shopId } })
      : await tx.supplier.findFirst({ where: { id: partyId, shopId } });
    if (!party) throw new AppError(`${partyType === "CUSTOMER" ? "Customer" : "Supplier"} not found`, 404, "PARTY_NOT_FOUND");
    if (partyType === "CUSTOMER") {
      await tx.customer.update({ where: { id: partyId }, data: { balance: { increment: number(amount) } } });
    } else {
      await tx.supplier.update({ where: { id: partyId }, data: { balance: { increment: number(amount) } } });
    }
    const document = await nextDocumentNumber(tx, shopId, "payment");
    const payment = await tx.payment.create({
      data: {
        shopId,
        createdById: userId,
        customerId: partyType === "CUSTOMER" ? partyId : null,
        supplierId: partyType === "SUPPLIER" ? partyId : null,
        partyType,
        direction: "ADJUSTMENT",
        amount: number(amount),
        paymentDate: input.paymentDate,
        paymentMode: "ADJUSTMENT",
        paymentNumber: document.number,
        sequence: document.sequence,
        notes: input.notes ?? "Manual balance adjustment",
        reference: input.reference ?? null,
      },
    });
    return tx.payment.findUniqueOrThrow({ where: { id: payment.id }, include: paymentInclude });
  });
}
