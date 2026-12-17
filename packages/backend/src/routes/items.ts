import { Prisma } from "@prisma/client";
import { Decimal } from "decimal.js";
import { Router } from "express";
import { prisma, runTransaction } from "../db";
import { allRoles, managers, requireAuth, requireRole } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { getAuth } from "../types";
import { AppError } from "../utils/errors";
import { isValidHsn, suggestHsnRate } from "../utils/hsn";
import { decimal, number, quantity } from "../utils/money";
import { insensitiveContains, searchTokens } from "../utils/search";
import { asyncHandler, paginated, sendSuccess } from "../utils/response";
import { isLowStock } from "../utils/stock";
import { bulkStockSchema, itemCreateSchema, itemQuerySchema, itemUpdateSchema } from "../validations/item";
import { idParams } from "../validations/common";

export const itemRouter = Router();
itemRouter.use(requireAuth, requireRole(...allRoles));
const barcodeKey = (value: string) => value.trim().toLocaleLowerCase("en-US");

itemRouter.get("/", validate({ query: itemQuerySchema }), asyncHandler(async (req, res) => {
  const { shopId } = getAuth(req);
  const query = req.query as unknown as import("zod").infer<typeof itemQuerySchema>;
  const where: Prisma.ItemWhereInput = {
    shopId,
    ...(query.category ? { category: query.category } : {}),
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(query.outOfStock ? { stock: 0 } : {}),
    ...(query.search ? { AND: searchTokens(query.search).map((token) => ({ OR: [
      insensitiveContains("name", token), insensitiveContains("description", token), insensitiveContains("sku", token),
      insensitiveContains("barcode", token), insensitiveContains("brand", token), insensitiveContains("hsnCode", token), insensitiveContains("category", token),
      ...(Number.isFinite(Number(token)) ? [{ stock: Number(token) }, { sellingPrice: Number(token) }, { purchasePrice: Number(token) }, { mrp: Number(token) }] : []),
    ] })) as Prisma.ItemWhereInput[] } : {}),
  };
  if (query.lowStock) {
    const all = await prisma.item.findMany({ where, orderBy: { name: "asc" } });
    const low = all.filter(isLowStock);
    const start = (query.page - 1) * query.limit;
    return sendSuccess(res, paginated(low.slice(start, start + query.limit), low.length, query.page, query.limit));
  }
  const [items, total] = await Promise.all([
    prisma.item.findMany({ where, orderBy: { createdAt: query.sortOrder }, skip: (query.page - 1) * query.limit, take: query.limit }),
    prisma.item.count({ where }),
  ]);
  sendSuccess(res, paginated(items, total, query.page, query.limit));
}));

itemRouter.get("/barcode/:barcode", asyncHandler(async (req, res) => {
  const { shopId } = getAuth(req);
  const barcode = String(req.params.barcode || "").trim();
  if (!barcode) throw new AppError("Barcode is required", 422, "BARCODE_REQUIRED");
  const item = await prisma.item.findFirst({ where: { shopId, barcode: { equals: barcode, mode: "insensitive" } } });
  if (!item) throw new AppError("No item uses this barcode", 404, "BARCODE_NOT_FOUND");
  sendSuccess(res, { item });
}));

itemRouter.get("/categories", asyncHandler(async (req, res) => {
  const { shopId } = getAuth(req);
  const items = await prisma.item.findMany({ where: { shopId, category: { not: null } }, select: { category: true } });
  const categories = [...new Set(items.map((item) => item.category).filter((value): value is string => Boolean(value)))].sort();
  sendSuccess(res, { categories });
}));

itemRouter.get("/low-stock", validate({ query: itemQuerySchema }), asyncHandler(async (req, res) => {
  const { shopId } = getAuth(req);
  const query = req.query as unknown as import("zod").infer<typeof itemQuerySchema>;
  const items = await prisma.item.findMany({ where: { shopId, isActive: true }, orderBy: { name: "asc" } });
  const low = items.filter(isLowStock);
  const start = (query.page - 1) * query.limit;
  sendSuccess(res, paginated(low.slice(start, start + query.limit), low.length, query.page, query.limit));
}));

itemRouter.get("/hsn-suggestion/:hsnCode", (req, res, next) => {
  try {
    if (!isValidHsn(String(req.params.hsnCode))) throw new AppError("HSN code must contain 4 to 8 digits", 422, "INVALID_HSN");
    sendSuccess(res, suggestHsnRate(String(req.params.hsnCode)));
  } catch (error) { next(error); }
});

itemRouter.post("/", requireRole(...managers), validate({ body: itemCreateSchema }), asyncHandler(async (req, res) => {
  const { shopId } = getAuth(req);
  const input = req.body as import("zod").infer<typeof itemCreateSchema>;
  if (input.sku) {
    const duplicate = await prisma.item.findFirst({ where: { shopId, sku: input.sku }, select: { id: true } });
    if (duplicate) throw new AppError("An item with this SKU already exists", 409, "SKU_EXISTS");
  }
  const { openingStock, ...fields } = input;
  let item;
  try {
    item = await runTransaction(async (tx) => {
      if (input.barcode?.trim()) {
        const barcode = input.barcode.trim();
        const duplicate = await tx.item.findFirst({ where: { shopId, barcode: { equals: barcode, mode: "insensitive" } }, select: { id: true, name: true, barcode: true } });
        if (duplicate) throw new AppError(`Barcode ${barcode} already belongs to “${duplicate.name}”`, 409, "BARCODE_EXISTS", { itemId: duplicate.id, itemName: duplicate.name, barcode: duplicate.barcode });
      }
      const created = await tx.item.create({ data: { ...fields, shopId, stock: openingStock ?? input.stock } });
      if (input.barcode?.trim()) await tx.barcodeAssignment.create({ data: { shopId, itemId: created.id, barcodeKey: barcodeKey(input.barcode) } });
      return created;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && input.barcode?.trim()) {
      const duplicate = await prisma.item.findFirst({ where: { shopId, barcode: { equals: input.barcode.trim(), mode: "insensitive" } }, select: { id: true, name: true, barcode: true } });
      if (duplicate) throw new AppError(`Barcode ${input.barcode.trim()} already belongs to “${duplicate.name}”`, 409, "BARCODE_EXISTS", { itemId: duplicate.id, itemName: duplicate.name, barcode: duplicate.barcode });
      throw new AppError("This barcode was assigned by another save. Search for the item and try again.", 409, "BARCODE_EXISTS");
    }
    throw error;
  }
  sendSuccess(res, { item }, 201);
}));

itemRouter.patch("/bulk-stock", requireRole(...managers), validate({ body: bulkStockSchema }), asyncHandler(async (req, res) => {
  const { shopId } = getAuth(req);
  const input = req.body as import("zod").infer<typeof bulkStockSchema>;
  const ids = input.updates.map((update) => (update.itemId ?? update.id) as string);
  const items = await runTransaction(async (tx) => {
    for (let index = 0; index < input.updates.length; index += 1) {
      const update = input.updates[index];
      const itemId = ids[index];
      const item = await tx.item.findFirst({ where: { id: itemId, shopId } });
      if (!item) throw new AppError(`Item ${itemId} not found`, 404, "ITEM_NOT_FOUND");
      const value = quantity(update.quantity);
      let stock: Decimal;
      if (update.mode === "SET") {
        if (value.lt(0)) throw new AppError("Stock cannot be negative", 422, "NEGATIVE_STOCK");
        stock = value;
      } else {
        stock = update.mode === "INCREMENT" ? decimal(item.stock).plus(value) : decimal(item.stock).minus(value);
        if (stock.lt(0)) throw new AppError(`Insufficient stock for ${item.name}`, 409, "INSUFFICIENT_STOCK");
      }
      await tx.item.update({ where: { id: item.id }, data: { stock: number(stock) } });
    }
    return tx.item.findMany({ where: { shopId, id: { in: ids } } });
  });
  sendSuccess(res, { items });
}));

itemRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => {
  const item = await prisma.item.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId } });
  if (!item) throw new AppError("Item not found", 404, "ITEM_NOT_FOUND");
  sendSuccess(res, { item });
}));

async function updateItem(req: import("express").Request, res: import("express").Response) {
  const { shopId } = getAuth(req);
  const input = req.body as import("zod").infer<typeof itemUpdateSchema>;
  const { openingStock, ...fields } = input;
  let item;
  try {
    item = await runTransaction(async (tx) => {
      const existing = await tx.item.findFirst({ where: { id: String(req.params.id), shopId } });
      if (!existing) throw new AppError("Item not found", 404, "ITEM_NOT_FOUND");
      if (input.sku) {
        const duplicateSku = await tx.item.findFirst({ where: { shopId, sku: input.sku, id: { not: existing.id } }, select: { id: true } });
        if (duplicateSku) throw new AppError("An item with this SKU already exists", 409, "SKU_EXISTS");
      }
      const nextBarcode = input.barcode?.trim() || "";
      if (input.barcode !== undefined && nextBarcode) {
        const barcode = nextBarcode;
        const duplicate = await tx.item.findFirst({ where: { shopId, barcode: { equals: barcode, mode: "insensitive" }, id: { not: existing.id } }, select: { id: true, name: true, barcode: true } });
        if (duplicate) throw new AppError(`Barcode ${barcode} already belongs to “${duplicate.name}”`, 409, "BARCODE_EXISTS", { itemId: duplicate.id, itemName: duplicate.name, barcode: duplicate.barcode });
      }
      if (input.barcode !== undefined) {
        await tx.barcodeAssignment.deleteMany({ where: { shopId, itemId: existing.id } });
        if (nextBarcode) await tx.barcodeAssignment.create({ data: { shopId, itemId: existing.id, barcodeKey: barcodeKey(nextBarcode) } });
      }
      return tx.item.update({ where: { id: existing.id }, data: { ...fields, ...(openingStock !== undefined ? { stock: openingStock } : {}) } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && input.barcode?.trim()) {
      const duplicate = await prisma.item.findFirst({ where: { shopId, barcode: { equals: input.barcode.trim(), mode: "insensitive" }, id: { not: String(req.params.id) } }, select: { id: true, name: true, barcode: true } });
      if (duplicate) throw new AppError(`Barcode ${input.barcode.trim()} already belongs to “${duplicate.name}”`, 409, "BARCODE_EXISTS", { itemId: duplicate.id, itemName: duplicate.name, barcode: duplicate.barcode });
    }
    throw error;
  }
  sendSuccess(res, { item });
}
itemRouter.put("/:id", requireRole(...managers), validate({ params: idParams, body: itemUpdateSchema }), asyncHandler(updateItem));
itemRouter.patch("/:id", requireRole(...managers), validate({ params: idParams, body: itemUpdateSchema }), asyncHandler(updateItem));

itemRouter.delete("/:id", requireRole(...managers), validate({ params: idParams }), asyncHandler(async (req, res) => {
  const item = await prisma.item.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId } });
  if (!item) throw new AppError("Item not found", 404, "ITEM_NOT_FOUND");
  await prisma.item.update({ where: { id: item.id }, data: { isActive: false } });
  sendSuccess(res, { id: item.id, deleted: true, isActive: false });
}));
