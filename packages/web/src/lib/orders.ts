import api from './api';
import { getId, queryString } from './utils';
import type { Customer, GstType, Item, ListParams, Paginated, Supplier } from './types';

export type OrderMode = 'sale' | 'purchase';
export type BusinessOrderStatus = 'DRAFT' | 'CONFIRMED' | 'PARTIALLY_FULFILLED' | 'FULFILLED' | 'CANCELLED';

export interface BusinessOrderLine {
  id?: string;
  itemId?: string | null;
  itemName: string;
  name?: string;
  description?: string | null;
  isCustom?: boolean;
  purchasePrice?: number;
  hsnCode?: string | null;
  unit: string;
  quantity: number;
  fulfilledQuantity?: number;
  rate: number;
  discount: number;
  gstRate: number;
  taxableAmount: number;
  totalAmount: number;
  item?: Item | null;
}

export interface BusinessOrder {
  id: string;
  orderNumber: string;
  sequence: number;
  orderDate: string;
  expectedDate?: string | null;
  createdAt?: string;
  updatedAt?: string;
  status: BusinessOrderStatus;
  gstType: GstType;
  customerId?: string | null;
  supplierId?: string;
  customer?: Customer | null;
  supplier?: Supplier | null;
  subtotal: number;
  discount: number;
  orderDiscount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalGst: number;
  grandTotal: number;
  notes?: string | null;
  items: BusinessOrderLine[];
  fulfilledDiscount?: number;
  fulfillments?: Array<{ requestId: string; documentId: string; documentNumber: string; createdAt: string; items: Array<{ orderItemId: string; quantity: number }> }> | null;
  convertedSaleId?: string | null;
  convertedPurchaseId?: string | null;
  convertedSale?: { id: string; invoiceNumber: string; status: string; grandTotal: number } | null;
  convertedPurchase?: { id: string; billNumber: string; status: string; grandTotal: number } | null;
}

export interface OrderLinePayload {
  itemId?: string;
  custom?: boolean;
  name?: string;
  description?: string | null;
  hsnCode?: string | null;
  unit?: string;
  quantity: number;
  rate: number;
  discount: number;
  gstRate: number;
  purchasePrice?: number;
}

export interface OrderPayload {
  customerId?: string | null;
  supplierId?: string;
  orderDate: string;
  expectedDate?: string | null;
  status?: 'DRAFT' | 'CONFIRMED' | 'CANCELLED';
  gstType: GstType;
  discount: number;
  notes?: string | null;
  items: OrderLinePayload[];
}

export interface OrderConversionResult {
  order: BusinessOrder;
  sale?: { id: string };
  purchase?: { id: string };
}

export interface OrderFulfillmentPayload {
  requestId: string;
  items: Array<{ orderItemId: string; quantity: number }>;
}

type Raw = Record<string, any>;
const endpoint = (mode: OrderMode) => mode === 'sale' ? '/sales-orders' : '/purchase-orders';
const normalizeOrder = (value: Raw): BusinessOrder => ({
  ...value,
  gstType: value.gstType === 'INTRA' ? 'INTRA_STATE' : value.gstType === 'INTER' ? 'INTER_STATE' : value.gstType,
  items: (value.items || []).map((line: Raw) => ({ ...line, name: line.itemName ?? line.name })),
} as BusinessOrder);
const payloadFor = (payload: Partial<OrderPayload>) => ({
  ...payload,
  gstType: payload.gstType === 'INTRA_STATE' ? 'INTRA' : payload.gstType === 'INTER_STATE' ? 'INTER' : payload.gstType,
  // An emptied field is sent as null, which clears it. A field left out of the payload stays as it is.
  expectedDate: payload.expectedDate === undefined ? undefined : payload.expectedDate || null,
  notes: payload.notes === undefined ? undefined : payload.notes || null,
});
const paramsFor = (params: ListParams = {}) => {
  const output: ListParams = { ...params };
  if (output.from !== undefined) { output.startDate = output.from; delete output.from; }
  if (output.to !== undefined) { output.endDate = output.to; delete output.to; }
  return output;
};

/**
 * Names one attempt to deliver an order. Sending the same id again returns the first result instead of
 * delivering twice, so it is made once per dialog. randomUUID is missing on plain http addresses.
 */
export function deliveryId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const orderService = {
  list: async (mode: OrderMode, params: ListParams = {}): Promise<Paginated<BusinessOrder>> => {
    const { data } = await api.get<Raw>(`${endpoint(mode)}${queryString(paramsFor(params))}`);
    return {
      items: (data.items || []).map(normalizeOrder),
      total: data.total ?? 0,
      page: data.page ?? params.page ?? 1,
      limit: data.limit ?? params.limit ?? 20,
      totalPages: data.totalPages ?? 1,
    };
  },
  get: async (mode: OrderMode, id: string) => normalizeOrder((await api.get<Raw>(`${endpoint(mode)}/${id}`)).data.order),
  create: async (mode: OrderMode, payload: OrderPayload) => normalizeOrder((await api.post<Raw>(endpoint(mode), payloadFor(payload))).data.order),
  update: async (mode: OrderMode, id: string, payload: Partial<OrderPayload>) => normalizeOrder((await api.patch<Raw>(`${endpoint(mode)}/${id}`, payloadFor(payload))).data.order),
  cancel: async (mode: OrderMode, id: string) => normalizeOrder((await api.patch<Raw>(`${endpoint(mode)}/${id}/cancel`)).data.order),
  convert: async (mode: OrderMode, id: string): Promise<OrderConversionResult> => {
    const { data } = await api.post<Raw>(`${endpoint(mode)}/${id}/convert`);
    return { ...data, order: normalizeOrder(data.order) };
  },
  fulfill: async (mode: OrderMode, id: string, payload: OrderFulfillmentPayload): Promise<OrderConversionResult> => {
    const { data } = await api.post<Raw>(`${endpoint(mode)}/${id}/fulfill`, payload);
    return { ...data, order: normalizeOrder(data.order) };
  },
  id: getId,
};
