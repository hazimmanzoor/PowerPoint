import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateInvoice } from "../src/utils/gst";
import { calculateBill } from "../../web/src/lib/utils";

/** Small seeded generator, so a failing bill can be reproduced from its number. */
function generator(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}
const items = Array.from({ length: 8 }, (_, index) => ({
  id: `item-${index}`, name: `Item ${index}`, hsnCode: null, unit: "PCS", gstRate: 18, purchasePrice: 0,
}));

test("the web app and the API calculate the same totals", () => {
  for (let bill = 1; bill <= 5000; bill += 1) {
    const next = generator(bill);
    const pick = <T,>(values: T[]) => values[Math.floor(next() * values.length)];
    const lines = items.slice(0, 1 + Math.floor(next() * items.length)).map((item) => {
      const quantity = pick([1, 2, 7, 0.5, 1.15, 2.375, Math.round(next() * 50000) / 1000]);
      const rate = Math.round(next() * pick([1000, 100000, 2500000])) / 100;
      const gross = Math.round(quantity * rate * 100) / 100;
      return { itemId: item.id, quantity: quantity || 1, rate, discount: pick([0, 0, Math.floor(gross * next() * 50) / 100]), gstRate: pick([0, 0.25, 3, 5, 12, 18, 28]) };
    });
    const value = lines.reduce((total, line) => total + line.quantity * line.rate - line.discount, 0);
    const discount = pick([0, 0, Math.floor(value * next() * 40) / 100]);
    const inter = next() > 0.6;
    const roundOff = next() > 0.3;

    const api = calculateInvoice(lines, items, inter ? "INTER" : "INTRA", discount, roundOff);
    const web = calculateBill(
      lines.map((line) => ({ ...line, name: "", hsnCode: "", unit: "PCS" })),
      inter ? "INTER_STATE" : "INTRA_STATE", discount, roundOff,
    );
    assert.deepEqual(
      [web.subTotal, web.taxableAmount, web.cgst, web.sgst, web.igst, web.totalGst, web.roundOff, web.grandTotal, web.totalDiscount],
      [api.subtotal, api.taxableAmount, api.cgstAmount, api.sgstAmount, api.igstAmount, api.totalGst, api.roundOff, api.grandTotal, api.discount].map(Number),
      `bill ${bill}`,
    );
    assert.deepEqual(web.lines.map((line) => line.amount), api.lines.map((line) => Number(line.totalAmount)), `lines of bill ${bill}`);
  }
});
