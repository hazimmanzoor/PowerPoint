import { Prisma } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { config } from "../config";
import { AppError } from "../utils/errors";
import { sendError } from "../utils/response";

export function notFound(req: Request, res: Response): Response {
  return sendError(res, `Route ${req.method} ${req.originalUrl} not found`, 404, "ROUTE_NOT_FOUND");
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): Response {
  if (error instanceof AppError) {
    return sendError(res, error.message, error.statusCode, error.code, error.details);
  }
  if (error instanceof ZodError) {
    return sendError(res, "Validation failed", 422, "VALIDATION_ERROR", error.flatten());
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return sendError(res, "A record with these unique values already exists", 409, "DUPLICATE_RECORD");
    }
    if (error.code === "P2025") {
      return sendError(res, "Record not found", 404, "NOT_FOUND");
    }
    if (error.code === "P2028") {
      return sendError(res, "The database transaction could not be completed", 409, "TRANSACTION_ERROR");
    }
    if (error.code === "P2034") {
      return sendError(res, "Another save was using the same record. Please try again.", 409, "WRITE_CONFLICT");
    }
  }
  if (error instanceof Prisma.PrismaClientValidationError) {
    return sendError(res, "Invalid database operation", 400, "DATABASE_VALIDATION_ERROR");
  }
  if (error instanceof SyntaxError && "body" in error) {
    return sendError(res, "Malformed JSON request body", 400, "INVALID_JSON");
  }
  if (error instanceof Error && "type" in error && error.type === "entity.too.large") {
    return sendError(res, "This upload is too large", 413, "PAYLOAD_TOO_LARGE");
  }
  const message = error instanceof Error ? error.message : "Internal server error";
  if (!config.isProduction) {
    const name = error instanceof Error ? error.name : "UnknownError";
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : undefined;
    console.error("Unhandled API error", { name, ...(code ? { code } : {}) });
  }
  return sendError(
    res,
    config.isProduction ? "Internal server error" : message,
    500,
    "INTERNAL_SERVER_ERROR",
  );
}
