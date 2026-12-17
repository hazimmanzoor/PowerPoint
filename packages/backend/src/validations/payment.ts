import { PartyType, PaymentDirection, PaymentMode } from "@prisma/client";
import { z } from "zod";
import { startOfDay } from "../utils/dates";
import { nonNegativeMoney, objectId, optionalDate, optionalText, paginationQuery } from "./common";

const paymentFields = z.object({
  partyType: z.enum(PartyType),
  customerId: objectId.optional().nullable(),
  supplierId: objectId.optional().nullable(),
  saleId: objectId.optional().nullable(),
  purchaseId: objectId.optional().nullable(),
  direction: z.enum([PaymentDirection.RECEIPT, PaymentDirection.PAYMENT]).optional(),
  type: z.enum([PaymentDirection.RECEIPT, PaymentDirection.PAYMENT]).optional(),
  amount: nonNegativeMoney.refine((value) => value > 0, "Amount must be greater than zero"),
  paymentDate: z.coerce.date().default(() => startOfDay()),
  paymentMode: z.enum(PaymentMode).default("CASH"),
  reference: z.string().trim().max(100).optional().nullable(),
  notes: optionalText,
}).superRefine((value, context) => {
  if (value.partyType === "CUSTOMER" && !value.customerId && !value.saleId) {
    context.addIssue({ code: "custom", message: "customerId is required for a customer payment", path: ["customerId"] });
  }
  if (value.partyType === "SUPPLIER" && !value.supplierId && !value.purchaseId) {
    context.addIssue({ code: "custom", message: "supplierId is required for a supplier payment", path: ["supplierId"] });
  }
  if (value.partyType === "CUSTOMER" && value.purchaseId) {
    context.addIssue({ code: "custom", message: "A customer payment cannot be linked to a purchase", path: ["purchaseId"] });
  }
  if (value.partyType === "SUPPLIER" && value.saleId) {
    context.addIssue({ code: "custom", message: "A supplier payment cannot be linked to a sale", path: ["saleId"] });
  }
});

export const paymentCreateSchema = paymentFields;
export const paymentUpdateSchema = z.object({
  partyType: z.enum(PartyType).optional(),
  customerId: objectId.optional().nullable(),
  supplierId: objectId.optional().nullable(),
  saleId: objectId.optional().nullable(),
  purchaseId: objectId.optional().nullable(),
  direction: z.enum([PaymentDirection.RECEIPT, PaymentDirection.PAYMENT]).optional(),
  type: z.enum([PaymentDirection.RECEIPT, PaymentDirection.PAYMENT]).optional(),
  amount: nonNegativeMoney.refine((value) => value > 0).optional(),
  paymentDate: z.coerce.date().optional(),
  paymentMode: z.enum(PaymentMode).optional(),
  reference: z.string().trim().max(100).optional().nullable(),
  notes: optionalText,
});

export const paymentQuerySchema = paginationQuery.extend({
  partyType: z.enum(PartyType).optional(),
  customerId: objectId.optional(),
  supplierId: objectId.optional(),
  direction: z.enum(PaymentDirection).optional(),
  paymentMode: z.enum(PaymentMode).optional(),
});
