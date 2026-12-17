import { z } from "zod";
import { emptyToNull, gstinOrEmpty, optionalText } from "./common";
import { isSafeImageAsset } from "../security/assets";

const imageAsset = z.preprocess(
  (value) => value === "" ? null : value,
  z.string().trim().max(1_000_000).refine(isSafeImageAsset, "Use a bounded PNG upload, HTTPS image URL, or same-site root-relative image path").optional().nullable(),
);

export const shopUpdateSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  legalName: optionalText,
  pan: z.string().trim().toUpperCase().max(10).optional().nullable(),
  website: z.preprocess((value) => value === "" ? null : value, z.string().trim().url().max(500).optional().nullable()),
  bankName: optionalText,
  bankAccountName: optionalText,
  bankAccountNumber: optionalText,
  bankIfsc: z.string().trim().toUpperCase().max(11).optional().nullable(),
  bankBranch: optionalText,
  upiId: optionalText,
  email: z.preprocess(emptyToNull, z.string().trim().toLowerCase().email().nullable()).optional(),
  phone: z.string().trim().max(20).optional().nullable(),
  gstin: gstinOrEmpty,
  address: optionalText,
  city: z.string().trim().max(100).optional().nullable(),
  state: z.string().trim().max(100).optional().nullable(),
  stateCode: z.preprocess(emptyToNull, z.string().trim().regex(/^\d{2}$/, "State code must be 2 digits").nullable()).optional(),
  pincode: z.preprocess(emptyToNull, z.string().trim().regex(/^\d{6}$/, "PIN code must be 6 digits").nullable()).optional(),
  logoUrl: imageAsset,
  upiQrUrl: imageAsset,
  invoicePrefix: z.string().trim().min(1).max(20).regex(/^[A-Za-z0-9/-]+$/).optional(),
  purchasePrefix: z.string().trim().min(1).max(20).regex(/^[A-Za-z0-9/-]+$/).optional(),
});
