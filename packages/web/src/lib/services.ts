import api, { setCsrfToken } from './api';
import axios from 'axios';
import { STATES } from './constants';
import { queryString } from './utils';
import type {
  AuthData, CashBookReport, Customer, DashboardData, DayBookReport, Expense, GstReportRow, Gstr3bData, Item, ListParams,
  Paginated, Payment, PaymentPayload, ProfitLossData, Purchase, PurchasePayload, Sale,
  PartyKind, SalePayload, SalesPurchaseAnalytics, Shop, Statement, StockMovementReport, StockReportRow, Supplier, TaxTotals, User,
} from './types';

type Raw = Record<string, any>;
type Normalizer<T> = (value: Raw) => T;
const unwrap = <T>(value: Raw, key?: string): T => (key && value?.[key] !== undefined ? value[key] : value) as T;

function normalizeShop(value: Raw = {}): Shop {
  const settings = value.settings || {};
  return {
    ...value,
    defaultGstRate: value.defaultGstRate ?? settings.defaultGstRate,
    lowStockThreshold: value.lowStockThreshold ?? settings.lowStockThreshold,
    invoiceFooter: value.invoiceFooter ?? settings.invoiceFooter,
    termsAndConditions: value.termsAndConditions ?? settings.termsAndConditions,
    roundOff: value.roundOff ?? settings.roundOff ?? true,
  } as Shop;
}

function normalizeUser(value: Raw = {}): User {
  const { shop, ...user } = value;
  return {
    ...user,
    role: user.role === 'OWNER' ? 'ADMIN' : user.role,
    status: user.status ?? (user.isActive === undefined ? 'ACTIVE' : user.isActive ? 'ACTIVE' : 'INACTIVE'),
    ...(shop ? { shop: normalizeShop(shop) } : {}),
  } as User;
}

function normalizeItem(value: Raw = {}): Item {
  return {
    ...value,
    minStock: value.minStock ?? value.lowStockThreshold ?? 0,
    status: value.status ?? (value.isActive === false ? 'INACTIVE' : 'ACTIVE'),
  } as Item;
}

function normalizeParty<T extends Customer | Supplier>(value: Raw = {}): T {
  return {
    ...value,
    outstandingBalance: value.outstandingBalance ?? value.balance ?? 0,
    status: value.status ?? (value.isActive === false ? 'INACTIVE' : 'ACTIVE'),
  } as T;
}

function normalizePayment(value: Raw = {}): Payment {
  return {
    ...value,
    customer: value.customer ? normalizeParty<Customer>(value.customer) : undefined,
    supplier: value.supplier ? normalizeParty<Supplier>(value.supplier) : undefined,
    type: value.direction === 'PAYMENT' ? 'PAID' : value.direction === 'RECEIPT' ? 'RECEIVED' : value.type || 'RECEIVED',
  } as Payment;
}

function normalizeLine(value: Raw = {}) {
  const item = value.item ? normalizeItem({ ...value.item, hsnCode: value.item.hsnCode ?? value.hsnCode, unit: value.item.unit ?? value.unit }) : undefined;
  return {
    ...value,
    itemId: value.itemId ?? (value.isCustom ? value.id : value.itemId),
    name: value.name ?? value.itemName ?? item?.name,
    custom: value.custom ?? value.isCustom ?? false,
    discount: value.discount ?? value.lineDiscount ?? 0,
    item,
  };
}

function normalizeSale(value: Raw = {}): Sale {
  return {
    ...value,
    customer: value.customer ? normalizeParty<Customer>(value.customer) : undefined,
    createdBy: value.createdBy ? normalizeUser(value.createdBy) : undefined,
    gstType: value.gstType === 'INTRA' ? 'INTRA_STATE' : value.gstType === 'INTER' ? 'INTER_STATE' : value.gstType,
    items: (value.items || []).map(normalizeLine),
    payments: (value.payments || []).map(normalizePayment),
    subTotal: value.subTotal ?? value.subtotal ?? 0,
    discount: value.orderDiscount ?? 0,
    totalDiscount: value.totalDiscount ?? value.discount ?? 0,
    cgst: value.cgst ?? value.cgstAmount ?? 0,
    sgst: value.sgst ?? value.sgstAmount ?? 0,
    igst: value.igst ?? value.igstAmount ?? 0,
    totalAmount: value.totalAmount ?? value.grandTotal ?? 0,
    grandTotal: value.grandTotal ?? value.totalAmount ?? 0,
  } as Sale;
}

function normalizePurchase(value: Raw = {}): Purchase {
  return {
    ...value,
    supplier: value.supplier ? normalizeParty<Supplier>(value.supplier) : undefined,
    gstType: value.gstType === 'INTRA' ? 'INTRA_STATE' : value.gstType === 'INTER' ? 'INTER_STATE' : value.gstType,
    invoiceDate: value.invoiceDate ?? value.billDate,
    supplierInvoiceNumber: value.supplierInvoiceNumber ?? value.supplierBillNumber,
    items: (value.items || []).map(normalizeLine),
    payments: (value.payments || []).map(normalizePayment),
    subTotal: value.subTotal ?? value.subtotal ?? 0,
    discount: value.orderDiscount ?? 0,
    totalDiscount: value.totalDiscount ?? value.discount ?? 0,
    cgst: value.cgst ?? value.cgstAmount ?? 0,
    sgst: value.sgst ?? value.sgstAmount ?? 0,
    igst: value.igst ?? value.igstAmount ?? 0,
    totalAmount: value.totalAmount ?? value.grandTotal ?? 0,
    grandTotal: value.grandTotal ?? value.totalAmount ?? 0,
  } as Purchase;
}

function normalizeExpense(value: Raw = {}): Expense {
  return {
    ...value,
    title: value.title ?? value.description ?? value.category,
    notes: value.notes ?? value.description,
    status: value.status ?? 'PAID',
  } as Expense;
}

function normalizeParams(params: ListParams | Record<string, unknown> = {}, entityStatus = false) {
  const output: Raw = { ...params };
  if (output.from !== undefined) { output.startDate = output.from; delete output.from; }
  if (output.to !== undefined) { output.endDate = output.to; delete output.to; }
  if (entityStatus && output.status) {
    output.isActive = output.status === 'ACTIVE';
    delete output.status;
  }
  if (output.payment) {
    output.paymentType = output.payment;
    delete output.payment;
  }
  return output;
}

/** Leaves out fields that were not given. An emptied field is sent as null, which clears it. */
function cleanPayload(payload: unknown): Raw {
  const output: Raw = {};
  for (const [key, value] of Object.entries((payload || {}) as Raw)) {
    if (value !== undefined) output[key] = value === '' ? null : value;
  }
  return output;
}

function entityPayload(payload: unknown): Raw {
  const output = cleanPayload(payload);
  if (output.status) {
    output.isActive = output.status === 'ACTIVE';
    delete output.status;
  }
  if (output.minStock !== undefined && output.lowStockThreshold === undefined) output.lowStockThreshold = output.minStock;
  delete output.minStock;
  return output;
}

function salePayload(payload: Partial<SalePayload>): Raw {
  const output = cleanPayload(payload);
  if (output.gstType) output.gstType = output.gstType === 'INTRA_STATE' ? 'INTRA' : 'INTER';
  return output;
}

function purchasePayload(payload: Partial<PurchasePayload>): Raw {
  const output = cleanPayload(payload);
  if (output.gstType) output.gstType = output.gstType === 'INTRA_STATE' ? 'INTRA' : 'INTER';
  if (output.invoiceDate !== undefined) { output.billDate = output.invoiceDate; delete output.invoiceDate; }
  const supplierBillNumber = output.supplierInvoiceNumber ?? output.billNumber;
  if (supplierBillNumber !== undefined) output.supplierBillNumber = supplierBillNumber;
  delete output.supplierInvoiceNumber;
  delete output.billNumber;
  return output;
}

function paymentPayload(payload: Partial<PaymentPayload>): Raw {
  const output = cleanPayload(payload);
  if (output.type) {
    const received = output.type === 'RECEIVED';
    output.direction = received ? 'RECEIPT' : 'PAYMENT';
    output.partyType = received ? 'CUSTOMER' : 'SUPPLIER';
    delete output.type;
  }
  return output;
}

function expensePayload(payload: unknown): Raw {
  const output = cleanPayload(payload);
  if (output.title !== undefined && output.description === undefined) output.description = output.title;
  delete output.title;
  delete output.notes;
  delete output.status;
  delete output.expenseNumber;
  return output;
}

function userPayload(payload: unknown): Raw {
  const output = entityPayload(payload);
  if (output.role === 'ADMIN') output.role = 'OWNER';
  return output;
}

async function listResource<T>(endpoint: string, params: ListParams = {}, normalizer: Normalizer<T>, entityStatus = false): Promise<Paginated<T>> {
  const { data } = await api.get<Paginated<Raw> | Raw[]>(`${endpoint}${queryString(normalizeParams(params, entityStatus))}`);
  const page = params.page || 1, limit = params.limit || 20;
  if (Array.isArray(data)) {
    return { items: data.map(normalizer), total: data.length, page, limit, totalPages: Math.max(1, Math.ceil(data.length / limit)) };
  }
  const items = Array.isArray(data.items) ? data.items.map(normalizer) : [];
  const total = data.total ?? items.length, actualPage = data.page ?? page, actualLimit = data.limit ?? limit;
  return { items, total, page: actualPage, limit: actualLimit, totalPages: data.totalPages ?? Math.max(1, Math.ceil(total / actualLimit)) };
}

function crud<T, C = Partial<T>, U = Partial<T>>(
  endpoint: string,
  key: string,
  normalizer: Normalizer<T>,
  prepare: (payload: unknown) => Raw = entityPayload,
) {
  return {
    list: (params?: ListParams) => listResource(endpoint, params, normalizer, true),
    get: async (id: string) => normalizer(unwrap<Raw>((await api.get<Raw>(`${endpoint}/${id}`)).data, key)),
    create: async (payload: C) => normalizer(unwrap<Raw>((await api.post<Raw>(endpoint, prepare(payload))).data, key)),
    update: async (id: string, payload: U) => normalizer(unwrap<Raw>((await api.patch<Raw>(`${endpoint}/${id}`, prepare(payload))).data, key)),
    remove: async (id: string) => unwrap<T>((await api.delete<Raw>(`${endpoint}/${id}`)).data),
  };
}

export const authService = {
  requestPasswordReset: async (email: string) => (await api.post<{ message: string }>('/auth/forgot-password', { email })).data,
  resetPassword: async (payload: { token: string; newPassword: string }) => (await api.post<{ message: string }>('/auth/reset-password', payload)).data,
  login: async (payload: { email: string; password: string; rememberMe?: boolean }): Promise<AuthData> => {
    const data = (await api.post<Raw>('/auth/login', payload)).data;
    setCsrfToken(data.csrfToken || null);
    return { token: 'cookie-session', user: normalizeUser(data.user), shop: normalizeShop(data.shop) };
  },
  register: async (payload: { name: string; shopName: string; email: string; phone: string; password: string; gstin?: string }): Promise<AuthData> => {
    const data = (await api.post<Raw>('/auth/register', cleanPayload(payload))).data;
    setCsrfToken(data.csrfToken || null);
    return { token: 'cookie-session', user: normalizeUser(data.user), shop: normalizeShop(data.shop) };
  },
  me: async (): Promise<AuthData> => {
    const data = (await api.get<Raw>('/auth/me')).data;
    setCsrfToken(data.csrfToken || null);
    const user = normalizeUser(data.user);
    return { token: 'cookie-session', user, shop: normalizeShop(data.shop || data.user?.shop || user.shop) };
  },
  changePassword: async (payload: { currentPassword: string; newPassword: string }) => (await api.post<{ message: string }>('/auth/change-password', payload)).data,
  sessions: async () => (await api.get<{ sessions: Array<{ id: string; deviceName?: string; userAgent?: string; createdAt: string; lastUsedAt?: string; expiresAt: string; isCurrent: boolean; locationLatitude?: number | null; locationLongitude?: number | null; locationAccuracy?: number | null; locationUpdatedAt?: string | null }> }>('/auth/sessions')).data.sessions,
  shareSessionLocation: async (payload: { latitude: number; longitude: number; accuracy?: number }) => (await api.post<{ message: string }>('/auth/sessions/location', payload)).data,
  revokeSession: async (id: string) => (await api.delete<{ message: string }>(`/auth/sessions/${id}`)).data,
  revokeAllSessions: async () => (await api.post<{ message: string }>('/auth/sessions/revoke-all')).data,
  logout: async () => { const result = (await api.post<{ message: string }>('/auth/logout')).data; setCsrfToken(null); return result; },
};

const itemCrud = crud<Item>('/items', 'item', normalizeItem);
export const itemService = {
  ...itemCrud,
  findByBarcode: async (barcode: string) => {
    try { return normalizeItem(unwrap<Raw>((await api.get<Raw>('/items/barcode/' + encodeURIComponent(barcode))).data, 'item')); }
    catch (error) { if (axios.isAxiosError(error) && error.response?.status === 404) return null; throw error; }
  },
  categories: async () => {
    const data = (await api.get<{ categories: string[] }>('/items/categories')).data;
    return data.categories || [];
  },
  suggestHsn: async (hsnCode: string) => (await api.get<{ hsnCode: string; gstRate: number; description: string; source: string }>(`/items/hsn-suggestion/${encodeURIComponent(hsnCode)}`)).data,
};
export const customerService = crud<Customer>('/customers', 'customer', normalizeParty<Customer>);
export const supplierService = crud<Supplier>('/suppliers', 'supplier', normalizeParty<Supplier>);
export const expenseService = crud<Expense>('/expenses', 'expense', normalizeExpense, expensePayload);

export const paymentService = {
  list: (params?: ListParams) => {
    const normalized = normalizeParams(params);
    if (normalized.type) {
      normalized.direction = normalized.type === 'RECEIVED' ? 'RECEIPT' : 'PAYMENT';
      delete normalized.type;
    }
    return listResource('/payments', normalized, normalizePayment);
  },
  get: async (id: string) => normalizePayment(unwrap<Raw>((await api.get<Raw>(`/payments/${id}`)).data, 'payment')),
  create: async (payload: PaymentPayload) => normalizePayment(unwrap<Raw>((await api.post<Raw>('/payments', paymentPayload(payload))).data, 'payment')),
  update: async (id: string, payload: Partial<PaymentPayload>) => normalizePayment(unwrap<Raw>((await api.patch<Raw>(`/payments/${id}`, paymentPayload(payload))).data, 'payment')),
  remove: async (id: string) => (await api.delete<Raw>(`/payments/${id}`)).data,
};

export const saleService = {
  list: (params?: ListParams) => listResource('/sales', params, normalizeSale),
  get: async (id: string) => normalizeSale(unwrap<Raw>((await api.get<Raw>(`/sales/${id}`)).data, 'sale')),
  create: async (payload: SalePayload) => normalizeSale(unwrap<Raw>((await api.post<Raw>('/sales', salePayload(payload))).data, 'sale')),
  update: async (id: string, payload: Partial<SalePayload>) => normalizeSale(unwrap<Raw>((await api.patch<Raw>(`/sales/${id}`, salePayload(payload))).data, 'sale')),
  remove: async (id: string) => normalizeSale(unwrap<Raw>((await api.delete<Raw>(`/sales/${id}`)).data, 'sale')),
  cancel: async (id: string, reason?: string) => normalizeSale(unwrap<Raw>((await api.patch<Raw>(`/sales/${id}/cancel`, { reason })).data, 'sale')),
  payments: async (id: string) => {
    const data = (await api.get<Raw>(`/sales/${id}/payments`)).data;
    return (Array.isArray(data) ? data : data.items || data.payments || []).map(normalizePayment) as Payment[];
  },
};

export const purchaseService = {
  list: (params?: ListParams) => listResource('/purchases', params, normalizePurchase),
  get: async (id: string) => normalizePurchase(unwrap<Raw>((await api.get<Raw>(`/purchases/${id}`)).data, 'purchase')),
  create: async (payload: PurchasePayload) => normalizePurchase(unwrap<Raw>((await api.post<Raw>('/purchases', purchasePayload(payload))).data, 'purchase')),
  update: async (id: string, payload: Partial<PurchasePayload>) => normalizePurchase(unwrap<Raw>((await api.patch<Raw>(`/purchases/${id}`, purchasePayload(payload))).data, 'purchase')),
  remove: async (id: string) => normalizePurchase(unwrap<Raw>((await api.delete<Raw>(`/purchases/${id}`)).data, 'purchase')),
  cancel: async (id: string, reason?: string) => normalizePurchase(unwrap<Raw>((await api.patch<Raw>(`/purchases/${id}/cancel`, { reason })).data, 'purchase')),
  payments: async (id: string) => {
    const data = (await api.get<Raw>(`/purchases/${id}/payments`)).data;
    return (Array.isArray(data) ? data : data.items || data.payments || []).map(normalizePayment) as Payment[];
  },
};

export const userService = {
  list: (params?: ListParams) => listResource('/users', params, normalizeUser, true),
  get: async (id: string) => normalizeUser(unwrap<Raw>((await api.get<Raw>(`/users/${id}`)).data, 'user')),
  create: async (payload: Partial<User> & { password?: string }) => normalizeUser(unwrap<Raw>((await api.post<Raw>('/users', userPayload(payload))).data, 'user')),
  update: async (id: string, payload: Partial<User> & { password?: string }) => {
    const prepared = userPayload(payload);
    const password = prepared.password;
    delete prepared.password;
    const user = normalizeUser(unwrap<Raw>((await api.patch<Raw>(`/users/${id}`, prepared)).data, 'user'));
    if (password) await api.post(`/users/${id}/reset-password`, { newPassword: password });
    return user;
  },
  remove: async (id: string) => (await api.delete<Raw>(`/users/${id}`)).data,
};

const SHOP_SETTINGS = ['defaultGstRate', 'lowStockThreshold', 'roundOff', 'invoiceFooter', 'termsAndConditions'];

export const shopService = {
  get: async () => normalizeShop(unwrap<Raw>((await api.get<Raw>('/shop')).data, 'shop')),
  /** Saves any of the shop's details. The API keeps some of them on the shop and the rest in its settings. */
  update: async (changes: Partial<Shop>) => {
    const entries = Object.entries(cleanPayload(changes));
    const settings = Object.fromEntries(entries.filter(([key]) => SHOP_SETTINGS.includes(key)));
    const shop = Object.fromEntries(entries.filter(([key]) => !SHOP_SETTINGS.includes(key)));
    if (Object.keys(settings).length) await api.patch('/settings', settings);
    if (Object.keys(shop).length) await api.patch('/shop', shop);
    return shopService.get();
  },
};

function normalizeDashboard(raw: Raw = {}): DashboardData {
  return {
    todaySales: raw.todaySales ?? 0,
    todaySalesCount: raw.todaySalesCount ?? 0,
    todayPurchases: raw.todayPurchases ?? 0,
    todayPurchasesCount: raw.todayPurchasesCount ?? 0,
    periodSales: raw.sales?.grandTotal ?? 0,
    periodSalesCount: raw.sales?.count ?? 0,
    periodPurchases: raw.purchases?.grandTotal ?? raw.purchases?.total ?? 0,
    taxableSales: raw.sales?.taxableAmount ?? 0,
    costOfGoods: raw.sales?.cogs ?? 0,
    grossProfit: raw.profit?.gross ?? 0,
    netProfit: raw.profit?.net ?? 0,
    expenses: raw.expenses?.total ?? (typeof raw.expenses === 'number' ? raw.expenses : 0),
    totalReceivables: raw.customerOutstanding ?? 0,
    totalPayables: raw.supplierOutstanding ?? 0,
    totalCustomers: raw.customers ?? 0,
    totalItems: raw.inventory?.items ?? 0,
    stockValue: raw.inventory?.value ?? 0,
    lowStockCount: raw.inventory?.lowStockCount ?? 0,
    revenueSeries: raw.revenueSeries || [],
    recentSales: (raw.recentSales || []).map(normalizeSale),
    recentPurchases: (raw.recentPurchases || []).map(normalizePurchase),
    lowStockItems: (raw.lowStockItems || []).map(normalizeItem),
    topItems: raw.topItems || [],
  };
}

export const dashboardService = {
  get: async (params?: { from?: string; to?: string }) => normalizeDashboard((await api.get<Raw>(`/reports/dashboard${queryString(normalizeParams(params || {}))}`)).data),
};

export const reportService = {
  stockMovements: async (params: { from?: string; to?: string; search?: string }): Promise<StockMovementReport> =>
    (await api.get<Raw>(`/reports/stock-movements${queryString(normalizeParams(params))}`)).data as StockMovementReport,
  dayBook: async (params: { from?: string; to?: string }): Promise<DayBookReport> =>
    (await api.get<Raw>(`/reports/daybook${queryString(normalizeParams(params))}`)).data as DayBookReport,
  salesPurchases: async (params: { from?: string; to?: string }): Promise<SalesPurchaseAnalytics> =>
    (await api.get<Raw>(`/reports/sales-purchases${queryString(normalizeParams(params))}`)).data as SalesPurchaseAnalytics,
  cashBook: async (params: { from?: string; to?: string; paymentMode?: string }): Promise<CashBookReport> =>
    (await api.get<Raw>(`/reports/cashbook${queryString(normalizeParams(params))}`)).data as CashBookReport,
  gstr1: async (params: { from?: string; to?: string }): Promise<GstReportRow[]> => {
    const raw = (await api.get<Raw>(`/reports/gstr1${queryString(normalizeParams(params))}`)).data;
    return [...(raw.b2b || []), ...(raw.b2c || [])].flatMap((invoice: Raw) =>
      (invoice.rates || []).map((rate: Raw): GstReportRow => ({
        id: `${invoice.id}-${rate.gstRate}`,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        invoiceDate: invoice.invoiceDate,
        invoiceValue: invoice.grandTotal,
        partyName: invoice.customerName,
        gstin: invoice.gstin || undefined,
        placeOfSupply: placeOfSupply(invoice.placeOfSupply),
        gstRate: rate.gstRate,
        taxable: rate.taxableAmount,
        cgst: rate.cgstAmount,
        sgst: rate.sgstAmount,
        igst: rate.igstAmount,
      })),
    );
  },
  gstr3b: async (params: { from?: string; to?: string }): Promise<Gstr3bData> => {
    const raw = (await api.get<Raw>(`/reports/gstr3b${queryString(normalizeParams(params))}`)).data;
    const totals = (tax: Raw = {}): TaxTotals => ({
      taxable: tax.taxableAmount || 0, cgst: tax.cgstAmount || 0, sgst: tax.sgstAmount || 0, igst: tax.igstAmount || 0, total: tax.totalGst || 0,
    });
    return { sales: totals(raw.outwardSupplies), purchases: totals(raw.eligibleInputTaxCredit), net: totals(raw.netTaxLiability) };
  },
  /** Every item sold at the moment, and any other that still has stock or moved in these dates. */
  stock: async (params: { from?: string; to?: string }): Promise<StockReportRow[]> => {
    const raw = (await api.get<Raw>(`/reports/stock${queryString(normalizeParams(params))}`)).data;
    return (raw.items || [])
      .filter((item: Raw) => item.isActive || item.closingStock || item.openingStock || item.stockIn || item.stockOut)
      .map((item: Raw): StockReportRow => ({
        item: normalizeItem(item),
        openingStock: item.openingStock, stockIn: item.stockIn, stockOut: item.stockOut, closingStock: item.closingStock,
        stockValue: item.stockValue, retailValue: item.retailValue,
      }));
  },
  profitLoss: async (params: { from?: string; to?: string }): Promise<ProfitLossData> => {
    const raw = (await api.get<Raw>(`/reports/profit-loss${queryString(normalizeParams(params))}`)).data;
    return {
      revenue: raw.revenue?.netSales || 0,
      costOfGoodsSold: raw.costOfGoodsSold || 0,
      grossProfit: raw.grossProfit || 0,
      expenses: raw.operatingExpenses?.total || 0,
      netProfit: raw.netProfit || 0,
      expenseBreakdown: raw.operatingExpenses?.items || [],
    };
  },
};
/** Customers carry a state code or a state name. Returns want both: "27-Maharashtra". */
function placeOfSupply(value?: string | null) {
  const state = STATES.find(({ code, name }) => code === value || name.toLowerCase() === value?.toLowerCase());
  return state ? `${state.code}-${state.name}` : value || '';
}

export const statementService = {
  get: async (kind: PartyKind, id: string, params: { from?: string; to?: string } = {}) =>
    (await api.get<Statement>(`/${kind}s/${id}/statement${queryString(normalizeParams(params))}`)).data,
  /** A positive amount adds to what is owed, a negative one takes it off. */
  adjust: async (kind: PartyKind, id: string, payload: { amount: number; notes: string; paymentDate: string }) => {
    await api.post(`/${kind}s/${id}/adjust-credit`, payload);
  },
};

export const backupService = {
  export: async () => (await api.get<Blob>('/backup/export', { responseType: 'blob' })).data,
  restore: async (backup: Record<string, unknown>) => (await api.post<{ message: string }>('/backup/import', { confirm: true, backup }, { timeout: 120000 })).data,
};
