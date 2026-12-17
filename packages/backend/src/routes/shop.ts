import { Decimal } from "decimal.js";
import { Router } from "express";
import { prisma } from "../db";
import { managers, requireAuth, requireRole } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { getAuth } from "../types";
import { AppError } from "../utils/errors";
import { decimal, money } from "../utils/money";
import { asyncHandler, sendSuccess } from "../utils/response";
import { isLowStock } from "../utils/stock";
import { shopUpdateSchema } from "../validations/shop";

export const shopRouter = Router();
shopRouter.use(requireAuth);

shopRouter.get("/", asyncHandler(async (req, res) => {
  const { shopId } = getAuth(req);
  const shop = await prisma.shop.findUnique({ where: { id: shopId }, include: { settings: true } });
  if (!shop) throw new AppError("Shop not found", 404, "SHOP_NOT_FOUND");
  sendSuccess(res, { shop });
}));

const updateShop = asyncHandler(async (req, res) => {
  const { shopId } = getAuth(req);
  const input = req.body as import("zod").infer<typeof shopUpdateSchema>;
  const data = { ...input };
  if (input.gstin && input.stateCode === undefined) data.stateCode = input.gstin.slice(0, 2);
  const shop = await prisma.shop.update({ where: { id: shopId }, data, include: { settings: true } });
  sendSuccess(res, { shop });
});
shopRouter.put("/", requireRole(...managers), validate({ body: shopUpdateSchema }), updateShop);
shopRouter.patch("/", requireRole(...managers), validate({ body: shopUpdateSchema }), updateShop);

shopRouter.get("/stats", asyncHandler(async (req, res) => {
  const { shopId } = getAuth(req);
  const [sales, purchases, customers, suppliers, items, customerBalances, supplierBalances, stockItems, recentSales] = await Promise.all([
    prisma.sale.aggregate({ where: { shopId, status: "COMPLETED" }, _sum: { grandTotal: true, balanceAmount: true }, _count: true }),
    prisma.purchase.aggregate({ where: { shopId, status: "COMPLETED" }, _sum: { grandTotal: true, balanceAmount: true }, _count: true }),
    prisma.customer.count({ where: { shopId, isActive: true } }),
    prisma.supplier.count({ where: { shopId, isActive: true } }),
    prisma.item.count({ where: { shopId, isActive: true } }),
    prisma.customer.aggregate({ where: { shopId }, _sum: { balance: true } }),
    prisma.supplier.aggregate({ where: { shopId }, _sum: { balance: true } }),
    prisma.item.findMany({ where: { shopId, isActive: true }, select: { id: true, stock: true, lowStockThreshold: true, purchasePrice: true, sellingPrice: true } }),
    prisma.sale.findMany({ where: { shopId }, include: { customer: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" }, take: 5 }),
  ]);
  const lowStockItems = stockItems.filter(isLowStock);
  const stockValue = money(stockItems.reduce((total, item) => total.plus(decimal(item.stock).times(item.purchasePrice)), new Decimal(0)));
  sendSuccess(res, {
    sales: { count: sales._count, total: sales._sum.grandTotal ?? 0, outstanding: sales._sum.balanceAmount ?? 0 },
    purchases: { count: purchases._count, total: purchases._sum.grandTotal ?? 0, outstanding: purchases._sum.balanceAmount ?? 0 },
    customers,
    suppliers,
    items,
    lowStockItems: lowStockItems.length,
    stockValue,
    customerOutstanding: customerBalances._sum.balance ?? 0,
    supplierOutstanding: supplierBalances._sum.balance ?? 0,
    recentSales,
  });
}));
