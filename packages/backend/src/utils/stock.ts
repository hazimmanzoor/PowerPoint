import { decimal, type Numeric } from "./money";

/** A level of 0 turns the warning off, as for labour and other services that are never in stock. */
export function isLowStock(item: { stock: Numeric; lowStockThreshold: Numeric }): boolean {
  return decimal(item.lowStockThreshold).gt(0) && decimal(item.stock).lte(item.lowStockThreshold);
}
