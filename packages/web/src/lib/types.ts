export type ID = string;
export type UserRole = 'ADMIN' | 'MANAGER' | 'STAFF' | string;
export type GstType = 'INTRA_STATE' | 'INTER_STATE';
export type PaymentType = 'CASH' | 'CREDIT';
export type PaymentMode = 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER' | 'CHEQUE' | 'ADJUSTMENT' | 'OTHER';
export type TransactionStatus = 'DRAFT' | 'COMPLETED' | 'CANCELLED';
export type EntityStatus = 'ACTIVE' | 'INACTIVE';

export interface Entity { id: ID; _id?: ID; createdAt?: string; updatedAt?: string }
export interface Shop extends Entity {
  name: string; legalName?: string; email?: string; phone?: string; gstin?: string; pan?: string;
  address?: string; city?: string; state?: string; stateCode?: string; pincode?: string;
  logoUrl?: string; upiQrUrl?: string; website?: string; invoicePrefix?: string; invoiceFooter?: string;
  bankName?: string; bankAccountName?: string; bankAccountNumber?: string; bankIfsc?: string; bankBranch?: string; upiId?: string;
  currency?: string; lowStockThreshold?: number; defaultGstRate?: number;
  termsAndConditions?: string; roundOff?: boolean;
}
export interface User extends Entity {
  name: string; email: string; phone?: string; role: UserRole; status?: EntityStatus;
  shopId?: ID; shop?: Shop; lastLoginAt?: string;
}
export interface AuthData { token: string; user: User; shop: Shop }

export interface Item extends Entity {
  name: string; sku?: string; barcode?: string; description?: string; hsnCode?: string;
  unit: string; purchasePrice: number; sellingPrice: number; mrp?: number | null; wholesalePrice?: number;
  gstRate: number; stock: number; minStock?: number; lowStockThreshold?: number;
  status: EntityStatus; category?: string; brand?: string; location?: string;
}
export interface Customer extends Entity {
  name: string; phone: string; email?: string; gstin?: string; pan?: string; address?: string;
  city?: string; state?: string; stateCode?: string; pincode?: string;
  openingBalance?: number; balance?: number; outstandingBalance?: number; creditLimit?: number;
  status: EntityStatus; notes?: string;
}
export interface Supplier extends Entity {
  name: string; contactPerson?: string; phone: string; email?: string; gstin?: string; pan?: string;
  address?: string; city?: string; state?: string; stateCode?: string; pincode?: string;
  openingBalance?: number; balance?: number; outstandingBalance?: number;
  status: EntityStatus; notes?: string;
}
export type PartyKind = 'customer' | 'supplier';
/** A customer or supplier account. `debit` is whatever adds to the balance: money owed to the shop by a customer, or by the shop to a supplier. */
export interface Statement {
  openingBalance: number; closingBalance: number; totalDebit: number; totalCredit: number;
  /** Oldest first. `id` is the bill or payment behind the line. */
  entries: Array<{
    id: ID; date: string; type: 'SALE' | 'PURCHASE' | 'RECEIPT' | 'PAYMENT' | 'ADJUSTMENT';
    reference: string; description: string; debit: number; credit: number; balance: number;
  }>;
}
export interface TransactionItem {
  id?: ID; _id?: ID; itemId?: ID; item?: Item; name?: string; description?: string; hsnCode?: string;
  unit?: string; quantity: number; rate: number; discount?: number; gstRate?: number;
  amount?: number; taxableAmount?: number; totalAmount?: number; purchasePrice?: number; custom?: boolean; isCustom?: boolean;
}
export interface Payment extends Entity {
  paymentNumber?: string; type: 'RECEIVED' | 'PAID'; amount: number; paymentDate: string;
  paymentMode: PaymentMode; reference?: string; notes?: string;
  customerId?: ID; supplierId?: ID; saleId?: ID; purchaseId?: ID;
  customer?: Customer; supplier?: Supplier; sale?: Sale; purchase?: Purchase;
}
export interface CashBookEntry extends Entity {
  date: string;
  direction: 'RECEIPT' | 'PAYMENT';
  kind: 'TRANSACTION' | 'EXPENSE';
  paymentMode: PaymentMode;
  particulars: string;
  reference?: string;
  amount: number;
  movementBalance: number;
}
export interface CashBookReport {
  /** Oldest first. The running balance starts at zero on the first day. */
  entries: CashBookEntry[];
  totals: { receipts: number; payments: number; netMovement: number; count: number };
}
export interface Sale extends Entity {
  invoiceNumber: string; invoiceDate: string; dueDate?: string; customerId?: ID; customer?: Customer;
  customerName?: string; customerPhone?: string; gstType: GstType; paymentType: PaymentType;
  paymentMode?: PaymentMode; status: TransactionStatus; items: TransactionItem[];
  subTotal?: number; discount?: number; totalDiscount?: number; taxableAmount?: number;
  cgst?: number; sgst?: number; igst?: number; totalGst?: number; roundOff?: number;
  totalAmount: number; grandTotal?: number; paidAmount?: number; balanceAmount?: number;
  notes?: string; payments?: Payment[]; createdBy?: User | string; grossProfit?: number;
}
export interface Purchase extends Entity {
  billNumber: string; purchaseNumber?: string; supplierInvoiceNumber?: string; invoiceDate: string; dueDate?: string;
  supplierId: ID; supplier?: Supplier; gstType: GstType; paymentType: PaymentType;
  paymentMode?: PaymentMode; status: TransactionStatus; items: TransactionItem[];
  subTotal?: number; discount?: number; totalDiscount?: number; taxableAmount?: number;
  cgst?: number; sgst?: number; igst?: number; totalGst?: number; roundOff?: number;
  totalAmount: number; grandTotal?: number; paidAmount?: number; balanceAmount?: number;
  notes?: string; payments?: Payment[];
}
export interface Expense extends Entity {
  expenseNumber?: string; title: string; category: string; amount: number; expenseDate: string;
  vendor?: string; paymentMode: PaymentMode; reference?: string; notes?: string;
  status?: 'PAID' | 'PENDING' | 'CANCELLED';
}
export interface Paginated<T> { items: T[]; total: number; page: number; limit: number; totalPages: number }
export interface ListParams { page?: number; limit?: number; search?: string; status?: string; [key: string]: string | number | boolean | undefined }

export interface SalePayload {
  customerId?: ID | null; customerName?: string | null; customerPhone?: string | null; invoiceDate: string; dueDate?: string | null; gstType: GstType; paymentType: PaymentType;
  paymentMode?: PaymentMode; paidAmount?: number; discount?: number; notes?: string | null;
  status?: TransactionStatus; items: Array<{ itemId?: ID; custom?: boolean; name?: string; description?: string; hsnCode?: string; unit?: string; purchasePrice?: number; quantity: number; rate: number; discount?: number; gstRate?: number }>;
}
export interface PurchasePayload {
  supplierId: ID; billNumber?: string | null; supplierInvoiceNumber?: string | null; invoiceDate: string; dueDate?: string | null;
  gstType: GstType; paymentType: PaymentType; paymentMode?: PaymentMode; paidAmount?: number;
  discount?: number; notes?: string | null; status?: TransactionStatus;
  items: Array<{ itemId: ID; quantity: number; rate: number; discount?: number; gstRate?: number }>;
}
export interface PaymentPayload {
  type: 'RECEIVED' | 'PAID'; amount: number; paymentDate: string; paymentMode: PaymentMode;
  reference?: string; notes?: string; customerId?: ID; supplierId?: ID; saleId?: ID; purchaseId?: ID;
}
export interface DashboardData {
  todaySales: number; todaySalesCount: number; todayPurchases: number; todayPurchasesCount: number;
  /** Totals for the requested period. Without dates the API uses the month so far. */
  periodSales: number; periodSalesCount: number; periodPurchases: number;
  /** Profit leaves GST out: taxable sales, less cost of goods, less expenses. */
  taxableSales: number; costOfGoods: number; grossProfit: number; netProfit: number; expenses: number;
  totalReceivables: number; totalPayables: number; totalCustomers: number;
  totalItems: number; stockValue: number; lowStockCount: number;
  /** One entry per day that had sales. */
  revenueSeries: Array<{ date: string; label: string; revenue: number; profit?: number }>;
  recentSales: Sale[]; recentPurchases: Purchase[]; lowStockItems: Item[];
  topItems: Array<{ item?: Item; name: string; quantity: number; revenue: number }>;
}
export interface StockReportRow {
  item: Item;
  openingStock: number; stockIn: number; stockOut: number; closingStock: number;
  stockValue: number; retailValue: number;
}
export interface TradeAnalyticsSide {
  totals: { documents: number; value: number; taxable: number; tax: number; paid: number; outstanding: number };
  parties: Array<{ name: string; documents: number; value: number; outstanding: number }>;
  items: Array<{ name: string; quantity: number; value: number }>;
}
export interface SalesPurchaseAnalytics { sales: TradeAnalyticsSide; purchases: TradeAnalyticsSide }
export interface DayBookEntry extends Entity {
  date: string;
  type: 'SALE' | 'PURCHASE' | 'RECEIPT' | 'PAYMENT' | 'EXPENSE' | 'ADJUSTMENT';
  reference?: string;
  party: string;
  paymentMode?: PaymentMode | null;
  amount: number;
}
export interface DayBookReport {
  entries: DayBookEntry[];
  totals: Record<'sales' | 'purchases' | 'receipts' | 'payments' | 'expenses' | 'adjustments', number>;
}
export interface StockMovementEntry extends Entity {
  date: string; direction: 'IN' | 'OUT'; source: 'PURCHASE' | 'SALE'; reference: string; party: string;
  itemId: ID; itemName: string; sku?: string | null; barcode?: string | null; unit: string; quantity: number;
}
export interface StockMovementReport {
  entries: StockMovementEntry[];
  totals: { stockIn: number; stockOut: number; netMovement: number; count: number };
}
export interface ProfitLossData {
  revenue: number; costOfGoodsSold: number; grossProfit: number; expenses: number; netProfit: number;
  expenseBreakdown: Array<{ category: string; amount: number }>;
}
/** One GST rate on one invoice, the way GSTR-1 lists them. */
export interface GstReportRow extends Entity {
  invoiceId: ID; invoiceNumber: string; invoiceDate: string; invoiceValue: number;
  partyName: string; gstin?: string; placeOfSupply: string;
  gstRate: number; taxable: number; cgst: number; sgst: number; igst: number;
}
export interface TaxTotals { taxable: number; cgst: number; sgst: number; igst: number; total: number }
export interface Gstr3bData { sales: TaxTotals; purchases: TaxTotals; net: TaxTotals }
export interface AppNotification { id: string; title: string; message?: string; type: 'success' | 'error' | 'warning' | 'info'; createdAt: number }
