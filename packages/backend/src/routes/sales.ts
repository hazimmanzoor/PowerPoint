import { Prisma } from "@prisma/client";
import { Decimal } from "decimal.js";
import { Router } from "express";
import { prisma } from "../db";
import { allRoles, requireAuth, requireRole, salesWriters } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { cancelSale, createSale, updateSale } from "../services/sales";
import { formatInvoiceNumber, paymentInclude, saleInclude } from "../services/common";
import { getAuth } from "../types";
import { AppError } from "../utils/errors";
import { dateRange } from "../utils/dates";
import { money } from "../utils/money";
import { insensitiveContains, searchTokens } from "../utils/search";
import { asyncHandler, paginated, sendSuccess } from "../utils/response";
import { dateQuery, idParams } from "../validations/common";
import { saleCreateSchema, saleQuerySchema, saleUpdateSchema } from "../validations/sale";

export const saleRouter = Router();
saleRouter.use(requireAuth, requireRole(...allRoles));

saleRouter.get("/", validate({ query: saleQuerySchema }), asyncHandler(async (req, res) => {
  const query = req.query as unknown as import("zod").infer<typeof saleQuerySchema>;
  const where: Prisma.SaleWhereInput = {
    shopId: getAuth(req).shopId,
    ...(query.customerId ? { customerId: query.customerId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
    ...(query.paymentType ? { paymentType: query.paymentType } : {}),
    ...(query.gstType ? { gstType: query.gstType } : {}),
    ...(query.hasBalance ? { status: "COMPLETED" as const, balanceAmount: { gt: 0 } } : {}),
    ...(dateRange(query.startDate, query.endDate) ? { invoiceDate: dateRange(query.startDate, query.endDate) } : {}),
    ...(query.search ? { AND: searchTokens(query.search).map((token) => ({ OR: [
      insensitiveContains("invoiceNumber", token), insensitiveContains("customerName", token), insensitiveContains("customerPhone", token), insensitiveContains("notes", token),
      { customer: { is: { OR: ["name", "phone", "email", "gstin", "pan", "address", "city", "pincode"].map((field) => insensitiveContains(field, token)) } } },
      { items: { some: { OR: [insensitiveContains("itemName", token), insensitiveContains("description", token), insensitiveContains("hsnCode", token)] } } },
      ...(Number.isFinite(Number(token)) ? [{ grandTotal: Number(token) }, { subtotal: Number(token) }, { paidAmount: Number(token) }, { balanceAmount: Number(token) }] : []),
    ] })) as Prisma.SaleWhereInput[] } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.sale.findMany({ where, include: saleInclude, orderBy: [{ invoiceDate: query.sortOrder }, { invoiceSequence: query.sortOrder }], skip: (query.page - 1) * query.limit, take: query.limit }),
    prisma.sale.count({ where }),
  ]);
  sendSuccess(res, paginated(items, total, query.page, query.limit));
}));

saleRouter.get("/next-invoice-number", asyncHandler(async (req, res) => {
  const shop = await prisma.shop.findUnique({ where: { id: getAuth(req).shopId }, select: { invoiceSequence: true } });
  if (!shop) throw new AppError("Shop not found", 404, "SHOP_NOT_FOUND");
  const sequence = shop.invoiceSequence + 1;
  sendSuccess(res, { invoiceNumber: formatInvoiceNumber(sequence), sequence });
}));

saleRouter.get("/hsn-summary", validate({ query: dateQuery }), asyncHandler(async (req, res) => {
  const query = req.query as unknown as import("zod").infer<typeof dateQuery>;
  const lines = await prisma.saleItem.findMany({
    where: { shopId: getAuth(req).shopId, sale: { is: { status: "COMPLETED", ...(dateRange(query.startDate, query.endDate) ? { invoiceDate: dateRange(query.startDate, query.endDate) } : {}) } } },
  });
  const groups = new Map<string, { hsnCode: string; gstRate: number; quantity: Decimal; taxableAmount: Decimal; cgstAmount: Decimal; sgstAmount: Decimal; igstAmount: Decimal; totalGst: Decimal; totalAmount: Decimal }>();
  for (const line of lines) {
    const key = `${line.hsnCode ?? "UNSPECIFIED"}-${line.gstRate}`;
    const group = groups.get(key) ?? {
      hsnCode: line.hsnCode ?? "UNSPECIFIED",
      gstRate: line.gstRate,
      quantity: new Decimal(0), taxableAmount: new Decimal(0), cgstAmount: new Decimal(0),
      sgstAmount: new Decimal(0), igstAmount: new Decimal(0), totalGst: new Decimal(0), totalAmount: new Decimal(0),
    };
    group.quantity = group.quantity.plus(line.quantity);
    group.taxableAmount = group.taxableAmount.plus(line.taxableAmount);
    group.cgstAmount = group.cgstAmount.plus(line.cgstAmount);
    group.sgstAmount = group.sgstAmount.plus(line.sgstAmount);
    group.igstAmount = group.igstAmount.plus(line.igstAmount);
    group.totalGst = group.totalGst.plus(line.cgstAmount).plus(line.sgstAmount).plus(line.igstAmount);
    group.totalAmount = group.totalAmount.plus(line.totalAmount);
    groups.set(key, group);
  }
  const items = [...groups.values()].map((group) => ({
    ...group,
    quantity: money(group.quantity), taxableAmount: money(group.taxableAmount), cgstAmount: money(group.cgstAmount),
    sgstAmount: money(group.sgstAmount), igstAmount: money(group.igstAmount), totalGst: money(group.totalGst), totalAmount: money(group.totalAmount),
  })).sort((a, b) => a.hsnCode.localeCompare(b.hsnCode));
  sendSuccess(res, { items, totalTaxable: money(items.reduce((total, item) => total.plus(item.taxableAmount), new Decimal(0))), totalGst: money(items.reduce((total, item) => total.plus(item.totalGst), new Decimal(0))) });
}));

saleRouter.post("/", requireRole(...salesWriters), validate({ body: saleCreateSchema }), asyncHandler(async (req, res) => {
  const auth = getAuth(req);
  const sale = await createSale(auth.shopId, auth.userId, req.body);
  sendSuccess(res, { sale }, 201);
}));

saleRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => {
  const sale = await prisma.sale.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId }, include: saleInclude });
  if (!sale) throw new AppError("Sale not found", 404, "SALE_NOT_FOUND");
  sendSuccess(res, { sale });
}));

saleRouter.get("/:id/payments", validate({ params: idParams }), asyncHandler(async (req, res) => {
  const sale = await prisma.sale.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId }, select: { id: true } });
  if (!sale) throw new AppError("Sale not found", 404, "SALE_NOT_FOUND");
  const payments = await prisma.payment.findMany({ where: { shopId: getAuth(req).shopId, saleId: sale.id }, include: paymentInclude, orderBy: { paymentDate: "desc" } });
  sendSuccess(res, { items: payments, total: payments.length });
}));

const update = asyncHandler(async (req: import("express").Request, res: import("express").Response) => {
  const auth = getAuth(req);
  const sale = await updateSale(auth.shopId, auth.userId, String(req.params.id), req.body);
  sendSuccess(res, { sale });
});
saleRouter.put("/:id", requireRole(...salesWriters), validate({ params: idParams, body: saleUpdateSchema }), update);
saleRouter.patch("/:id", requireRole(...salesWriters), validate({ params: idParams, body: saleUpdateSchema }), update);

const cancel = asyncHandler(async (req, res) => {
  const sale = await cancelSale(getAuth(req).shopId, String(req.params.id));
  sendSuccess(res, { sale });
});
saleRouter.post("/:id/cancel", requireRole(...salesWriters), validate({ params: idParams }), cancel);
saleRouter.patch("/:id/cancel", requireRole(...salesWriters), validate({ params: idParams }), cancel);
saleRouter.delete("/:id", requireRole(...salesWriters), validate({ params: idParams }), asyncHandler(async (req, res) => {
  const sale = await cancelSale(getAuth(req).shopId, String(req.params.id));
  sendSuccess(res, { sale, deleted: true });
}));
