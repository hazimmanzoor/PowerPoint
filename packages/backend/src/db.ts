import { Prisma, PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var __electricShopPrisma: PrismaClient | undefined;
}

export const prisma =
  globalThis.__electricShopPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.__electricShopPrisma = prisma;
}

const MAX_TRANSACTION_ATTEMPTS = 8;

export function isWriteConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";
}

/**
 * Run a transaction and retry it when another save touched the same record first. Every bill
 * updates the shop's number sequence, so two counters saving at once would otherwise fail.
 */
export async function runTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await prisma.$transaction(work, { timeout: 30_000, maxWait: 10_000 });
    } catch (error) {
      if (!isWriteConflict(error) || attempt === MAX_TRANSACTION_ATTEMPTS) throw error;
      const backoff = Math.min(25 * 2 ** attempt, 800);
      await new Promise((resolve) => setTimeout(resolve, backoff / 2 + Math.random() * backoff));
    }
  }
}
