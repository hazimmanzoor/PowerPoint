import { Prisma } from "@prisma/client";
import { Router } from "express";
import { prisma } from "../db";
import { allRoles, purchaseWriters, requireAuth, requireRole, salesWriters } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  convertPurchaseOrder,
  convertSalesOrder,
  createPurchaseOrder,
  createSalesOrder,
  fulfillPurchaseOrder,
  fulfillSalesOrder,
  purchaseOrderInclude,
  salesOrderInclude,
  updatePurchaseOrder,
  updateSalesOrder,
} from "../services/orders";
import { getAuth } from "../types";
import { dateRange } from "../utils/dates";
import { AppError } from "../utils/errors";
import { asyncHandler, paginated, sendSuccess } from "../utils/response";
import { insensitiveContains, searchTokens } from "../utils/search";
import { idParams } from "../validations/common";
import { orderFulfillmentSchema, orderQuerySchema, purchaseOrderCreateSchema, purchaseOrderUpdateSchema, salesOrderCreateSchema, salesOrderUpdateSchema } from "../validations/order";

export const salesOrderRouter = Router();
salesOrderRouter.use(requireAuth, requireRole(...allRoles));

salesOrderRouter.get("/", validate({ query: orderQuerySchema }), asyncHandler(async (req, res) => {
  const query = req.query as unknown as import("zod").infer<typeof orderQuerySchema>;
  const where: Prisma.SalesOrderWhereInput = {
    shopId: getAuth(req).shopId,
    ...(query.status ? { status: query.status } : {}),
    ...(dateRange(query.startDate, query.endDate) ? { orderDate: dateRange(query.startDate, query.endDate) } : {}),
    ...(query.search ? { AND: searchTokens(query.search).map((token) => ({ OR: [
      insensitiveContains("orderNumber", token), insensitiveContains("notes", token),
      { customer: { is: { OR: ["name", "phone", "email", "gstin", "pan"].map((field) => insensitiveContains(field, token)) } } },
      { items: { some: { OR: [insensitiveContains("itemName", token), insensitiveContains("hsnCode", token), { item: { is: { OR: [insensitiveContains("name", token), insensitiveContains("sku", token), insensitiveContains("barcode", token)] } } }] } } },
      ...(Number.isFinite(Number(token)) ? [{ grandTotal: Number(token) }] : []),
    ] })) as Prisma.SalesOrderWhereInput[] } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.salesOrder.findMany({ where, include: salesOrderInclude, orderBy: [{ orderDate: query.sortOrder }, { sequence: query.sortOrder }], skip: (query.page - 1) * query.limit, take: query.limit }),
    prisma.salesOrder.count({ where }),
  ]);
  sendSuccess(res, paginated(items, total, query.page, query.limit));
}));

salesOrderRouter.get("/next-order-number", asyncHandler(async (req, res) => {
  const shop = await prisma.shop.findUnique({ where: { id: getAuth(req).shopId }, select: { salesOrderSequence: true } });
  if (!shop) throw new AppError("Shop not found", 404, "SHOP_NOT_FOUND");
  const sequence = shop.salesOrderSequence + 1;
  sendSuccess(res, { orderNumber: `SO-${String(sequence).padStart(6, "0")}`, sequence });
}));

salesOrderRouter.post("/", requireRole(...salesWriters), validate({ body: salesOrderCreateSchema }), asyncHandler(async (req, res) => {
  const auth = getAuth(req);
  const order = await createSalesOrder(auth.shopId, auth.userId, req.body);
  sendSuccess(res, { order }, 201);
}));

salesOrderRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => {
  const order = await prisma.salesOrder.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId }, include: salesOrderInclude });
  if (!order) throw new AppError("Sales order not found", 404, "SALES_ORDER_NOT_FOUND");
  sendSuccess(res, { order });
}));

const updateSalesOrderHandler = asyncHandler(async (req, res) => {
  const order = await updateSalesOrder(getAuth(req).shopId, String(req.params.id), req.body);
  sendSuccess(res, { order });
});
salesOrderRouter.put("/:id", requireRole(...salesWriters), validate({ params: idParams, body: salesOrderUpdateSchema }), updateSalesOrderHandler);
salesOrderRouter.patch("/:id", requireRole(...salesWriters), validate({ params: idParams, body: salesOrderUpdateSchema }), updateSalesOrderHandler);

const cancelSalesOrder = asyncHandler(async (req, res) => {
  const order = await updateSalesOrder(getAuth(req).shopId, String(req.params.id), { status: "CANCELLED" });
  sendSuccess(res, { order });
});
salesOrderRouter.post("/:id/cancel", requireRole(...salesWriters), validate({ params: idParams }), cancelSalesOrder);
salesOrderRouter.patch("/:id/cancel", requireRole(...salesWriters), validate({ params: idParams }), cancelSalesOrder);

salesOrderRouter.post("/:id/fulfill", requireRole(...salesWriters), validate({ params: idParams, body: orderFulfillmentSchema }), asyncHandler(async (req, res) => {
  const result = await fulfillSalesOrder(getAuth(req).shopId, getAuth(req).userId, String(req.params.id), req.body);
  sendSuccess(res, result, 201);
}));

salesOrderRouter.post("/:id/convert", requireRole(...salesWriters), validate({ params: idParams }), asyncHandler(async (req, res) => {
  const auth = getAuth(req);
  const result = await convertSalesOrder(auth.shopId, auth.userId, String(req.params.id));
  sendSuccess(res, result, 201);
}));

export const purchaseOrderRouter = Router();
purchaseOrderRouter.use(requireAuth, requireRole(...allRoles));

purchaseOrderRouter.get("/", validate({ query: orderQuerySchema }), asyncHandler(async (req, res) => {
  const query = req.query as unknown as import("zod").infer<typeof orderQuerySchema>;
  const where: Prisma.PurchaseOrderWhereInput = {
    shopId: getAuth(req).shopId,
    ...(query.status ? { status: query.status } : {}),
    ...(dateRange(query.startDate, query.endDate) ? { orderDate: dateRange(query.startDate, query.endDate) } : {}),
    ...(query.search ? { AND: searchTokens(query.search).map((token) => ({ OR: [
      insensitiveContains("orderNumber", token), insensitiveContains("notes", token),
      { supplier: { is: { OR: ["name", "contactPerson", "phone", "email", "gstin", "pan"].map((field) => insensitiveContains(field, token)) } } },
      { items: { some: { OR: [insensitiveContains("itemName", token), insensitiveContains("hsnCode", token), { item: { is: { OR: [insensitiveContains("name", token), insensitiveContains("sku", token), insensitiveContains("barcode", token)] } } }] } } },
      ...(Number.isFinite(Number(token)) ? [{ grandTotal: Number(token) }] : []),
    ] })) as Prisma.PurchaseOrderWhereInput[] } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.purchaseOrder.findMany({ where, include: purchaseOrderInclude, orderBy: [{ orderDate: query.sortOrder }, { sequence: query.sortOrder }], skip: (query.page - 1) * query.limit, take: query.limit }),
    prisma.purchaseOrder.count({ where }),
  ]);
  sendSuccess(res, paginated(items, total, query.page, query.limit));
}));

purchaseOrderRouter.get("/next-order-number", asyncHandler(async (req, res) => {
  const shop = await prisma.shop.findUnique({ where: { id: getAuth(req).shopId }, select: { purchaseOrderSequence: true } });
  if (!shop) throw new AppError("Shop not found", 404, "SHOP_NOT_FOUND");
  const sequence = shop.purchaseOrderSequence + 1;
  sendSuccess(res, { orderNumber: `PO-${String(sequence).padStart(6, "0")}`, sequence });
}));

purchaseOrderRouter.post("/", requireRole(...purchaseWriters), validate({ body: purchaseOrderCreateSchema }), asyncHandler(async (req, res) => {
  const auth = getAuth(req);
  const order = await createPurchaseOrder(auth.shopId, auth.userId, req.body);
  sendSuccess(res, { order }, 201);
}));

purchaseOrderRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => {
  const order = await prisma.purchaseOrder.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId }, include: purchaseOrderInclude });
  if (!order) throw new AppError("Purchase order not found", 404, "PURCHASE_ORDER_NOT_FOUND");
  sendSuccess(res, { order });
}));

const updatePurchaseOrderHandler = asyncHandler(async (req, res) => {
  const order = await updatePurchaseOrder(getAuth(req).shopId, String(req.params.id), req.body);
  sendSuccess(res, { order });
});
purchaseOrderRouter.put("/:id", requireRole(...purchaseWriters), validate({ params: idParams, body: purchaseOrderUpdateSchema }), updatePurchaseOrderHandler);
purchaseOrderRouter.patch("/:id", requireRole(...purchaseWriters), validate({ params: idParams, body: purchaseOrderUpdateSchema }), updatePurchaseOrderHandler);

const cancelPurchaseOrder = asyncHandler(async (req, res) => {
  const order = await updatePurchaseOrder(getAuth(req).shopId, String(req.params.id), { status: "CANCELLED" });
  sendSuccess(res, { order });
});
purchaseOrderRouter.post("/:id/cancel", requireRole(...purchaseWriters), validate({ params: idParams }), cancelPurchaseOrder);
purchaseOrderRouter.patch("/:id/cancel", requireRole(...purchaseWriters), validate({ params: idParams }), cancelPurchaseOrder);

purchaseOrderRouter.post("/:id/fulfill", requireRole(...purchaseWriters), validate({ params: idParams, body: orderFulfillmentSchema }), asyncHandler(async (req, res) => {
  const result = await fulfillPurchaseOrder(getAuth(req).shopId, getAuth(req).userId, String(req.params.id), req.body);
  sendSuccess(res, result, 201);
}));

purchaseOrderRouter.post("/:id/convert", requireRole(...purchaseWriters), validate({ params: idParams }), asyncHandler(async (req, res) => {
  const auth = getAuth(req);
  const result = await convertPurchaseOrder(auth.shopId, auth.userId, String(req.params.id));
  sendSuccess(res, result, 201);
}));
