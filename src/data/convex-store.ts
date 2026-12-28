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
  ReceiveDeliveryInputLine,
  ReceiveResult,
  ReorderSuggestion,
  Sale,
  Settings,
  Stocktake,
  StocktakeLine,
  Supplier,
  WasteLog,
  StoreEvent,
  DataStore,
} from "./types";

type ConvexCaller = {
  query: <T>(func: any, args?: any) => Promise<T>;
  mutation: <T>(func: any, args?: any) => Promise<T>;
};

/** Strip undefined keys from a patch object (Convex optional args). */
function omitUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) out[key] = value;
  }
  return out as Partial<T>;
}

export class ConvexStore implements DataStore {
  private convex: ConvexCaller;
  private storeId: string;
  private subscribers: Array<(event: StoreEvent) => void> = [];

  constructor(convex: ConvexCaller, storeId: string) {
    this.convex = convex;
    this.storeId = storeId;
  }

  // ---------- Store ----------
  async getStoreName(): Promise<string> {
    const store = await this.convex.query<{ id: string; name: string }>(
      api.stores.getStore,
      { storeId: this.storeId }
    );
    return store.name;
  }

  async updateStoreName(name: string): Promise<void> {
    await this.convex.mutation(api.stores.update, {
      storeId: this.storeId,
      name,
    });
    this.emit({ type: "store" });
  }

  // ---------- Products ----------
  async getProducts(): Promise<Product[]> {
    const products = await this.convex.query<any[]>(api.products.listByStore, {
      storeId: this.storeId,
      search: "",
    });
    return products.map((p) => ({
      id: p.id,
      supplierId: p.supplierId ?? null,
      name: p.name,
      barcode: p.barcode ?? null,
      sku: p.sku ?? null,
      unit: p.unit,
      packSize: p.packSize,
      cost: p.cost,
      price: p.price,
      lowStockBuffer: p.lowStockBuffer,
      category: p.category ?? null,
    }));
  }

  async getProduct(id: string): Promise<Product | null> {
    const all = await this.getProducts();
    return all.find((p) => p.id === id) ?? null;
  }

  async createProduct(product: Omit<Product, "id">): Promise<string> {
    const id = await this.convex.mutation<string>(api.products.create, {
      storeId: this.storeId,
      supplierId: product.supplierId,
      name: product.name,
      barcode: product.barcode,
      sku: product.sku,
      unit: product.unit,
      packSize: product.packSize,
      cost: product.cost,
      price: product.price,
      lowStockBuffer: product.lowStockBuffer,
      category: product.category,
    });
    this.emit({ type: "products" });
    return id;
  }

  async updateProduct(id: string, patch: Partial<Omit<Product, "id">>): Promise<void> {
    await this.convex.mutation(api.products.update, {
      storeId: this.storeId,
      productId: id,
      patch: omitUndefined({ ...patch }),
    });
    this.emit({ type: "products" });
  }

  async deleteProduct(id: string): Promise<void> {
    await this.convex.mutation(api.products.remove, {
      storeId: this.storeId,
      productId: id,
    });
    this.emit({ type: "products" });
  }

  // ---------- Batches ----------
  async getBatches(productId: string): Promise<Batch[]> {
    const batches = await this.convex.query<any[]>(api.batches.listByProduct, {
      storeId: this.storeId,
      productId,
    });
    return batches.map((b) => ({
      id: b.id,
      productId: b.productId,
      quantity: b.quantity,
      expiryDate: b.expiryDate,
      receivedAt: b.receivedAt,
      costPerUnit: b.costPerUnit,
      source: b.source,
    }));
  }

  async createBatch(batch: Omit<Batch, "id">): Promise<string> {
    const id = await this.convex.mutation<string>(api.batches.create, {
      storeId: this.storeId,
      productId: batch.productId,
      quantity: batch.quantity,
      expiryDate: batch.expiryDate,
      receivedAt: batch.receivedAt,
      costPerUnit: batch.costPerUnit,
      source: batch.source,
    });
    this.emit({ type: "batches", productId: batch.productId });
    return id;
  }

  async updateBatch(id: string, patch: Partial<Omit<Batch, "id">>): Promise<void> {
    await this.convex.mutation(api.batches.update, {
      storeId: this.storeId,
      batchId: id,
      patch: omitUndefined({ ...patch }),
    });
    this.emit({ type: "batches", productId: patch.productId ?? "" });
  }

  // ---------- Suppliers ----------
  async getSuppliers(): Promise<Supplier[]> {
    const suppliers = await this.convex.query<any[]>(api.suppliers.listByStore, {
      storeId: this.storeId,
    });
    return suppliers.map((s) => ({
      id: s.id,
      name: s.name,
      contactMethod: s.contactMethod,
      contact: s.contact,
      deliveryDays: s.deliveryDays,
      orderCutoff: s.orderCutoff,
      leadTimeDays: s.leadTimeDays,
      minOrder: s.minOrder,
    }));
  }

  async createSupplier(supplier: Omit<Supplier, "id">): Promise<string> {
    const id = await this.convex.mutation<string>(api.suppliers.create, {
      storeId: this.storeId,
      name: supplier.name,
      contactMethod: supplier.contactMethod,
      contact: supplier.contact,
      deliveryDays: supplier.deliveryDays,
      orderCutoff: supplier.orderCutoff,
      leadTimeDays: supplier.leadTimeDays,
      minOrder: supplier.minOrder,
    });
    this.emit({ type: "suppliers" });
    return id;
  }

  async updateSupplier(id: string, patch: Partial<Omit<Supplier, "id">>): Promise<void> {
    await this.convex.mutation(api.suppliers.update, {
      storeId: this.storeId,
      supplierId: id,
      patch: omitUndefined({ ...patch }),
    });
    this.emit({ type: "suppliers" });
  }

  // ---------- Orders ----------
  async getOrders(status?: Order["status"]): Promise<Order[]> {
    const orders = await this.convex.query<any[]>(api.orders.listOrders, {
      storeId: this.storeId,
      ...(status ? { status } : {}),
    });
    return orders.map((o) => ({
      id: o.id,
      number: o.number,
      supplierId: o.supplierId,
      status: o.status,
      expectedDate: o.expectedDate ?? null,
      total: o.total,
      createdAt: o.createdAt,
    }));
  }

  async getOrder(id: string): Promise<Order | null> {
    const all = await this.getOrders();
    return all.find((o) => o.id === id) ?? null;
  }

  async createDraftOrder(supplierId: string): Promise<string> {
    const id = await this.convex.mutation<string>(api.orders.createDraftOrder, {
      storeId: this.storeId,
      supplierId,
    });
    this.emit({ type: "orders" });
    return id;
  }

  async addOrderLine(orderId: string, productId: string, qty: number, unitCost: number): Promise<string> {
    const id = await this.convex.mutation<string>(api.orders.addOrderLine, {
      storeId: this.storeId,
      orderId,
      productId,
      qty,
      unitCost,
    });
    this.emit({ type: "orderLines", orderId });
    this.emit({ type: "orders" });
    return id;
  }

  async updateOrderLine(orderLineId: string, patch: Partial<OrderLine>): Promise<void> {
    await this.convex.mutation(api.orders.updateOrderLine, {
      storeId: this.storeId,
      orderLineId,
      patch: omitUndefined({
        productId: patch.productId,
        qty: patch.qty,
        unitCost: patch.unitCost,
        receivedQty: patch.receivedQty,
      }),
    });
    this.emit({ type: "orderLines", orderId: "" });
    this.emit({ type: "orders" });
  }

  async removeOrderLine(orderLineId: string): Promise<void> {
    const orderId = await this.convex.mutation<string>(api.orders.removeOrderLine, {
      storeId: this.storeId,
      orderLineId,
    });
    this.emit({ type: "orderLines", orderId });
    this.emit({ type: "orders" });
  }

  async sendOrder(orderId: string): Promise<void> {
    await this.convex.mutation(api.orders.approveAndSendOrder, { storeId: this.storeId, orderId });
    this.emit({ type: "orders" });
  }

  async receiveDelivery(
    orderId: string,
    lines: ReceiveDeliveryInputLine[]
  ): Promise<ReceiveResult> {
    const result = await this.convex.mutation<ReceiveResult>(api.stock.receiveDelivery, {
      storeId: this.storeId,
      orderId,
      lines,
    });
    this.emit({ type: "orders" });
    this.emit({ type: "orderLines", orderId });
    this.emit({ type: "batches", productId: "" });
    return result;
  }

  // ---------- Order lines ----------
  async getOrderLines(orderId: string): Promise<OrderLine[]> {
    const lines = await this.convex.query<any[]>(api.orders.getOrderLines, { orderId });
    return lines.map((l) => ({
      id: l.id,
      orderId,
      productId: l.productId,
      qty: l.qty,
      unitCost: l.unitCost,
      receivedQty: l.receivedQty,
    }));
  }

  // ---------- Sales ----------
  async getSales(productId?: string): Promise<Sale[]> {
    const sales = await this.convex.query<any[]>(api.sales.listSales, {
      storeId: this.storeId,
      ...(productId ? { productId } : {}),
    });
    return sales.map((s) => ({
      id: s.id,
      productId: s.productId,
      qty: s.qty,
      price: s.price,
      soldAt: s.soldAt,
      source: s.source,
      externalId: s.externalId ?? null,
    }));
  }

  async recordSale(productId: string, qty: number, price: number, source: "manual" | "square" = "manual", externalId: string | null = null): Promise<string> {
    const args: Record<string, unknown> = {
      storeId: this.storeId,
      productId,
      qty,
      price,
      source,
    };
    if (externalId != null) args.externalId = externalId;
    const id = await this.convex.mutation<string>(api.stock.recordSale, args);
    this.emit({ type: "sales" });
    this.emit({ type: "batches", productId });
    return id;
  }

  // ---------- Waste ----------
  async getWasteLogs(): Promise<WasteLog[]> {
    const logs = await this.convex.query<any[]>(api.stock.listWasteLogs, {
      storeId: this.storeId,
    });
    return logs.map((w) => ({
      id: w.id,
      productId: w.productId,
      batchId: w.batchId ?? null,
      qty: w.qty,
      reason: w.reason,
      dollarValue: w.dollarValue,
      createdAt: w.createdAt,
    }));
  }

  async logWaste(productId: string, batchId: string | null, qty: number, reason: string, dollarValue: number): Promise<string> {
    const args: Record<string, unknown> = {
      storeId: this.storeId,
      productId,
      qty,
      reason,
      dollarValue,
    };
    if (batchId != null) args.batchId = batchId;
    const id = await this.convex.mutation<string>(api.stock.logWaste, args);
    this.emit({ type: "waste" });
    this.emit({ type: "batches", productId });
    return id;
  }

  // ---------- Stocktakes ----------
  async getStocktakes(): Promise<Stocktake[]> {
    return this.convex.query(api.stock.listStocktakes, { storeId: this.storeId });
  }

  async openStocktake(): Promise<string> {
    const id = await this.convex.mutation<string>(api.stock.openStocktake, {
      storeId: this.storeId,
    });
    this.emit({ type: "stocktakes" });
    return id;
  }

  async getStocktakeLines(stocktakeId: string): Promise<StocktakeLine[]> {
    const lines = await this.convex.query<any[]>(api.stock.listStocktakeLines, {
      stocktakeId,
    });
    return lines.map((l) => ({
      id: l.id,
      stocktakeId: l.stocktakeId,
      productId: l.productId,
      countedQty: l.countedQty,
      systemQty: l.systemQty,
      difference: l.difference,
    }));
  }

  async setStocktakeLine(stocktakeId: string, productId: string, countedQty: number): Promise<void> {
    await this.convex.mutation(api.stock.setStocktakeLine, {
      stocktakeId,
      productId,
      countedQty,
    });
    this.emit({ type: "stocktakes" });
  }

  async confirmStocktake(stocktakeId: string): Promise<void> {
    await this.convex.mutation(api.stock.confirmStocktake, { storeId: this.storeId, stocktakeId });
    this.emit({ type: "stocktakes" });
    this.emit({ type: "batches", productId: "" });
  }

  // ---------- Settings ----------
  async getSettings(): Promise<Settings | null> {
    return this.convex.query(api.settings.getByStore, { storeId: this.storeId });
  }

  async updateSettings(patch: Partial<Omit<Settings, "id" | "storeId">>): Promise<void> {
    await this.convex.mutation(api.settings.updateSettings, {
      storeId: this.storeId,
      patch: omitUndefined({ ...patch }),
    });
    this.emit({ type: "settings" });
  }

  // ---------- Forecasting ----------
  async suggestOrders(): Promise<ReorderSuggestion[]> {
    return this.convex.query(api.forecast.getReorderSuggestions, {
      storeId: this.storeId,
    });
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
    return Promise.reject(new Error("Demo mode only"));
  }

  isSeeded(): boolean {
    return true;
  }

  private emit(event: StoreEvent): void {
    this.subscribers.forEach((cb) => cb(event));
  }
}
