import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { z } from "zod";
import { runTransaction } from "../db";
import { startOfDay } from "../utils/dates";
import { AppError } from "../utils/errors";
import { calculateInvoice } from "../utils/gst";
import { number } from "../utils/money";
import type {
  purchaseOrderCreateSchema,
  purchaseOrderUpdateSchema,
  salesOrderCreateSchema,
  salesOrderUpdateSchema,
} from "../validations/order";
import {
  invoiceTotalsForDatabase,
  loadInvoiceItems,
  nextDocumentNumber,
  shouldRoundOff,
  userSummarySelect,
  type Tx,
} from "./common";
import { createSale, type SaleInput } from "./sales";
import { createPurchase, type PurchaseInput } from "./purchases";

export type SalesOrderInput = z.infer<typeof salesOrderCreateSchema>;
export type SalesOrderUpdate = z.infer<typeof salesOrderUpdateSchema>;
export type PurchaseOrderInput = z.infer<typeof purchaseOrderCreateSchema>;
export type PurchaseOrderUpdate = z.infer<typeof purchaseOrderUpdateSchema>;

export const salesOrderInclude = {
  customer: true,
  createdBy: { select: userSummarySelect },
  items: { include: { item: true }, orderBy: { id: "asc" as const } },
  convertedSale: { select: { id: true, invoiceNumber: true, status: true, grandTotal: true } },
} satisfies Prisma.SalesOrderInclude;

export const purchaseOrderInclude = {
  supplier: true,
  createdBy: { select: userSummarySelect },
  items: { include: { item: true }, orderBy: { id: "asc" as const } },
  convertedPurchase: { select: { id: true, billNumber: true, status: true, grandTotal: true } },
} satisfies Prisma.PurchaseOrderInclude;

function orderTotals(totals: ReturnType<typeof calculateInvoice>) {
  const { roundOff: _roundOff, ...values } = invoiceTotalsForDatabase(totals);
  return values;
}

async function validateCustomer(tx: Tx, shopId: string, customerId: string | null | undefined) {
  if (!customerId) return null;
  const customer = await tx.customer.findFirst({ where: { id: customerId, shopId } });
  if (!customer) throw new AppError("Customer not found in this shop", 404, "CUSTOMER_NOT_FOUND");
  return customer;
}

async function validateSupplier(tx: Tx, shopId: string, supplierId: string) {
  const supplier = await tx.supplier.findFirst({ where: { id: supplierId, shopId } });
  if (!supplier) throw new AppError("Supplier not found in this shop", 404, "SUPPLIER_NOT_FOUND");
  return supplier;
}

function salesOrderLines(shopId: string, lines: ReturnType<typeof calculateInvoice>["lines"]) {
  return lines.map((line) => ({
    shopId,
    itemId: line.itemId,
    itemName: line.itemName,
    hsnCode: line.hsnCode,
    unit: line.unit as Prisma.SalesOrderItemCreateWithoutOrderInput["unit"],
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

function purchaseOrderLines(shopId: string, lines: ReturnType<typeof calculateInvoice>["lines"]) {
  return lines.map((line) => ({
    shopId,
    itemId: line.itemId as string,
    itemName: line.itemName,
    hsnCode: line.hsnCode,
    unit: line.unit as Prisma.PurchaseOrderItemCreateWithoutOrderInput["unit"],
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

function existingSalesLines(order: Prisma.SalesOrderGetPayload<{ include: typeof salesOrderInclude }>): SaleInput["items"] {
  return order.items.map((line) => line.itemId ? {
    itemId: line.itemId,
    quantity: line.quantity,
    rate: line.rate,
    discount: line.discount,
    gstRate: line.gstRate,
  } : {
    custom: true as const,
    name: line.itemName,
    description: null,
    hsnCode: line.hsnCode ?? undefined,
    unit: line.unit,
    quantity: line.quantity,
    rate: line.rate,
    discount: line.discount,
    gstRate: line.gstRate,
    purchasePrice: 0,
  });
}

function existingPurchaseLines(order: Prisma.PurchaseOrderGetPayload<{ include: typeof purchaseOrderInclude }>): PurchaseInput["items"] {
  return order.items.map((line) => ({
    itemId: line.itemId,
    quantity: line.quantity,
    rate: line.rate,
    discount: line.discount,
    gstRate: line.gstRate,
  }));
}

export async function createSalesOrder(shopId: string, userId: string, input: SalesOrderInput) {
  return runTransaction(async (tx) => {
    await validateCustomer(tx, shopId, input.customerId);
    const itemRecords = await loadInvoiceItems(tx, shopId, input.items);
    const totals = calculateInvoice(input.items, itemRecords, input.gstType, input.discount, await shouldRoundOff(tx, shopId));
    const document = await nextDocumentNumber(tx, shopId, "salesOrder");
    const order = await tx.salesOrder.create({
      data: {
        shopId,
        customerId: input.customerId ?? null,
        createdById: userId,
        orderNumber: document.number,
        sequence: document.sequence,
        orderDate: input.orderDate,
        expectedDate: input.expectedDate ?? null,
        status: input.status ?? "DRAFT",
        gstType: input.gstType,
        ...orderTotals(totals),
        notes: input.notes ?? null,
        items: { create: salesOrderLines(shopId, totals.lines) },
      },
    });
    return tx.salesOrder.findUniqueOrThrow({ where: { id: order.id }, include: salesOrderInclude });
  });
}

export async function updateSalesOrder(shopId: string, id: string, input: SalesOrderUpdate) {
  return runTransaction(async (tx) => {
    const old = await tx.salesOrder.findFirst({ where: { id, shopId }, include: salesOrderInclude });
    if (!old) throw new AppError("Sales order not found", 404, "SALES_ORDER_NOT_FOUND");
    const status = input.status ?? old.status;
    if (old.status === "FULFILLED" || old.status === "CANCELLED") {
      throw new AppError("A converted sales order cannot be edited", 409, "SALES_ORDER_CONVERTED");
    }
    if ((old.convertedSaleId || old.status === "PARTIALLY_FULFILLED") && status !== "CANCELLED") throw new AppError("A partially fulfilled sales order can only have its remaining quantities cancelled", 409, "SALES_ORDER_PARTIALLY_FULFILLED");
    if (status === "CANCELLED") {
      return tx.salesOrder.update({ where: { id: old.id }, data: { status }, include: salesOrderInclude });
    }

    const customerId = input.customerId !== undefined ? input.customerId : old.customerId;
    await validateCustomer(tx, shopId, customerId);
    const lines = input.items ?? existingSalesLines(old);
    const itemRecords = await loadInvoiceItems(tx, shopId, lines);
    const totals = calculateInvoice(lines, itemRecords, input.gstType ?? old.gstType, input.discount ?? old.orderDiscount, await shouldRoundOff(tx, shopId));
    await tx.salesOrderItem.deleteMany({ where: { orderId: old.id, shopId } });
    await tx.salesOrderItem.createMany({ data: salesOrderLines(shopId, totals.lines).map((line) => ({ ...line, orderId: old.id })) });
    return tx.salesOrder.update({
      where: { id: old.id },
      data: {
        customerId,
        orderDate: input.orderDate ?? old.orderDate,
        expectedDate: input.expectedDate !== undefined ? input.expectedDate : old.expectedDate,
        status,
        gstType: input.gstType ?? old.gstType,
        ...orderTotals(totals),
        notes: input.notes !== undefined ? input.notes : old.notes,
      },
      include: salesOrderInclude,
    });
  });
}

export async function convertSalesOrder(shopId: string, userId: string, id: string) {
  return fulfillSalesOrder(shopId, userId, id);
}

type FulfillmentSelection = { orderItemId: string; quantity: number };
type FulfillmentRequest = { requestId: string; items: FulfillmentSelection[] };
type FulfillmentRecord = { requestId: string; documentId: string; documentNumber: string; createdAt: string; items: FulfillmentSelection[] };
const cents = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export async function fulfillSalesOrder(shopId: string, userId: string, id: string, request?: FulfillmentRequest) {
  const requestId = request?.requestId || randomUUID();
  return runTransaction(async (tx) => {
    const order = await tx.salesOrder.findFirst({ where: { id, shopId }, include: salesOrderInclude });
    if (!order) throw new AppError("Sales order not found", 404, "SALES_ORDER_NOT_FOUND");
    const history = Array.isArray(order.fulfillments) ? order.fulfillments as unknown as FulfillmentRecord[] : [];
    const prior = history.find((record) => record.requestId === requestId);
    if (prior) {
      const sale = await tx.sale.findFirst({ where: { id: prior.documentId, shopId } });
      if (!sale) throw new AppError("The saved fulfillment document could not be found", 409, "FULFILLMENT_DOCUMENT_MISSING");
      return { order, sale };
    }
    if (!["CONFIRMED", "PARTIALLY_FULFILLED"].includes(order.status)) throw new AppError("Only a confirmed order with remaining quantities can be fulfilled", 409, "SALES_ORDER_NOT_FULFILLABLE");
    const selection = request?.items || order.items.map((line) => ({ orderItemId: line.id, quantity: Math.max(0, line.quantity - (line.fulfilledQuantity || 0)) })).filter((line) => line.quantity > 0);
    if (new Set(selection.map((line) => line.orderItemId)).size !== selection.length) throw new AppError("Each order line can appear only once in a fulfillment", 400, "DUPLICATE_FULFILLMENT_LINE");
    const selected = selection.map((requested) => {
      const line = order.items.find((candidate) => candidate.id === requested.orderItemId);
      if (!line) throw new AppError("A selected line does not belong to this sales order", 400, "INVALID_FULFILLMENT_LINE");
      const remaining = Math.max(0, line.quantity - (line.fulfilledQuantity || 0));
      if (requested.quantity > remaining + 0.000001) throw new AppError(`Only ${number(remaining)} ${line.unit} remains for ${line.itemName}`, 409, "FULFILLMENT_EXCEEDS_REMAINING");
      const remainingDiscount = Math.max(0, line.discount - (line.fulfilledDiscount || 0));
      const discount = requested.quantity >= remaining - 0.000001 ? remainingDiscount : cents(remainingDiscount * requested.quantity / (remaining || 1));
      return { line, quantity: requested.quantity, discount, remaining };
    });
    if (!selected.length || selected.some((entry) => entry.quantity <= 0)) throw new AppError("Choose a positive quantity to fulfill", 400, "EMPTY_FULFILLMENT");
    const outstandingBase = order.items.reduce((sum, line) => {
      const remaining = Math.max(0, line.quantity - (line.fulfilledQuantity || 0));
      return sum + Math.max(0, remaining * line.rate - Math.max(0, line.discount - (line.fulfilledDiscount || 0)));
    }, 0);
    const selectedBase = selected.reduce((sum, entry) => sum + Math.max(0, entry.quantity * entry.line.rate - entry.discount), 0);
    const allRemainingSelected = selected.every((entry) => entry.quantity >= entry.remaining - 0.000001) && selected.length === order.items.filter((line) => line.quantity - (line.fulfilledQuantity || 0) > 0).length;
    const remainingOrderDiscount = Math.max(0, order.orderDiscount - (order.fulfilledDiscount || 0));
    const fulfillmentDiscount = allRemainingSelected ? remainingOrderDiscount : cents(remainingOrderDiscount * selectedBase / (outstandingBase || 1));
    const input: SaleInput = {
      customerId: order.customerId,
      invoiceDate: startOfDay(),
      dueDate: order.expectedDate ?? undefined,
      gstType: order.gstType,
      paymentType: "CREDIT",
      status: "COMPLETED",
      paidAmount: 0,
      discount: fulfillmentDiscount,
      notes: order.notes,
      items: selected.map(({ line, quantity, discount }) => line.itemId ? {
        itemId: line.itemId, quantity, rate: line.rate, discount, gstRate: line.gstRate,
      } : {
        custom: true as const, name: line.itemName, description: null, hsnCode: line.hsnCode ?? undefined,
        unit: line.unit, quantity, rate: line.rate, discount, gstRate: line.gstRate, purchasePrice: 0,
      }),
    };
    const sale = await createSale(shopId, userId, input, tx);
    for (const entry of selected) {
      await tx.salesOrderItem.update({
        where: { id: entry.line.id },
        data: { fulfilledQuantity: { increment: entry.quantity }, fulfilledDiscount: { increment: entry.discount } },
      });
    }
    const updatedLines = await tx.salesOrderItem.findMany({ where: { orderId: order.id, shopId } });
    const fulfilled = updatedLines.every((line) => line.fulfilledQuantity >= line.quantity - 0.000001);
    const fulfillment: FulfillmentRecord = { requestId, documentId: sale.id, documentNumber: sale.invoiceNumber, createdAt: new Date().toISOString(), items: selected.map(({ line, quantity }) => ({ orderItemId: line.id, quantity })) };
    const saved = await tx.salesOrder.updateMany({
      where: { id: order.id, shopId, status: order.status, updatedAt: order.updatedAt },
      data: { status: fulfilled ? "FULFILLED" : "PARTIALLY_FULFILLED", convertedSaleId: sale.id, fulfilledDiscount: { increment: fulfillmentDiscount }, fulfillmentCount: { increment: 1 }, fulfillments: [...history, fulfillment] as Prisma.InputJsonValue },
    });
    if (!saved.count) throw new AppError("This order changed in another request. Refresh and review its fulfillment history.", 409, "FULFILLMENT_CONCURRENT_UPDATE");
    const converted = await tx.salesOrder.findUniqueOrThrow({ where: { id: order.id }, include: salesOrderInclude });
    return { order: converted, sale };
  });
}

export async function createPurchaseOrder(shopId: string, userId: string, input: PurchaseOrderInput) {
  return runTransaction(async (tx) => {
    await validateSupplier(tx, shopId, input.supplierId);
    const itemRecords = await loadInvoiceItems(tx, shopId, input.items);
    const totals = calculateInvoice(input.items, itemRecords, input.gstType, input.discount, await shouldRoundOff(tx, shopId));
    const document = await nextDocumentNumber(tx, shopId, "purchaseOrder");
    const order = await tx.purchaseOrder.create({
      data: {
        shopId,
        supplierId: input.supplierId,
        createdById: userId,
        orderNumber: document.number,
        sequence: document.sequence,
        orderDate: input.orderDate,
        expectedDate: input.expectedDate ?? null,
        status: input.status ?? "DRAFT",
        gstType: input.gstType,
        ...orderTotals(totals),
        notes: input.notes ?? null,
        items: { create: purchaseOrderLines(shopId, totals.lines) },
      },
    });
    return tx.purchaseOrder.findUniqueOrThrow({ where: { id: order.id }, include: purchaseOrderInclude });
  });
}

export async function updatePurchaseOrder(shopId: string, id: string, input: PurchaseOrderUpdate) {
  return runTransaction(async (tx) => {
    const old = await tx.purchaseOrder.findFirst({ where: { id, shopId }, include: purchaseOrderInclude });
    if (!old) throw new AppError("Purchase order not found", 404, "PURCHASE_ORDER_NOT_FOUND");
    const status = input.status ?? old.status;
    if (old.status === "FULFILLED" || old.status === "CANCELLED") {
      throw new AppError("A converted purchase order cannot be edited", 409, "PURCHASE_ORDER_CONVERTED");
    }
    if ((old.convertedPurchaseId || old.status === "PARTIALLY_FULFILLED") && status !== "CANCELLED") throw new AppError("A partially fulfilled purchase order can only have its remaining quantities cancelled", 409, "PURCHASE_ORDER_PARTIALLY_FULFILLED");
    if (status === "CANCELLED") {
      return tx.purchaseOrder.update({ where: { id: old.id }, data: { status }, include: purchaseOrderInclude });
    }

    const supplierId = input.supplierId ?? old.supplierId;
    await validateSupplier(tx, shopId, supplierId);
    const lines = input.items ?? existingPurchaseLines(old);
    const itemRecords = await loadInvoiceItems(tx, shopId, lines);
    const totals = calculateInvoice(lines, itemRecords, input.gstType ?? old.gstType, input.discount ?? old.orderDiscount, await shouldRoundOff(tx, shopId));
    await tx.purchaseOrderItem.deleteMany({ where: { orderId: old.id, shopId } });
    await tx.purchaseOrderItem.createMany({ data: purchaseOrderLines(shopId, totals.lines).map((line) => ({ ...line, orderId: old.id })) });
    return tx.purchaseOrder.update({
      where: { id: old.id },
      data: {
        supplierId,
        orderDate: input.orderDate ?? old.orderDate,
        expectedDate: input.expectedDate !== undefined ? input.expectedDate : old.expectedDate,
        status,
        gstType: input.gstType ?? old.gstType,
        ...orderTotals(totals),
        notes: input.notes !== undefined ? input.notes : old.notes,
      },
      include: purchaseOrderInclude,
    });
  });
}

export async function convertPurchaseOrder(shopId: string, userId: string, id: string) {
  return fulfillPurchaseOrder(shopId, userId, id);
}

export async function fulfillPurchaseOrder(shopId: string, userId: string, id: string, request?: FulfillmentRequest) {
  const requestId = request?.requestId || randomUUID();
  return runTransaction(async (tx) => {
    const order = await tx.purchaseOrder.findFirst({ where: { id, shopId }, include: purchaseOrderInclude });
    if (!order) throw new AppError("Purchase order not found", 404, "PURCHASE_ORDER_NOT_FOUND");
    const history = Array.isArray(order.fulfillments) ? order.fulfillments as unknown as FulfillmentRecord[] : [];
    const prior = history.find((record) => record.requestId === requestId);
    if (prior) {
      const purchase = await tx.purchase.findFirst({ where: { id: prior.documentId, shopId } });
      if (!purchase) throw new AppError("The saved fulfillment document could not be found", 409, "FULFILLMENT_DOCUMENT_MISSING");
      return { order, purchase };
    }
    if (!["CONFIRMED", "PARTIALLY_FULFILLED"].includes(order.status)) throw new AppError("Only a confirmed order with remaining quantities can be fulfilled", 409, "PURCHASE_ORDER_NOT_FULFILLABLE");
    const selection = request?.items || order.items.map((line) => ({ orderItemId: line.id, quantity: Math.max(0, line.quantity - (line.fulfilledQuantity || 0)) })).filter((line) => line.quantity > 0);
    if (new Set(selection.map((line) => line.orderItemId)).size !== selection.length) throw new AppError("Each order line can appear only once in a fulfillment", 400, "DUPLICATE_FULFILLMENT_LINE");
    const selected = selection.map((requested) => {
      const line = order.items.find((candidate) => candidate.id === requested.orderItemId);
      if (!line) throw new AppError("A selected line does not belong to this purchase order", 400, "INVALID_FULFILLMENT_LINE");
      const remaining = Math.max(0, line.quantity - (line.fulfilledQuantity || 0));
      if (requested.quantity > remaining + 0.000001) throw new AppError(`Only ${number(remaining)} ${line.unit} remains for ${line.itemName}`, 409, "FULFILLMENT_EXCEEDS_REMAINING");
      const remainingDiscount = Math.max(0, line.discount - (line.fulfilledDiscount || 0));
      const discount = requested.quantity >= remaining - 0.000001 ? remainingDiscount : cents(remainingDiscount * requested.quantity / (remaining || 1));
      return { line, quantity: requested.quantity, discount, remaining };
    });
    if (!selected.length || selected.some((entry) => entry.quantity <= 0)) throw new AppError("Choose a positive quantity to fulfill", 400, "EMPTY_FULFILLMENT");
    const outstandingBase = order.items.reduce((sum, line) => {
      const remaining = Math.max(0, line.quantity - (line.fulfilledQuantity || 0));
      return sum + Math.max(0, remaining * line.rate - Math.max(0, line.discount - (line.fulfilledDiscount || 0)));
    }, 0);
    const selectedBase = selected.reduce((sum, entry) => sum + Math.max(0, entry.quantity * entry.line.rate - entry.discount), 0);
    const allRemainingSelected = selected.every((entry) => entry.quantity >= entry.remaining - 0.000001) && selected.length === order.items.filter((line) => line.quantity - (line.fulfilledQuantity || 0) > 0).length;
    const remainingOrderDiscount = Math.max(0, order.orderDiscount - (order.fulfilledDiscount || 0));
    const fulfillmentDiscount = allRemainingSelected ? remainingOrderDiscount : cents(remainingOrderDiscount * selectedBase / (outstandingBase || 1));
    const input: PurchaseInput = {
      supplierId: order.supplierId,
      supplierBillNumber: history.length ? `${order.orderNumber}-${String(history.length + 1).padStart(2, "0")}` : order.orderNumber,
      billDate: startOfDay(),
      dueDate: order.expectedDate ?? undefined,
      gstType: order.gstType,
      paymentType: "CREDIT",
      status: "COMPLETED",
      paidAmount: 0,
      discount: fulfillmentDiscount,
      notes: order.notes,
      items: selected.map(({ line, quantity, discount }) => ({ itemId: line.itemId, quantity, rate: line.rate, discount, gstRate: line.gstRate })),
    };
    const purchase = await createPurchase(shopId, userId, input, tx);
    for (const entry of selected) {
      await tx.purchaseOrderItem.update({
        where: { id: entry.line.id },
        data: { fulfilledQuantity: { increment: entry.quantity }, fulfilledDiscount: { increment: entry.discount } },
      });
    }
    const updatedLines = await tx.purchaseOrderItem.findMany({ where: { orderId: order.id, shopId } });
    const fulfilled = updatedLines.every((line) => line.fulfilledQuantity >= line.quantity - 0.000001);
    const fulfillment: FulfillmentRecord = { requestId, documentId: purchase.id, documentNumber: purchase.billNumber, createdAt: new Date().toISOString(), items: selected.map(({ line, quantity }) => ({ orderItemId: line.id, quantity })) };
    const saved = await tx.purchaseOrder.updateMany({
      where: { id: order.id, shopId, status: order.status, updatedAt: order.updatedAt },
      data: { status: fulfilled ? "FULFILLED" : "PARTIALLY_FULFILLED", convertedPurchaseId: purchase.id, fulfilledDiscount: { increment: fulfillmentDiscount }, fulfillmentCount: { increment: 1 }, fulfillments: [...history, fulfillment] as Prisma.InputJsonValue },
    });
    if (!saved.count) throw new AppError("This order changed in another request. Refresh and review its fulfillment history.", 409, "FULFILLMENT_CONCURRENT_UPDATE");
    const converted = await tx.purchaseOrder.findUniqueOrThrow({ where: { id: order.id }, include: purchaseOrderInclude });
    return { order: converted, purchase };
  });
}
