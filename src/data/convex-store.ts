/**
 * ConvexStore — wraps existing Convex functions, calling src/core/
 * pure functions where possible so both modes behave identically.
 *
 * Accepts a "convex caller" with `query` and `mutation` methods, so it works
 * with convex-test in tests and with ConvexReactClient hooks in React.
 */

import { api } from "../../convex/_generated/api";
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
  StoreEvent,
  DataStore,
} from "./types";

type ConvexCaller = {
  query: <T>(func: any, args?: any) => Promise<T>;
  mutation: <T>(func: any, args?: any) => Promise<T>;
};

export class ConvexStore implements DataStore {
  private convex: ConvexCaller;
  private storeId: string;
  private subscribers: Array<(event: StoreEvent) => void> = [];

  constructor(convex: ConvexCaller, storeId: string) {
    this.convex = convex;
    this.storeId = storeId;
  }

  // ---------- Products ----------
  async getProducts(): Promise<Product[]> {
    return this.convex.query(api.products.listByStore, {
      storeId: this.storeId,
      search: "",
    });
  }

  async getProduct(id: string): Promise<Product | null> {
    const all = await this.getProducts();
    return all.find((p) => p.id === id) ?? null;
  }

  async createProduct(product: Omit<Product, "id">): Promise<string> {
    throw new Error("ConvexStore.createProduct not yet implemented in Convex schema");
  }

  async updateProduct(id: string, patch: Partial<Omit<Product, "id">>): Promise<void> {
    throw new Error("ConvexStore.updateProduct not yet implemented in Convex schema");
  }

  async deleteProduct(id: string): Promise<void> {
    throw new Error("ConvexStore.deleteProduct not yet implemented in Convex schema");
  }

  // ---------- Batches ----------
  async getBatches(productId: string): Promise<Batch[]> {
    throw new Error("ConvexStore.getBatches not yet implemented in Convex schema");
  }

  async createBatch(batch: Omit<Batch, "id">): Promise<string> {
    throw new Error("ConvexStore.createBatch not yet implemented in Convex schema");
  }

  async updateBatch(id: string, patch: Partial<Omit<Batch, "id">>): Promise<void> {
    throw new Error("ConvexStore.updateBatch not yet implemented in Convex schema");
  }

  // ---------- Suppliers ----------
  async getSuppliers(): Promise<Supplier[]> {
    throw new Error("ConvexStore.getSuppliers not yet implemented in Convex schema");
  }

  async createSupplier(supplier: Omit<Supplier, "id">): Promise<string> {
    throw new Error("ConvexStore.createSupplier not yet implemented in Convex schema");
  }

  async updateSupplier(id: string, patch: Partial<Omit<Supplier, "id">>): Promise<void> {
    throw new Error("ConvexStore.updateSupplier not yet implemented in Convex schema");
  }

  // ---------- Orders ----------
  async getOrders(status?: Order["status"]): Promise<Order[]> {
    return this.convex.query(api.orders.listOrders, { storeId: this.storeId, status });
  }

  async getOrder(id: string): Promise<Order | null> {
    const all = await this.getOrders();
    return all.find((o) => o.id === id) ?? null;
  }

  async createDraftOrder(supplierId: string): Promise<string> {
    return this.convex.mutation(api.orders.createDraftOrder, { storeId: this.storeId, supplierId });
  }

  async addOrderLine(orderId: string, productId: string, qty: number, unitCost: number): Promise<string> {
    return this.convex.mutation(api.orders.addOrderLine, {
      storeId: this.storeId,
      orderId,
      productId,
      qty,
      unitCost,
    });
  }

  async updateOrderLine(orderLineId: string, patch: Partial<OrderLine>): Promise<void> {
    throw new Error("ConvexStore.updateOrderLine not yet implemented in Convex schema");
  }

  async sendOrder(orderId: string): Promise<void> {
    await this.convex.mutation(api.orders.approveAndSendOrder, { storeId: this.storeId, orderId });
  }

  // ---------- Order lines ----------
  async getOrderLines(orderId: string): Promise<OrderLine[]> {
    return this.convex.query(api.orders.getOrderLines, { orderId });
  }

  // ---------- Sales ----------
  async getSales(productId?: string): Promise<Sale[]> {
    throw new Error("ConvexStore.getSales not yet implemented in Convex schema");
  }

  async recordSale(productId: string, qty: number, price: number, source: "manual" | "square" = "manual", externalId: string | null = null): Promise<string> {
    return this.convex.mutation(api.stock.recordSale, {
      storeId: this.storeId,
      productId,
      qty,
      price,
      source,
      externalId,
    });
  }

  // ---------- Waste ----------
  async getWasteLogs(): Promise<WasteLog[]> {
    return this.convex.query(api.stock.listWasteLogs, { storeId: this.storeId });
  }

  async logWaste(productId: string, batchId: string | null, qty: number, reason: string, dollarValue: number): Promise<string> {
    return this.convex.mutation(api.stock.logWaste, {
      storeId: this.storeId,
      productId,
      batchId,
      qty,
      reason,
      dollarValue,
    });
  }

  // ---------- Stocktakes ----------
  async getStocktakes(): Promise<Stocktake[]> {
    throw new Error("ConvexStore.getStocktakes not yet implemented in Convex schema");
  }

  async openStocktake(): Promise<string> {
    return this.convex.mutation(api.stock.openStocktake, { storeId: this.storeId });
  }

  async setStocktakeLine(stocktakeId: string, productId: string, countedQty: number): Promise<void> {
    await this.convex.mutation(api.stock.setStocktakeLine, {
      stocktakeId,
      productId,
      countedQty,
    });
  }

  async confirmStocktake(stocktakeId: string): Promise<void> {
    await this.convex.mutation(api.stock.confirmStocktake, { storeId: this.storeId, stocktakeId });
  }

  // ---------- Settings ----------
  async getSettings(): Promise<Settings | null> {
    return this.convex.query(api.settings.getByStore, { storeId: this.storeId });
  }

  async updateSettings(patch: Partial<Omit<Settings, "id" | "storeId">>): Promise<void> {
    throw new Error("ConvexStore.updateSettings not yet implemented in Convex schema");
  }

  // ---------- Forecasting ----------
  async suggestOrders(): Promise<ReorderSuggestion[]> {
    throw new Error("ConvexStore.suggestOrders not yet implemented — use Convex suggestOrders mutation instead");
  }

  // ---------- Reactive ----------
  subscribe(callback: (event: StoreEvent) => void): () => void {
    this.subscribers.push(callback);
    return () => {
      this.subscribers = this.subscribers.filter((cb) => cb !== callback);
    };
  }

  async refresh(): Promise<void> {
    this.emit({ type: "reset" });
  }

  reset(): Promise<void> {
    throw new Error("Demo mode only");
  }

  isSeeded(): boolean {
    return false;
  }

  private emit(event: StoreEvent): void {
    this.subscribers.forEach((cb) => cb(event));
  }
}
