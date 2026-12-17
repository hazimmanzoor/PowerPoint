import bcrypt from "bcryptjs";
import { prisma } from "./db";
import { createPayment } from "./services/payments";
import { createPurchase } from "./services/purchases";
import { createSale } from "./services/sales";

const credentials = [
  { name: "Power Point Owner", email: "owner@powerpoint.local", role: "OWNER" as const },
  { name: "Power Point Manager", email: "manager@powerpoint.local", role: "MANAGER" as const },
  { name: "Counter Staff", email: "staff@powerpoint.local", role: "STAFF" as const },
  { name: "Shop Accountant", email: "accountant@powerpoint.local", role: "ACCOUNTANT" as const },
];
const daysAgo = (days: number, hour = 10): Date => {
  const result = new Date();
  result.setDate(result.getDate() - days);
  result.setHours(hour, 30, 0, 0);
  return result;
};

async function clearDemoShop(shopId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // Orders go first: their lines point at the items, customers and suppliers below.
    await tx.salesOrderItem.deleteMany({ where: { shopId } });
    await tx.purchaseOrderItem.deleteMany({ where: { shopId } });
    await tx.salesOrder.deleteMany({ where: { shopId } });
    await tx.purchaseOrder.deleteMany({ where: { shopId } });
    await tx.payment.deleteMany({ where: { shopId } });
    await tx.saleItem.deleteMany({ where: { shopId } });
    await tx.purchaseItem.deleteMany({ where: { shopId } });
    await tx.sale.deleteMany({ where: { shopId } });
    await tx.purchase.deleteMany({ where: { shopId } });
    await tx.expense.deleteMany({ where: { shopId } });
    await tx.barcodeAssignment.deleteMany({ where: { shopId } });
    await tx.item.deleteMany({ where: { shopId } });
    await tx.customer.deleteMany({ where: { shopId } });
    await tx.supplier.deleteMany({ where: { shopId } });
    await tx.settings.deleteMany({ where: { shopId } });
    await tx.userSession.deleteMany({ where: { shopId } });
    await tx.user.deleteMany({ where: { shopId } });
    await tx.shop.deleteMany({ where: { id: shopId } });
  });
}

export async function seed(force = true): Promise<void> {
  if (!force) {
    const shopCount = await prisma.shop.count();
    if (shopCount > 0) {
      console.log("AUTO_SEED: database is not empty; skipping demo seed");
      return;
    }
  }
  const demoUsers = await prisma.user.findMany({ where: { email: { in: credentials.map((entry) => entry.email) } }, select: { shopId: true } });
  const namedShop = await prisma.shop.findFirst({ where: { name: "Power Point Electricals" }, select: { id: true } });
  const shopIds = [...new Set([...demoUsers.map((user) => user.shopId), ...(namedShop ? [namedShop.id] : [])])];
  for (const shopId of shopIds) await clearDemoShop(shopId);

  const shop = await prisma.shop.create({
    data: {
      name: "Power Point Electricals",
      email: "powerpoint@example.com",
      phone: "+91 9876543210",
      gstin: "27AAACP1234K1Z5",
      address: "Shop 12, Main Market, Near City Power House",
      city: "Pune",
      state: "Maharashtra",
      stateCode: "27",
      pincode: "411001",
      invoicePrefix: "INV",
      purchasePrefix: "PB",
    },
  });
  const password = await bcrypt.hash("Demo@123", 12);
  const users = await Promise.all(credentials.map((entry) => prisma.user.create({
    data: { ...entry, password, shopId: shop.id, phone: "+91 9876543210" },
  })));
  const owner = users[0];
  await prisma.settings.create({
    data: {
      shopId: shop.id,
      defaultGstRate: 0,
      roundOff: true,
      lowStockAlert: true,
      invoiceFooter: "Thank you for shopping with Power Point Electricals!",
      termsAndConditions: "Goods once sold will be accepted for return within 7 days with the original invoice. Warranty is subject to manufacturer terms.",
      backupFrequency: "WEEKLY",
    },
  });

  const itemData = [
    { name: "Polycab 1.5 sq mm Copper Wire 90m", sku: "WIRE-PC-15", category: "Wires & Cables", hsnCode: "854411", unit: "ROLL" as const, purchasePrice: 1425, sellingPrice: 1699, mrp: 1899, gstRate: 18, stock: 8, lowStockThreshold: 5 },
    { name: "Finolex 2.5 sq mm Copper Wire 90m", sku: "WIRE-FN-25", category: "Wires & Cables", hsnCode: "854419", unit: "ROLL" as const, purchasePrice: 2250, sellingPrice: 2599, mrp: 2799, gstRate: 18, stock: 6, lowStockThreshold: 4 },
    { name: "Anchor Roma 6A Modular Switch", sku: "SW-AN-6A", category: "Switches", hsnCode: "853650", unit: "NOS" as const, purchasePrice: 58, sellingPrice: 85, mrp: 99, gstRate: 18, stock: 45, lowStockThreshold: 20 },
    { name: "Legrand Myrius 16A Socket", sku: "SOC-LG-16A", category: "Switches & Sockets", hsnCode: "853669", unit: "NOS" as const, purchasePrice: 148, sellingPrice: 205, mrp: 230, gstRate: 18, stock: 24, lowStockThreshold: 12 },
    { name: "Philips 9W LED Bulb", sku: "LED-PH-9W", category: "Lighting", hsnCode: "853952", unit: "NOS" as const, purchasePrice: 72, sellingPrice: 110, mrp: 125, gstRate: 18, stock: 60, lowStockThreshold: 24 },
    { name: "Syska 20W LED Batten", sku: "LED-SY-20W", category: "Lighting", hsnCode: "940511", unit: "NOS" as const, purchasePrice: 185, sellingPrice: 265, mrp: 299, gstRate: 18, stock: 20, lowStockThreshold: 10 },
    { name: "Havells 32A Double Pole MCB", sku: "MCB-HV-32A", category: "Protection", hsnCode: "853620", unit: "NOS" as const, purchasePrice: 415, sellingPrice: 545, mrp: 599, gstRate: 18, stock: 12, lowStockThreshold: 8 },
    { name: "Orient Aeroquiet 1200mm Ceiling Fan", sku: "FAN-OR-1200", category: "Fans", hsnCode: "841451", unit: "NOS" as const, purchasePrice: 1850, sellingPrice: 2399, mrp: 2699, gstRate: 18, stock: 5, lowStockThreshold: 4 },
    { name: "PVC Electrical Insulation Tape", sku: "TAPE-PVC-01", category: "Accessories", hsnCode: "391910", unit: "NOS" as const, purchasePrice: 18, sellingPrice: 35, mrp: 40, gstRate: 18, stock: 80, lowStockThreshold: 30 },
    { name: "8 Way SPN Distribution Board", sku: "DB-SPN-08", category: "Distribution", hsnCode: "853710", unit: "NOS" as const, purchasePrice: 780, sellingPrice: 1040, mrp: 1199, gstRate: 18, stock: 7, lowStockThreshold: 4 },
  ];
  const items = await Promise.all(itemData.map((item) => prisma.item.create({ data: { ...item, shopId: shop.id } })));
  const item = (sku: string) => items.find((entry) => entry.sku === sku)!;

  const customerData = [
    { name: "Sharma Constructions", phone: "+91 9811111111", email: "accounts@sharmaconstructions.example", gstin: "27AABCS1234F1Z2", address: "21 MG Road", city: "Pune", state: "Maharashtra", stateCode: "27", creditLimit: 75000 },
    { name: "Hotel Blue Diamond", phone: "+91 9822222222", email: "purchase@bluediamond.example", gstin: "27AAACH4567K1Z8", address: "45 Station Road", city: "Pune", state: "Maharashtra", stateCode: "27", creditLimit: 50000 },
    { name: "Noida Facility Services", phone: "+91 9833333333", email: "admin@noidafacility.example", gstin: "09AAACN7890P1Z4", address: "Sector 62", city: "Noida", state: "Uttar Pradesh", stateCode: "09", creditLimit: 100000 },
    { name: "Amit Verma", phone: "+91 9844444444", address: "Model Colony", city: "Pune", state: "Maharashtra", stateCode: "27", creditLimit: 10000 },
  ];
  const customers = await Promise.all(customerData.map((customer) => prisma.customer.create({ data: { ...customer, shopId: shop.id, openingBalance: 0, balance: 0 } })));
  const supplierData = [
    { name: "Maharashtra Cable Distributors", contactPerson: "Rajesh Shah", phone: "+91 9855555555", email: "orders@mhcables.example", gstin: "27AAAFM1234C1Z9", city: "Pune", state: "Maharashtra", stateCode: "27", address: "Bhawani Peth" },
    { name: "National Lighting Traders", contactPerson: "Sonal Gupta", phone: "+91 9866666666", email: "sales@nationallighting.example", gstin: "07AAAFN5678D1Z3", city: "New Delhi", state: "Delhi", stateCode: "07", address: "Bhagirath Palace" },
    { name: "Deccan Electrical Wholesalers", contactPerson: "Imran Khan", phone: "+91 9877777777", email: "deccan@electrical.example", gstin: "27AAAFD9012H1Z6", city: "Mumbai", state: "Maharashtra", stateCode: "27", address: "Lohar Chawl" },
  ];
  const suppliers = await Promise.all(supplierData.map((supplier) => prisma.supplier.create({ data: { ...supplier, shopId: shop.id, openingBalance: 0, balance: 0 } })));

  await createPurchase(shop.id, owner.id, {
    supplierId: suppliers[0].id, supplierBillNumber: "MCD/26/1842", billDate: daysAgo(35), gstType: "INTRA", paymentType: "CREDIT", paymentMode: "BANK_TRANSFER", paidAmount: 20000, discount: 0,
    items: [
      { itemId: item("WIRE-PC-15").id, quantity: 12, rate: 1400, discount: 0, gstRate: 18 },
      { itemId: item("WIRE-FN-25").id, quantity: 8, rate: 2225, discount: 0, gstRate: 18 },
      { itemId: item("TAPE-PVC-01").id, quantity: 50, rate: 17, discount: 0, gstRate: 18 },
    ],
  });
  await createPurchase(shop.id, owner.id, {
    supplierId: suppliers[1].id, supplierBillNumber: "NLT-DEL-9081", billDate: daysAgo(28), gstType: "INTER", paymentType: "CREDIT", paymentMode: "BANK_TRANSFER", paidAmount: 10000, discount: 100,
    items: [
      { itemId: item("LED-PH-9W").id, quantity: 100, rate: 69, discount: 0, gstRate: 18 },
      { itemId: item("LED-SY-20W").id, quantity: 30, rate: 180, discount: 0, gstRate: 18 },
    ],
  });
  await createPurchase(shop.id, owner.id, {
    supplierId: suppliers[2].id, supplierBillNumber: "DEW-44819", billDate: daysAgo(20), gstType: "INTRA", paymentType: "CASH", paymentMode: "BANK_TRANSFER", discount: 0,
    items: [
      { itemId: item("FAN-OR-1200").id, quantity: 8, rate: 1825, discount: 0, gstRate: 18 },
      { itemId: item("MCB-HV-32A").id, quantity: 15, rate: 405, discount: 0, gstRate: 18 },
      { itemId: item("DB-SPN-08").id, quantity: 6, rate: 760, discount: 0, gstRate: 18 },
    ],
  });

  const saleOne = await createSale(shop.id, owner.id, {
    customerId: customers[0].id, invoiceDate: daysAgo(15), dueDate: daysAgo(-15), gstType: "INTRA", paymentType: "CREDIT", paymentMode: "UPI", paidAmount: 5000, discount: 150,
    items: [
      { itemId: item("WIRE-PC-15").id, quantity: 4, rate: 1675, discount: 0, gstRate: 18 },
      { itemId: item("SW-AN-6A").id, quantity: 20, rate: 82, discount: 0, gstRate: 18 },
      { itemId: item("SOC-LG-16A").id, quantity: 8, rate: 198, discount: 0, gstRate: 18 },
    ],
  });
  await createSale(shop.id, users[2].id, {
    customerId: customers[1].id, invoiceDate: daysAgo(11), dueDate: daysAgo(-4), gstType: "INTRA", paymentType: "CASH", paymentMode: "BANK_TRANSFER", discount: 0,
    items: [
      { itemId: item("LED-SY-20W").id, quantity: 12, rate: 260, discount: 0, gstRate: 18 },
      { itemId: item("LED-PH-9W").id, quantity: 30, rate: 105, discount: 0, gstRate: 18 },
    ],
  });
  await createSale(shop.id, users[1].id, {
    customerId: customers[2].id, invoiceDate: daysAgo(8), dueDate: daysAgo(-22), gstType: "INTER", paymentType: "CREDIT", paymentMode: "BANK_TRANSFER", paidAmount: 10000, discount: 200,
    items: [
      { itemId: item("FAN-OR-1200").id, quantity: 5, rate: 2350, discount: 0, gstRate: 18 },
      { itemId: item("MCB-HV-32A").id, quantity: 6, rate: 535, discount: 0, gstRate: 18 },
    ],
  });
  await createSale(shop.id, users[2].id, {
    customerId: customers[3].id, invoiceDate: daysAgo(4), gstType: "INTRA", paymentType: "CASH", paymentMode: "CASH", discount: 20,
    items: [
      { itemId: item("LED-PH-9W").id, quantity: 6, rate: 110, discount: 0, gstRate: 18 },
      { itemId: item("TAPE-PVC-01").id, quantity: 5, rate: 35, discount: 0, gstRate: 18 },
    ],
  });
  await createSale(shop.id, users[2].id, {
    invoiceDate: daysAgo(1), gstType: "INTRA", paymentType: "CASH", paymentMode: "UPI", discount: 0,
    items: [
      { itemId: item("SW-AN-6A").id, quantity: 4, rate: 85, discount: 0, gstRate: 18 },
      { itemId: item("LED-PH-9W").id, quantity: 4, rate: 110, discount: 0, gstRate: 18 },
    ],
  });
  await createPayment(shop.id, owner.id, {
    partyType: "CUSTOMER", customerId: customers[0].id, saleId: saleOne.id, direction: "RECEIPT", amount: 2500,
    paymentDate: daysAgo(6), paymentMode: "BANK_TRANSFER", reference: "NEFT-782914", notes: "Part payment against invoice",
  });
  await createPayment(shop.id, owner.id, {
    partyType: "SUPPLIER", supplierId: suppliers[0].id, direction: "PAYMENT", amount: 5000,
    paymentDate: daysAgo(5), paymentMode: "BANK_TRANSFER", reference: "UTR-552901", notes: "On-account supplier payment",
  });

  const expenseData = [
    { category: "RENT" as const, amount: 18000, expenseDate: daysAgo(25), description: "Monthly shop rent", vendor: "Property owner", paymentMode: "BANK_TRANSFER" as const },
    { category: "ELECTRICITY" as const, amount: 2350, expenseDate: daysAgo(18), description: "Shop electricity bill", vendor: "MSEDCL", paymentMode: "UPI" as const },
    { category: "TRANSPORT" as const, amount: 1450, expenseDate: daysAgo(12), description: "Cable delivery tempo", paymentMode: "CASH" as const },
    { category: "SALARY" as const, amount: 24000, expenseDate: daysAgo(10), description: "Staff salary", paymentMode: "BANK_TRANSFER" as const },
    { category: "MARKETING" as const, amount: 1800, expenseDate: daysAgo(7), description: "Local contractor pamphlets", paymentMode: "UPI" as const },
    { category: "OFFICE_SUPPLIES" as const, amount: 640, expenseDate: daysAgo(3), description: "Invoice paper and printer cartridge", paymentMode: "CASH" as const },
  ];
  await prisma.expense.createMany({ data: expenseData.map((expense) => ({ ...expense, shopId: shop.id, createdById: owner.id })) });

  const counts = await Promise.all([prisma.item.count({ where: { shopId: shop.id } }), prisma.sale.count({ where: { shopId: shop.id } }), prisma.purchase.count({ where: { shopId: shop.id } })]);
  console.log(`Seeded ${shop.name}: ${counts[0]} items, ${counts[1]} sales, ${counts[2]} purchases.`);
  console.log("Demo accounts created for the isolated development database.");
}

if (require.main === module) {
  seed(process.env.SEED_FORCE === "true")
    .catch((error) => {
      const name = error instanceof Error ? error.name : "UnknownError";
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : undefined;
      console.error("Seed failed", { name, ...(code ? { code } : {}) });
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
