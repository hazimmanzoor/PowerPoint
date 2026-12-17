import { Prisma } from "@prisma/client";
import { Decimal } from "decimal.js";
import { Router } from "express";
import { prisma } from "../db";
import { allRoles, financeWriters, requireAuth, requireRole } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { createPayment, deletePayment, updatePayment } from "../services/payments";
import { paymentInclude } from "../services/common";
import { getAuth } from "../types";
import { AppError } from "../utils/errors";
import { dateRange } from "../utils/dates";
import { money } from "../utils/money";
import { asyncHandler, paginated, sendSuccess } from "../utils/response";
import { insensitiveContains, searchTokens } from "../utils/search";
import { dateQuery, idParams } from "../validations/common";
import { paymentCreateSchema, paymentQuerySchema, paymentUpdateSchema } from "../validations/payment";

export const paymentRouter = Router();
paymentRouter.use(requireAuth, requireRole(...allRoles));

paymentRouter.get("/", validate({ query: paymentQuerySchema }), asyncHandler(async (req, res) => {
  const query = req.query as unknown as import("zod").infer<typeof paymentQuerySchema>;
  const where: Prisma.PaymentWhereInput = {
    shopId: getAuth(req).shopId,
    ...(query.partyType ? { partyType: query.partyType } : {}),
    ...(query.customerId ? { customerId: query.customerId } : {}),
    ...(query.supplierId ? { supplierId: query.supplierId } : {}),
    ...(query.direction ? { direction: query.direction } : {}),
    ...(query.paymentMode ? { paymentMode: query.paymentMode } : {}),
    ...(dateRange(query.startDate, query.endDate) ? { paymentDate: dateRange(query.startDate, query.endDate) } : {}),
    ...(query.search ? { AND: searchTokens(query.search).map((token) => ({ OR: [
      insensitiveContains("paymentNumber", token), insensitiveContains("reference", token), insensitiveContains("notes", token),
      { customer: { is: { OR: ["name", "phone", "email", "gstin", "pan"].map((field) => insensitiveContains(field, token)) } } },
      { supplier: { is: { OR: ["name", "contactPerson", "phone", "email", "gstin", "pan"].map((field) => insensitiveContains(field, token)) } } },
      { sale: { is: { invoiceNumber: { contains: token, mode: "insensitive" } } } },
      { purchase: { is: { OR: [insensitiveContains("billNumber", token), insensitiveContains("supplierBillNumber", token)] } } },
      ...(Number.isFinite(Number(token)) ? [{ amount: Number(token) }] : []),
    ] })) as Prisma.PaymentWhereInput[] } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.payment.findMany({ where, include: paymentInclude, orderBy: [{ paymentDate: query.sortOrder }, { sequence: query.sortOrder }], skip: (query.page - 1) * query.limit, take: query.limit }),
    prisma.payment.count({ where }),
  ]);
  sendSuccess(res, paginated(items, total, query.page, query.limit));
}));

paymentRouter.get("/summary", validate({ query: dateQuery }), asyncHandler(async (req, res) => {
  const query = req.query as unknown as import("zod").infer<typeof dateQuery>;
  const payments = await prisma.payment.findMany({ where: { shopId: getAuth(req).shopId, ...(dateRange(query.startDate, query.endDate) ? { paymentDate: dateRange(query.startDate, query.endDate) } : {}) } });
  const byMode: Record<string, Decimal> = {};
  const summary = { receipts: new Decimal(0), payments: new Decimal(0), adjustments: new Decimal(0), netReceipts: new Decimal(0), count: payments.length };
  for (const payment of payments) {
    const amount = decimalAmount(payment.amount);
    byMode[payment.paymentMode] = (byMode[payment.paymentMode] ?? new Decimal(0)).plus(amount);
    if (payment.direction === "RECEIPT") summary.receipts = summary.receipts.plus(amount);
    else if (payment.direction === "PAYMENT") summary.payments = summary.payments.plus(amount);
    else summary.adjustments = summary.adjustments.plus(amount);
  }
  summary.netReceipts = summary.receipts.minus(summary.payments);
  sendSuccess(res, {
    ...summary,
    receipts: money(summary.receipts), payments: money(summary.payments), adjustments: money(summary.adjustments), netReceipts: money(summary.netReceipts),
    byMode: Object.fromEntries(Object.entries(byMode).map(([mode, amount]) => [mode, money(amount)])),
  });
}));

function decimalAmount(value: Decimal.Value): Decimal { return new Decimal(value); }

paymentRouter.post("/", requireRole(...financeWriters), validate({ body: paymentCreateSchema }), asyncHandler(async (req, res) => {
  const auth = getAuth(req);
  const payment = await createPayment(auth.shopId, auth.userId, req.body);
  sendSuccess(res, { payment }, 201);
}));

paymentRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => {
  const payment = await prisma.payment.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId }, include: paymentInclude });
  if (!payment) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");
  sendSuccess(res, { payment });
}));

const update = asyncHandler(async (req: import("express").Request, res: import("express").Response) => {
  const payment = await updatePayment(getAuth(req).shopId, String(req.params.id), req.body);
  sendSuccess(res, { payment });
});
paymentRouter.put("/:id", requireRole(...financeWriters), validate({ params: idParams, body: paymentUpdateSchema }), update);
paymentRouter.patch("/:id", requireRole(...financeWriters), validate({ params: idParams, body: paymentUpdateSchema }), update);
paymentRouter.delete("/:id", requireRole(...financeWriters), validate({ params: idParams }), asyncHandler(async (req, res) => {
  sendSuccess(res, await deletePayment(getAuth(req).shopId, String(req.params.id)));
}));
