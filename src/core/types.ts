/**
 * Shared core types for GN Nexus business logic.
 * Pure TypeScript — no Convex, no browser dependencies.
 * Used identically by DemoStore (localStorage) and ConvexStore (Convex).
 */

/** Money is stored as integer cents to avoid floating point issues. */
export type Money = number;

/** ISO date string (YYYY-MM-DD) stored internally; DD/MM/YYYY for display. */
export type IsoDate = string;

/** A batch of stock with an expiry date. FEFO = First Expiry, First Out. */
export interface Batch {
  id: string;
  productId: string;
  quantity: number; // remaining units
  expiryDate: IsoDate;
  receivedAt: number; // epoch ms
  costPerUnit: Money; // per unit, in cents
  source: "delivery" | "adjustment" | "stocktake";
}

export interface Product {
  id: string;
  supplierId: string | null;
  name: string;
  barcode: string | null;
  sku: string | null;
  unit: string; // "each", "kg", "box", etc.
  packSize: number; // units per pack
  cost: Money; // cost per unit, cents
  price: Money; // selling price per unit, cents
  lowStockBuffer: number; // reorder when stock <= buffer
  category: string | null;
}

export interface Supplier {
  id: string;
  name: string;
  contactMethod: "email" | "message";
  contact: string;
  deliveryDays: string[]; // e.g. ["mon", "wed", "fri"]
  orderCutoff: string; // "HH:MM" local time
  leadTimeDays: number;
  minOrder: Money; // currency minimum, cents
}

export interface OrderLine {
  id: string;
  orderId: string;
  productId: string;
  qty: number;
  unitCost: Money; // cents
  receivedQty: number;
}

export interface Order {
  id: string;
  number: string; // e.g. "#4082"
  supplierId: string;
  status: "draft" | "sent" | "received" | "cancelled";
  expectedDate: IsoDate | null;
  total: Money; // cents
  createdAt: number; // epoch ms
}

export interface Sale {
  id: string;
  productId: string;
  qty: number;
  price: Money; // cents per unit
  soldAt: number; // epoch ms
  source: "manual" | "square";
  externalId: string | null;
}

export interface WasteLog {
  id: string;
  productId: string;
  batchId: string | null;
  qty: number;
  reason: string;
  dollarValue: Money; // cents
  createdAt: number; // epoch ms
}

export interface StocktakeLine {
  id: string;
  stocktakeId: string;
  productId: string;
  countedQty: number;
  systemQty: number;
  difference: number;
}

export interface Stocktake {
  id: string;
  status: "open" | "confirmed";
  createdAt: number; // epoch ms
  confirmedAt: number | null;
}

export interface Settings {
  id: string;
  storeId: string;
  expiryWarningDays: number;
  dateFormat: string; // default "DD/MM/YYYY"
  notifyLowStock: boolean;
  notifyExpiry: boolean;
  notifyWaste: boolean;
  /** Optional weekly purchasing budget, in cents. */
  weeklyBudget?: Money;
}

/** Result of a FEFO deduction. */
export interface FefoResult {
  saleId: string;
  totalDeducted: number; // units deducted
  deductions: Array<{ batchId: string; qty: number }>;
  remainingUnfulfilled: number; // 0 if fully fulfilled
}

/** Result of receiving a delivery. */
export interface ReceiveResult {
  orderId: string;
  shortages: Array<{ productId: string; shortBy: number }>;
}

/** Result of logging waste. */
export interface WasteResult {
  wasteId: string;
}

/** A reorder suggestion from the forecasting engine. */
export interface ReorderSuggestion {
  productId: string;
  supplierId: string | null;
  productName: string;
  currentStock: number;
  velocity7d: number; // units per day
  velocity30d: number; // units per day
  daysOfStock: number; // days of stock remaining
  expiryPressure: "none" | "low" | "medium" | "high";
  suggestedQty: number; // recommended order quantity (units)
  reason: string; // plain-English explanation
}

/** Error type for business logic failures. */
export class BusinessError extends Error {
  code:
    | "INSUFFICIENT_STOCK"
    | "DUPLICATE_EXTERNAL_ID"
    | "INVALID_QUANTITY"
    | "NOT_FOUND"
    | "ALREADY_CONFIRMED"
    | "NOT_A_DRAFT";

  constructor(
    code:
      | "INSUFFICIENT_STOCK"
      | "DUPLICATE_EXTERNAL_ID"
      | "INVALID_QUANTITY"
      | "NOT_FOUND"
      | "ALREADY_CONFIRMED"
      | "NOT_A_DRAFT",
    message: string
  ) {
    super(message);
    this.name = "BusinessError";
    this.code = code;
  }
}
