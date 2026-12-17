import { z } from "zod";
import { startOfDay } from "../utils/dates";
import { emptyToNull, gstinOrEmpty, moneyValue, nonNegativeMoney, optionalText, paginationQuery, queryBoolean, updateSchemaFor } from "./common";

const partyFields = {
  name: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(20).optional().nullable(),
  email: z.preprocess(emptyToNull, z.string().trim().toLowerCase().email().nullable()).optional(),
  gstin: gstinOrEmpty,
  pan: z.string().trim().toUpperCase().max(10).optional().nullable(),
  notes: optionalText,
  address: optionalText,
  city: z.string().trim().max(100).optional().nullable(),
  state: z.string().trim().max(100).optional().nullable(),
  stateCode: z.preprocess(emptyToNull, z.string().trim().regex(/^\d{2}$/, "State code must be 2 digits").nullable()).optional(),
  pincode: z.preprocess(emptyToNull, z.string().trim().regex(/^\d{6}$/, "PIN code must be 6 digits").nullable()).optional(),
  openingBalance: moneyValue.default(0),
  creditLimit: nonNegativeMoney.default(0),
  isActive: z.boolean().default(true),
};

export const customerCreateSchema = z.object(partyFields);
export const customerUpdateSchema = updateSchemaFor(customerCreateSchema);
export const supplierCreateSchema = z.object({
  ...partyFields,
  contactPerson: z.string().trim().max(150).optional().nullable(),
});
export const supplierUpdateSchema = updateSchemaFor(supplierCreateSchema);

export const partyQuerySchema = paginationQuery.extend({
  isActive: queryBoolean.optional(),
  hasBalance: queryBoolean.optional(),
});

export const creditLimitSchema = z.object({ creditLimit: nonNegativeMoney });
export const adjustCreditSchema = z.object({
  amount: moneyValue.refine((value) => value !== 0, "Adjustment amount cannot be zero"),
  notes: z.string().trim().max(1000).optional(),
  reference: z.string().trim().max(100).optional(),
  paymentDate: z.coerce.date().default(() => startOfDay()),
});
