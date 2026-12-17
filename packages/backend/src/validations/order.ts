import { GstType, OrderStatus } from "@prisma/client";
import { z } from "zod";
import { clearableDate, nonNegativeMoney, objectId, optionalText, paginationQuery, updateSchemaFor } from "./common";
import { saleLineSchema } from "./sale";
import { purchaseLineSchema } from "./purchase";

const createStatus = z.enum([OrderStatus.DRAFT, OrderStatus.CONFIRMED]);
const updateStatus = z.enum([OrderStatus.DRAFT, OrderStatus.CONFIRMED, OrderStatus.CANCELLED]);
const orderFields = {
  orderDate: z.coerce.date(),
  expectedDate: clearableDate,
  gstType: z.enum(GstType),
  status: createStatus.optional(),
  discount: nonNegativeMoney.default(0),
  notes: optionalText,
};

export const salesOrderCreateSchema = z.object({
  ...orderFields,
  customerId: objectId.optional().nullable(),
  items: z.array(saleLineSchema).min(1).max(200),
});
export const salesOrderUpdateSchema = updateSchemaFor(salesOrderCreateSchema).extend({
  status: updateStatus.optional(),
});

export const purchaseOrderCreateSchema = z.object({
  ...orderFields,
  supplierId: objectId,
  items: z.array(purchaseLineSchema).min(1).max(200),
});
export const purchaseOrderUpdateSchema = updateSchemaFor(purchaseOrderCreateSchema).extend({
  status: updateStatus.optional(),
});

export const orderQuerySchema = paginationQuery.extend({
  status: z.enum(OrderStatus).optional(),
});

export const orderFulfillmentSchema = z.object({
  requestId: z.string().uuid(),
  items: z.array(z.object({
    orderItemId: objectId,
    quantity: z.coerce.number().finite().positive().max(1_000_000),
  })).min(1).max(200),
});
