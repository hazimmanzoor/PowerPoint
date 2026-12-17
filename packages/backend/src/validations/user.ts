import { Role } from "@prisma/client";
import { z } from "zod";
import { passwordSchema } from "./auth";
import { updateSchemaFor } from "./common";

export const userCreateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(20).optional().nullable(),
  password: passwordSchema,
  role: z.enum(Role).default("STAFF"),
  isActive: z.boolean().default(true),
});
export const userUpdateSchema = updateSchemaFor(userCreateSchema.omit({ password: true }));
export const resetPasswordSchema = z.object({ newPassword: passwordSchema });
