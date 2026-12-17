import type { PartyType } from "@prisma/client";
import { Router, type Request, type Response } from "express";
import { prisma } from "../db";
import { allRoles, financeWriters, managers, requireAuth, requireRole, salesWriters } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { adjustPartyCredit } from "../services/payments";
import { partyStatement } from "../services/statements";
import { getAuth } from "../types";
import { AppError } from "../utils/errors";
import { decimal, number } from "../utils/money";
import { tokenSearchClauses } from "../utils/search";
import { asyncHandler, paginated, sendSuccess } from "../utils/response";
import { dateQuery, idParams } from "../validations/common";
import { adjustCreditSchema, creditLimitSchema, customerCreateSchema, customerUpdateSchema, partyQuerySchema, supplierCreateSchema, supplierUpdateSchema } from "../validations/party";

export function createPartyRouter(partyType: PartyType): Router {
  const router = Router();
  const delegate = (prisma as unknown as Record<string, any>)[partyType === "CUSTOMER" ? "customer" : "supplier"];
  const createSchema = partyType === "CUSTOMER" ? customerCreateSchema : supplierCreateSchema;
  const updateSchema = partyType === "CUSTOMER" ? customerUpdateSchema : supplierUpdateSchema;
  const writers = partyType === "CUSTOMER" ? salesWriters : financeWriters;
  const label = partyType === "CUSTOMER" ? "Customer" : "Supplier";
  router.use(requireAuth, requireRole(...allRoles));

  /** How much a customer may owe is up to managers. Staff edit customers too, so those fields are checked here as well. */
  const checkAccountFields = (req: Request, existing = { creditLimit: 0, openingBalance: 0 }) => {
    if (partyType !== "CUSTOMER" || managers.includes(getAuth(req).role)) return;
    for (const field of ["creditLimit", "openingBalance"] as const) {
      if (req.body[field] !== undefined && !decimal(req.body[field]).equals(existing[field])) {
        throw new AppError("Only the owner or a manager can set credit limits and opening balances", 403, "MANAGER_REQUIRED");
      }
    }
  };

  router.get("/", validate({ query: partyQuerySchema }), asyncHandler(async (req, res) => {
    const query = req.query as unknown as import("zod").infer<typeof partyQuerySchema>;
    const searchableFields = partyType === "CUSTOMER"
      ? ["name", "phone", "email", "gstin", "pan", "address", "city", "state", "stateCode", "pincode", "notes"]
      : ["name", "contactPerson", "phone", "email", "gstin", "pan", "address", "city", "state", "stateCode", "pincode", "notes"];
    const where: Record<string, unknown> = {
      shopId: getAuth(req).shopId,
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.hasBalance !== undefined ? { balance: query.hasBalance ? { not: 0 } : 0 } : {}),
      ...(query.search ? { AND: tokenSearchClauses(searchableFields, query.search) } : {}),
    };
    const [items, total] = await Promise.all([
      delegate.findMany({ where, orderBy: { createdAt: query.sortOrder }, skip: (query.page - 1) * query.limit, take: query.limit }),
      delegate.count({ where }),
    ]);
    sendSuccess(res, paginated(items, total, query.page, query.limit));
  }));

  router.post("/", requireRole(...writers), validate({ body: createSchema }), asyncHandler(async (req, res) => {
    checkAccountFields(req);
    const input = { ...req.body, stateCode: req.body.stateCode ?? req.body.gstin?.slice(0, 2) };
    const item = await delegate.create({ data: { ...input, shopId: getAuth(req).shopId, balance: input.openingBalance ?? 0 } });
    sendSuccess(res, { [partyType.toLowerCase()]: item }, 201);
  }));

  router.get("/:id/statement", validate({ params: idParams, query: dateQuery }), asyncHandler(async (req, res) => {
    const query = req.query as unknown as import("zod").infer<typeof dateQuery>;
    const statement = await partyStatement(getAuth(req).shopId, partyType, String(req.params.id), query.startDate, query.endDate);
    sendSuccess(res, statement);
  }));

  const setCreditLimit = asyncHandler(async (req: Request, res: Response) => {
    const existing = await delegate.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId } });
    if (!existing) throw new AppError(`${label} not found`, 404, "PARTY_NOT_FOUND");
    const item = await delegate.update({ where: { id: existing.id }, data: { creditLimit: req.body.creditLimit } });
    sendSuccess(res, { [partyType.toLowerCase()]: item });
  });
  router.put("/:id/credit-limit", requireRole(...managers), validate({ params: idParams, body: creditLimitSchema }), setCreditLimit);
  router.patch("/:id/credit-limit", requireRole(...managers), validate({ params: idParams, body: creditLimitSchema }), setCreditLimit);

  router.post("/:id/adjust-credit", requireRole(...managers), validate({ params: idParams, body: adjustCreditSchema }), asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const payment = await adjustPartyCredit(auth.shopId, auth.userId, partyType, String(req.params.id), req.body);
    sendSuccess(res, { payment }, 201);
  }));

  router.get("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => {
    const item = await delegate.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId } });
    if (!item) throw new AppError(`${label} not found`, 404, "PARTY_NOT_FOUND");
    sendSuccess(res, { [partyType.toLowerCase()]: item });
  }));

  const update = asyncHandler(async (req: Request, res: Response) => {
    const existing = await delegate.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId } });
    if (!existing) throw new AppError(`${label} not found`, 404, "PARTY_NOT_FOUND");
    checkAccountFields(req, existing);
    const input = { ...req.body };
    if (input.gstin && input.stateCode === undefined) input.stateCode = input.gstin.slice(0, 2);
    const data: Record<string, unknown> = { ...input };
    if (input.openingBalance !== undefined) {
      // Added to whatever the balance is by then, so a bill saved at the same moment is not lost.
      data.balance = { increment: number(decimal(input.openingBalance).minus(existing.openingBalance)) };
    }
    const item = await delegate.update({ where: { id: existing.id }, data });
    sendSuccess(res, { [partyType.toLowerCase()]: item });
  });
  router.put("/:id", requireRole(...writers), validate({ params: idParams, body: updateSchema }), update);
  router.patch("/:id", requireRole(...writers), validate({ params: idParams, body: updateSchema }), update);

  router.delete("/:id", requireRole(...managers), validate({ params: idParams }), asyncHandler(async (req, res) => {
    const existing = await delegate.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId } });
    if (!existing) throw new AppError(`${label} not found`, 404, "PARTY_NOT_FOUND");
    await delegate.update({ where: { id: existing.id }, data: { isActive: false } });
    sendSuccess(res, { id: existing.id, deleted: true, isActive: false });
  }));
  return router;
}
