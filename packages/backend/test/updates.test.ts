import assert from "node:assert/strict";
import { test } from "node:test";
import { dateRange, endOfDay, startOfDay, startOfMonth } from "../src/utils/dates";
import { expenseUpdateSchema } from "../src/validations/expense";
import { itemCreateSchema, itemUpdateSchema } from "../src/validations/item";
import { purchaseOrderUpdateSchema, salesOrderUpdateSchema } from "../src/validations/order";
import { customerUpdateSchema, partyQuerySchema, supplierUpdateSchema } from "../src/validations/party";
import { purchaseUpdateSchema } from "../src/validations/purchase";
import { saleCreateSchema, saleUpdateSchema } from "../src/validations/sale";
import { userUpdateSchema } from "../src/validations/user";

test("an update only contains the fields the client sent", () => {
  assert.deepEqual(itemUpdateSchema.parse({ isActive: false }), { isActive: false });
  assert.deepEqual(itemUpdateSchema.parse({ stock: 4 }), { stock: 4 });
  assert.deepEqual(customerUpdateSchema.parse({ phone: "9000000001" }), { phone: "9000000001" });
  assert.deepEqual(supplierUpdateSchema.parse({ contactPerson: "Ravi" }), { contactPerson: "Ravi" });
  assert.deepEqual(saleUpdateSchema.parse({ notes: "Site B" }), { notes: "Site B" });
  assert.deepEqual(purchaseUpdateSchema.parse({ notes: "Site B" }), { notes: "Site B" });
  assert.deepEqual(salesOrderUpdateSchema.parse({ status: "CONFIRMED" }), { status: "CONFIRMED" });
  assert.deepEqual(purchaseOrderUpdateSchema.parse({ status: "CANCELLED" }), { status: "CANCELLED" });
  assert.deepEqual(userUpdateSchema.parse({ name: "Asha" }), { name: "Asha" });
  assert.deepEqual(expenseUpdateSchema.parse({ amount: 10 }), { amount: 10 });
});

test("updates keep the create rules for the fields they do contain", () => {
  assert.equal(itemUpdateSchema.safeParse({ gstRate: 101 }).success, false);
  assert.equal(itemUpdateSchema.safeParse({ name: "" }).success, false);
  assert.equal(saleUpdateSchema.safeParse({ items: [] }).success, false);
  assert.equal(salesOrderUpdateSchema.safeParse({ status: "FULFILLED" }).success, false);
  assert.equal(userUpdateSchema.parse({ name: "Asha", password: "Secret123" } as object).hasOwnProperty("password"), false);
});

test("create schemas still fill in their defaults", () => {
  const item = itemCreateSchema.parse({ name: "Cable" });
  assert.equal(item.unit, "NOS");
  assert.equal(item.lowStockThreshold, 5);
  assert.equal(item.isActive, true);
});

test("an emptied field is stored as no value instead of being ignored or rejected", () => {
  for (const empty of ["", null]) {
    assert.deepEqual(itemUpdateSchema.parse({ hsnCode: empty }), { hsnCode: null });
    assert.deepEqual(customerUpdateSchema.parse({ gstin: empty, email: empty, pincode: empty }), { gstin: null, email: null, pincode: null });
    assert.deepEqual(saleUpdateSchema.parse({ dueDate: empty }), { dueDate: null });
    assert.deepEqual(salesOrderUpdateSchema.parse({ expectedDate: empty }), { expectedDate: null });
  }
  assert.equal(saleUpdateSchema.parse({ dueDate: "2026-12-31" }).dueDate?.toISOString(), "2026-12-31T00:00:00.000Z");
  assert.equal(saleUpdateSchema.safeParse({ dueDate: "not a date" }).success, false);
  assert.equal(customerUpdateSchema.safeParse({ gstin: "SHORT" }).success, false);
  assert.equal("dueDate" in saleCreateSchema.parse({
    invoiceDate: "2026-12-16", gstType: "INTRA", paymentType: "CASH", items: [{ custom: true, name: "Fitting", quantity: 1, rate: 10 }],
  }), false);
});

test("an empty date filter means no filter", () => {
  const query = partyQuerySchema.parse({ startDate: "", endDate: "" });
  assert.equal(query.startDate, undefined);
  assert.equal(dateRange(query.startDate, query.endDate), undefined);
});

test("date ranges include the whole last day", () => {
  const day = new Date("2026-12-16T00:00:00.000Z");
  assert.equal(endOfDay(day).toISOString(), "2026-12-16T23:59:59.999Z");
  assert.deepEqual(dateRange(day, day), { gte: day, lte: new Date("2026-12-16T23:59:59.999Z") });
});

test("today follows the calendar in India, whatever the server's clock is set to", () => {
  const justAfterMidnightInIndia = new Date("2026-11-30T19:00:00.000Z");
  assert.equal(startOfDay(justAfterMidnightInIndia).toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(startOfMonth(justAfterMidnightInIndia).toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(startOfMonth(new Date("2026-12-16T12:00:00.000Z")).toISOString(), "2026-12-01T00:00:00.000Z");
});
