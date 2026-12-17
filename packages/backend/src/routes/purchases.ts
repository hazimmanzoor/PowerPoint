import { Prisma } from "@prisma/client";
import { Router } from "express";
import { prisma } from "../db";
import { allRoles, purchaseWriters, requireAuth, requireRole } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { cancelPurchase, createPurchase, updatePurchase } from "../services/purchases";
import { paymentInclude, purchaseInclude } from "../services/common";
import { getAuth } from "../types";
import { AppError } from "../utils/errors";
import { dateRange } from "../utils/dates";
import { asyncHandler, paginated, sendSuccess } from "../utils/response";
import { insensitiveContains, searchTokens } from "../utils/search";
import { idParams } from "../validations/common";
import { purchaseCreateSchema, purchaseQuerySchema, purchaseUpdateSchema } from "../validations/purchase";

export const purchaseRouter = Router();
purchaseRouter.use(requireAuth, requireRole(...allRoles));

purchaseRouter.get("/", validate({ query: purchaseQuerySchema }), asyncHandler(async (req, res) => {
  const query = req.query as unknown as import("zod").infer<typeof purchaseQuerySchema>;
  const where: Prisma.PurchaseWhereInput = {
    shopId: getAuth(req).shopId,
    ...(query.supplierId ? { supplierId: query.supplierId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
    ...(query.paymentType ? { paymentType: query.paymentType } : {}),
    ...(query.gstType ? { gstType: query.gstType } : {}),
    ...(query.hasBalance ? { status: "COMPLETED" as const, balanceAmount: { gt: 0 } } : {}),
    ...(dateRange(query.startDate, query.endDate) ? { billDate: dateRange(query.startDate, query.endDate) } : {}),
    ...(query.search ? { AND: searchTokens(query.search).map((token) => ({ OR: [
      insensitiveContains("billNumber", token), insensitiveContains("supplierBillNumber", token), insensitiveContains("notes", token),
      { supplier: { is: { OR: ["name", "contactPerson", "phone", "email", "gstin", "pan", "address", "city", "pincode"].map((field) => insensitiveContains(field, token)) } } },
      { items: { some: { OR: [insensitiveContains("itemName", token), insensitiveContains("hsnCode", token), { item: { is: { OR: [insensitiveContains("name", token), insensitiveContains("sku", token), insensitiveContains("barcode", token)] } } }] } } },
      ...(Number.isFinite(Number(token)) ? [{ grandTotal: Number(token) }, { subtotal: Number(token) }, { paidAmount: Number(token) }, { balanceAmount: Number(token) }] : []),
    ] })) as Prisma.PurchaseWhereInput[] } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.purchase.findMany({ where, include: purchaseInclude, orderBy: [{ billDate: query.sortOrder }, { billSequence: query.sortOrder }], skip: (query.page - 1) * query.limit, take: query.limit }),
    prisma.purchase.count({ where }),
  ]);
  sendSuccess(res, paginated(items, total, query.page, query.limit));
}));

purchaseRouter.get("/next-bill-number", asyncHandler(async (req, res) => {
  const shop = await prisma.shop.findUnique({ where: { id: getAuth(req).shopId }, select: { purchasePrefix: true, purchaseSequence: true } });
  if (!shop) throw new AppError("Shop not found", 404, "SHOP_NOT_FOUND");
  const sequence = shop.purchaseSequence + 1;
  sendSuccess(res, { billNumber: `${shop.purchasePrefix}-${String(sequence).padStart(6, "0")}`, sequence });
}));

purchaseRouter.post("/", requireRole(...purchaseWriters), validate({ body: purchaseCreateSchema }), asyncHandler(async (req, res) => {
  const auth = getAuth(req);
  const purchase = await createPurchase(auth.shopId, auth.userId, req.body);
  sendSuccess(res, { purchase }, 201);
}));

purchaseRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => {
  const purchase = await prisma.purchase.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId }, include: purchaseInclude });
  if (!purchase) throw new AppError("Purchase not found", 404, "PURCHASE_NOT_FOUND");
  sendSuccess(res, { purchase });
}));

purchaseRouter.get("/:id/payments", validate({ params: idParams }), asyncHandler(async (req, res) => {
  const purchase = await prisma.purchase.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId }, select: { id: true } });
  if (!purchase) throw new AppError("Purchase not found", 404, "PURCHASE_NOT_FOUND");
  const payments = await prisma.payment.findMany({ where: { shopId: getAuth(req).shopId, purchaseId: purchase.id }, include: paymentInclude, orderBy: { paymentDate: "desc" } });
  sendSuccess(res, { items: payments, total: payments.length });
}));

const update = asyncHandler(async (req: import("express").Request, res: import("express").Response) => {
  const auth = getAuth(req);
  const purchase = await updatePurchase(auth.shopId, auth.userId, String(req.params.id), req.body);
  sendSuccess(res, { purchase });
});
purchaseRouter.put("/:id", requireRole(...purchaseWriters), validate({ params: idParams, body: purchaseUpdateSchema }), update);
purchaseRouter.patch("/:id", requireRole(...purchaseWriters), validate({ params: idParams, body: purchaseUpdateSchema }), update);

const cancel = asyncHandler(async (req, res) => {
  const purchase = await cancelPurchase(getAuth(req).shopId, String(req.params.id));
  sendSuccess(res, { purchase });
});
purchaseRouter.post("/:id/cancel", requireRole(...purchaseWriters), validate({ params: idParams }), cancel);
purchaseRouter.patch("/:id/cancel", requireRole(...purchaseWriters), validate({ params: idParams }), cancel);
purchaseRouter.delete("/:id", requireRole(...purchaseWriters), validate({ params: idParams }), asyncHandler(async (req, res) => {
  const purchase = await cancelPurchase(getAuth(req).shopId, String(req.params.id));
  sendSuccess(res, { purchase, deleted: true });
}));
