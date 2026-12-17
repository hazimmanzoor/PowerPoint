import { GstType, PaymentMode, PaymentStatus, PaymentType, PurchaseStatus } from "@prisma/client";
import { z } from "zod";
import { clearableDate, nonNegativeMoney, objectId, optionalText, paginationQuery, queryBoolean, updateSchemaFor } from "./common";

export const purchaseLineSchema = z.object({
  itemId: objectId,
  quantity: z.coerce.number().finite().positive().max(1_000_000),
  rate: nonNegativeMoney,
  discount: nonNegativeMoney.default(0),
  gstRate: nonNegativeMoney.max(100).optional(),
});

export const purchaseCreateSchema = z.object({
  supplierId: objectId,
  billNumber: z.string().trim().min(1).max(80).optional(),
  supplierBillNumber: z.string().trim().max(80).optional().nullable(),
  billDate: z.coerce.date(),
  dueDate: clearableDate,
  gstType: z.enum(GstType),
  paymentType: z.enum(PaymentType),
  status: z.enum([PurchaseStatus.DRAFT, PurchaseStatus.COMPLETED]).optional(),
  paymentMode: z.enum(PaymentMode).optional().nullable(),
  paidAmount: nonNegativeMoney.optional(),
  discount: nonNegativeMoney.default(0),
  notes: optionalText,
  items: z.array(purchaseLineSchema).min(1).max(200),
});

export const purchaseUpdateSchema = updateSchemaFor(purchaseCreateSchema);

export const purchaseQuerySchema = paginationQuery.extend({
  supplierId: objectId.optional(),
  status: z.enum(PurchaseStatus).optional(),
  paymentStatus: z.enum(PaymentStatus).optional(),
  paymentType: z.enum(PaymentType).optional(),
  gstType: z.enum(GstType).optional(),
  hasBalance: queryBoolean.optional(),
});
