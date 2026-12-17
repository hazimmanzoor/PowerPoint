import { ExpenseCategory, PaymentMode } from "@prisma/client";
import { z } from "zod";
import { startOfDay } from "../utils/dates";
import { nonNegativeMoney, optionalText, paginationQuery, updateSchemaFor } from "./common";

export const expenseCreateSchema = z.object({
  category: z.enum(ExpenseCategory),
  amount: nonNegativeMoney.refine((value) => value > 0, "Amount must be greater than zero"),
  expenseDate: z.coerce.date().default(() => startOfDay()),
  description: optionalText,
  vendor: z.string().trim().max(200).optional().nullable(),
  paymentMode: z.enum(PaymentMode).default("CASH"),
  reference: z.string().trim().max(100).optional().nullable(),
});
export const expenseUpdateSchema = updateSchemaFor(expenseCreateSchema);
export const expenseQuerySchema = paginationQuery.extend({
  category: z.enum(ExpenseCategory).optional(),
  paymentMode: z.enum(PaymentMode).optional(),
});
