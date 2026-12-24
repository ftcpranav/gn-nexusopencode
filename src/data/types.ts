/**
 * DataStore interface — the single contract between UI and data layer.
 *
 * Both DemoStore (localStorage) and ConvexStore (Convex) implement this.
 * All methods return Promises so the interface is uniform across both modes.
 */

import type {
  Batch,
  Order,
  OrderLine,
  Product,
  ReorderSuggestion,
  Sale,
  Settings,
  Stocktake,
  Supplier,
  WasteLog,
} from "../core/types";

export type {
  Batch,
  FefoResult,
  Order,
  OrderLine,
  Product,
  ReorderSuggestion,
  Sale,
  Settings,
  Stocktake,
  StocktakeLine,
  Supplier,
  WasteLog,
} from "../core/types";

/** A change notification: which entity type changed. */
export type StoreEvent =
  | { type: "products" }
  | { type: "batches"; productId: string }
  | { type: "suppliers" }
  | { type: "orders" }
  | { type: "orderLines"; orderId: string }
  | { type: "sales" }
  | { type: "waste" }
  | { type: "stocktakes" }
  | { type: "settings" }
  | { type: "reset" };

export interface DataStore {
  // ---------- Products ----------
  getProducts(): Promise<Product[]>;
  getProduct(id: string): Promise<Product | null>;
  createProduct(product: Omit<Product, "id">): Promise<string>;
  updateProduct(id: string, patch: Partial<Omit<Product, "id">>): Promise<void>;
  deleteProduct(id: string): Promise<void>;

  // ---------- Batches ----------
  getBatches(productId: string): Promise<Batch[]>;
  createBatch(batch: Omit<Batch, "id">): Promise<string>;
  updateBatch(id: string, patch: Partial<Omit<Batch, "id">>): Promise<void>;

  // ---------- Suppliers ----------
  getSuppliers(): Promise<Supplier[]>;
  createSupplier(supplier: Omit<Supplier, "id">): Promise<string>;
  updateSupplier(id: string, patch: Partial<Omit<Supplier, "id">>): Promise<void>;

  // ---------- Orders ----------
  getOrders(status?: Order["status"]): Promise<Order[]>;
  getOrder(id: string): Promise<Order | null>;
  createDraftOrder(supplierId: string): Promise<string>;
  addOrderLine(orderId: string, productId: string, qty: number, unitCost: number): Promise<string>;
  updateOrderLine(orderLineId: string, patch: Partial<OrderLine>): Promise<void>;
  sendOrder(orderId: string): Promise<void>;

  // ---------- Order lines ----------
  getOrderLines(orderId: string): Promise<OrderLine[]>;

  // ---------- Sales ----------
  getSales(productId?: string): Promise<Sale[]>;
  recordSale(productId: string, qty: number, price: number, source?: "manual" | "square", externalId?: string): Promise<string>;

  // ---------- Waste ----------
  getWasteLogs(): Promise<WasteLog[]>;
  logWaste(productId: string, batchId: string | null, qty: number, reason: string, dollarValue: number): Promise<string>;

  // ---------- Stocktakes ----------
  getStocktakes(): Promise<Stocktake[]>;
  openStocktake(): Promise<string>;
  setStocktakeLine(stocktakeId: string, productId: string, countedQty: number): Promise<void>;
  confirmStocktake(stocktakeId: string): Promise<void>;

  // ---------- Settings ----------
  getSettings(): Promise<Settings | null>;
  updateSettings(patch: Partial<Omit<Settings, "id" | "storeId">>): Promise<void>;

  // ---------- Forecasting ----------
  suggestOrders(): Promise<ReorderSuggestion[]>;

  // ---------- Reactive ----------
  subscribe(callback: (event: StoreEvent) => void): () => void;
  refresh(): Promise<void>;
  reset(): Promise<void>;
  isSeeded(): boolean;
}
