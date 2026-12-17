import type { Prisma } from "@prisma/client";

export function dateRange(
  startDate?: Date,
  endDate?: Date,
): Prisma.DateTimeFilter | undefined {
  if (!startDate && !endDate) return undefined;
  return { ...(startDate ? { gte: startDate } : {}), ...(endDate ? { lte: endOfDay(endDate) } : {}) };
}

/** The last moment of the day a date filter names, so documents dated that day are included. */
export function endOfDay(date: Date): Date {
  const result = new Date(date);
  result.setUTCHours(23, 59, 59, 999);
  return result;
}

const shopCalendar = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

/**
 * Today's date in India as UTC midnight, which is how document dates are stored. Using the
 * server's own clock would show yesterday's figures until 5:30 am on a UTC host.
 */
export function startOfDay(now = new Date()): Date {
  return new Date(`${shopCalendar.format(now)}T00:00:00.000Z`);
}

export function startOfMonth(now = new Date()): Date {
  const result = startOfDay(now);
  result.setUTCDate(1);
  return result;
}
