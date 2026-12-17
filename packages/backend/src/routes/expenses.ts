import { Prisma } from "@prisma/client";
import { Decimal } from "decimal.js";
import { Router } from "express";
import { prisma } from "../db";
import { allRoles, financeWriters, requireAuth, requireRole } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { userSummarySelect } from "../services/common";
import { getAuth } from "../types";
import { AppError } from "../utils/errors";
import { dateRange } from "../utils/dates";
import { money } from "../utils/money";
import { insensitiveContains, searchTokens } from "../utils/search";
import { asyncHandler, paginated, sendSuccess } from "../utils/response";
import { dateQuery, idParams } from "../validations/common";
import { expenseCreateSchema, expenseQuerySchema, expenseUpdateSchema } from "../validations/expense";

const expenseInclude = { createdBy: { select: userSummarySelect } } satisfies Prisma.ExpenseInclude;
export const expenseRouter = Router();
expenseRouter.use(requireAuth, requireRole(...allRoles));

expenseRouter.get("/", validate({ query: expenseQuerySchema }), asyncHandler(async (req, res) => {
  const query = req.query as unknown as import("zod").infer<typeof expenseQuerySchema>;
  const expenseCategories = ["RENT", "SALARY", "UTILITIES", "ELECTRICITY", "INTERNET", "TRANSPORT", "MARKETING", "MAINTENANCE", "OFFICE_SUPPLIES", "PROFESSIONAL_FEES", "TAXES", "INSURANCE", "OTHER"];
  const where: Prisma.ExpenseWhereInput = {
    shopId: getAuth(req).shopId,
    ...(query.category ? { category: query.category } : {}),
    ...(query.paymentMode ? { paymentMode: query.paymentMode } : {}),
    ...(dateRange(query.startDate, query.endDate) ? { expenseDate: dateRange(query.startDate, query.endDate) } : {}),
    ...(query.search ? { AND: searchTokens(query.search).map((token) => ({ OR: [
      insensitiveContains("description", token), insensitiveContains("vendor", token), insensitiveContains("reference", token),
      ...(expenseCategories.includes(token.trim().toUpperCase().replace(/[\s-]+/g, "_")) ? [{ category: token.trim().toUpperCase().replace(/[\s-]+/g, "_") as never }] : []),
      ...(Number.isFinite(Number(token)) ? [{ amount: Number(token) }] : []),
    ] })) as Prisma.ExpenseWhereInput[] } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.expense.findMany({ where, include: expenseInclude, orderBy: [{ expenseDate: query.sortOrder }, { createdAt: query.sortOrder }], skip: (query.page - 1) * query.limit, take: query.limit }),
    prisma.expense.count({ where }),
  ]);
  sendSuccess(res, paginated(items, total, query.page, query.limit));
}));

expenseRouter.get("/category-summary", validate({ query: dateQuery }), asyncHandler(async (req, res) => {
  const query = req.query as unknown as import("zod").infer<typeof dateQuery>;
  const expenses = await prisma.expense.findMany({ where: { shopId: getAuth(req).shopId, ...(dateRange(query.startDate, query.endDate) ? { expenseDate: dateRange(query.startDate, query.endDate) } : {}) }, select: { category: true, amount: true } });
  const groups = new Map<string, { category: string; amount: Decimal; count: number }>();
  for (const expense of expenses) {
    const group = groups.get(expense.category) ?? { category: expense.category, amount: new Decimal(0), count: 0 };
    group.amount = group.amount.plus(expense.amount);
    group.count += 1;
    groups.set(expense.category, group);
  }
  const items = [...groups.values()].map((group) => ({ ...group, amount: money(group.amount) })).sort((a, b) => b.amount.minus(a.amount).toNumber());
  sendSuccess(res, { items, total: money(items.reduce((total, item) => total.plus(item.amount), new Decimal(0))) });
}));

expenseRouter.post("/", requireRole(...financeWriters), validate({ body: expenseCreateSchema }), asyncHandler(async (req, res) => {
  const auth = getAuth(req);
  const expense = await prisma.expense.create({ data: { ...req.body, shopId: auth.shopId, createdById: auth.userId }, include: expenseInclude });
  sendSuccess(res, { expense }, 201);
}));

expenseRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => {
  const expense = await prisma.expense.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId }, include: expenseInclude });
  if (!expense) throw new AppError("Expense not found", 404, "EXPENSE_NOT_FOUND");
  sendSuccess(res, { expense });
}));

const update = asyncHandler(async (req: import("express").Request, res: import("express").Response) => {
  const existing = await prisma.expense.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId } });
  if (!existing) throw new AppError("Expense not found", 404, "EXPENSE_NOT_FOUND");
  const expense = await prisma.expense.update({ where: { id: existing.id }, data: req.body, include: expenseInclude });
  sendSuccess(res, { expense });
});
expenseRouter.put("/:id", requireRole(...financeWriters), validate({ params: idParams, body: expenseUpdateSchema }), update);
expenseRouter.patch("/:id", requireRole(...financeWriters), validate({ params: idParams, body: expenseUpdateSchema }), update);
expenseRouter.delete("/:id", requireRole(...financeWriters), validate({ params: idParams }), asyncHandler(async (req, res) => {
  const existing = await prisma.expense.findFirst({ where: { id: String(req.params.id), shopId: getAuth(req).shopId } });
  if (!existing) throw new AppError("Expense not found", 404, "EXPENSE_NOT_FOUND");
  await prisma.expense.delete({ where: { id: existing.id } });
  sendSuccess(res, { id: existing.id, deleted: true });
}));
