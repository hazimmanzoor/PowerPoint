import { z } from "zod";

export const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid id");
export const idParams = z.object({ id: objectId });
export const optionalText = z.string().trim().max(2000).optional().nullable();
export const queryBoolean = z.preprocess(
  (value) => value === "true" ? true : value === "false" ? false : value,
  z.boolean(),
);
const emptyToUndefined = (value: unknown) => (value === "" || value === null ? undefined : value);
/** An empty form field means "no value": stored as null, so a saved value can also be cleared. */
export const emptyToNull = (value: unknown) => (value === "" ? null : value);

/** For filters, where an empty value means "not filtered". */
export const optionalDate = z.preprocess(emptyToUndefined, z.coerce.date().optional()).optional();
/** For saved records, where an empty value removes the date. */
export const clearableDate = z.preprocess(emptyToNull, z.coerce.date().nullable()).optional();
export const moneyValue = z.coerce.number().finite().min(-1_000_000_000).max(1_000_000_000);
export const positiveMoney = z.coerce.number().finite().positive().max(1_000_000_000);
export const nonNegativeMoney = z.coerce.number().finite().min(0).max(1_000_000_000);
export const gstin = z.string().trim().toUpperCase().regex(/^[0-9A-Z]{15}$/, "GSTIN must be 15 alphanumeric characters");

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(20),
  search: z.string().trim().max(200).optional(),
  startDate: optionalDate,
  endDate: optionalDate,
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export const dateQuery = z.object({
  startDate: optionalDate,
  endDate: optionalDate,
});

export const gstinOrEmpty = z.preprocess(emptyToNull, gstin.nullable()).optional();
export const hsnCodeOrEmpty = z.preprocess(
  emptyToNull,
  z.string().trim().regex(/^\d{4,8}$/, "HSN code must contain 4 to 8 digits").nullable(),
).optional();

type WithoutDefault<Field> = Field extends z.ZodDefault<infer Inner> ? Inner : Field;
type UpdateShape<Shape extends z.ZodRawShape> = {
  -readonly [Key in keyof Shape]: z.ZodOptional<WithoutDefault<Shape[Key]>>;
};

/**
 * Turn a create schema into an update schema: every field is optional and create-time defaults
 * are dropped. `.partial()` alone keeps `.default()`, so saving one field would silently reset
 * every field the client left out.
 */
export function updateSchemaFor<Shape extends z.ZodRawShape>(schema: z.ZodObject<Shape>): z.ZodObject<UpdateShape<Shape>> {
  const fields = Object.entries(schema.shape).map(([key, field]) => {
    const base = field instanceof z.ZodDefault ? field.unwrap() : field;
    return [key, z.optional(base as z.ZodType)];
  });
  return z.object(Object.fromEntries(fields)) as unknown as z.ZodObject<UpdateShape<Shape>>;
}
