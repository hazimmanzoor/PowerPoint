import { json, Router } from "express";
import { z } from "zod";
import { managers, requireAuth, requireRole } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { exportBackup, importBackup } from "../services/backup";
import { getAuth } from "../types";
import { AppError } from "../utils/errors";
import { asyncHandler, sendSuccess } from "../utils/response";

export const BACKUP_IMPORT_PATH = "/api/backup/import";
export const backupRouter = Router();
backupRouter.use(requireAuth);

backupRouter.get("/export", requireRole(...managers), asyncHandler(async (req, res) => {
  const backup = await exportBackup(getAuth(req).shopId);
  res.setHeader("Content-Disposition", `attachment; filename="electric-shop-backup-${new Date().toISOString().slice(0, 10)}.json"`);
  sendSuccess(res, { backup });
}));

backupRouter.post("/import", requireRole("OWNER"), json({ limit: "50mb" }), validate({ body: z.object({ confirm: z.literal(true).optional(), backup: z.unknown().optional(), data: z.unknown().optional() }).passthrough() }), asyncHandler(async (req, res) => {
  if (req.body.confirm !== true) throw new AppError("Set confirm:true to replace this shop's transactional data", 400, "CONFIRMATION_REQUIRED");
  const envelope = req.body.backup ?? req.body.data ?? req.body;
  const backup = envelope && typeof envelope === "object" && "backup" in envelope
    ? (envelope as { backup: unknown }).backup
    : envelope;
  const auth = getAuth(req);
  const result = await importBackup(auth.shopId, auth.userId, backup as Parameters<typeof importBackup>[2]);
  sendSuccess(res, result);
}));
