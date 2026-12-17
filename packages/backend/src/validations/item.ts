import { Unit } from "@prisma/client";
import { z } from "zod";
import { hsnCodeOrEmpty, nonNegativeMoney, optionalText, paginationQuery, queryBoolean, updateSchemaFor } from "./common";

export const itemCreateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  sku: z.string().trim().max(80).optional().nullable(),
  barcode: z.string().trim().max(100).optional().nullable(),
  brand: z.string().trim().max(100).optional().nullable(),
  description: optionalText,
  category: z.string().trim().max(100).optional().nullable(),
  location: z.string().trim().max(150).optional().nullable(),
  hsnCode: hsnCodeOrEmpty,
  unit: z.enum(Unit).default("NOS"),
  purchasePrice: nonNegativeMoney.default(0),
  sellingPrice: nonNegativeMoney.default(0),
  wholesalePrice: nonNegativeMoney.default(0),
  mrp: nonNegativeMoney.optional().nullable(),
  gstRate: nonNegativeMoney.max(100).default(0),
  stock: nonNegativeMoney.default(0),
  openingStock: nonNegativeMoney.optional(),
  lowStockThreshold: nonNegativeMoney.default(5),
  isActive: z.boolean().default(true),
});

export const itemUpdateSchema = updateSchemaFor(itemCreateSchema);

export const itemQuerySchema = paginationQuery.extend({
  category: z.string().trim().optional(),
  lowStock: queryBoolean.optional(),
  outOfStock: queryBoolean.optional(),
  isActive: queryBoolean.optional(),
});

export const bulkStockSchema = z.object({
  updates: z.array(z.object({
    itemId: z.string().regex(/^[a-fA-F0-9]{24}$/).optional(),
    id: z.string().regex(/^[a-fA-F0-9]{24}$/).optional(),
    quantity: nonNegativeMoney,
    mode: z.enum(["SET", "INCREMENT", "DECREMENT"]).default("SET"),
    reason: z.string().trim().max(500).optional(),
  })).min(1).max(500),
}).superRefine((value, context) => {
  value.updates.forEach((update, index) => {
    if (!update.itemId && !update.id) {
      context.addIssue({ code: "custom", message: "itemId is required", path: ["updates", index, "itemId"] });
    }
  });
});
