/**
 * DemoStore — in-memory + localStorage persistence.
 * Seeded with "Maria's Bakery": 16 products, 3 suppliers, varied-expiry batches,
 * some sales history, one open order.
 *
 * Zero accounts, zero keys, no network. Works offline.
 */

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
import { deductStockFefo } from "../core/fefo";
import { setStocktakeLine as coreSetStocktakeLine } from "../core/stocktake";
import {
  applyStocktake,
  createStocktake,
} from "../core/stocktake";
import { receiveDelivery as coreReceiveDelivery } from "../core/receiving";
import {
  getReorderSuggestionsPure,
} from "../core/forecast";
import { nextOrderNumber } from "../core/orders";
import { todayIso, addDays } from "../core/date";

const STORAGE_KEY = "gn-nexus-demo-store";

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// ---------- Seed data ----------

function seedProducts(): Product[] {
  return [
    { id: "p1", supplierId: "s1", name: "Sourdough Loaf", barcode: null, sku: "SRD-001", unit: "each", packSize: 1, cost: 250, price: 500, lowStockBuffer: 10, category: "Bread" },
    { id: "p2", supplierId: "s1", name: "Baguette", barcode: null, sku: "BAG-002", unit: "each", packSize: 1, cost: 150, price: 350, lowStockBuffer: 15, category: "Bread" },
    { id: "p3", supplierId: "s1", name: "Croissant", barcode: null, sku: "CRO-003", unit: "each", packSize: 12, cost: 80, price: 250, lowStockBuffer: 24, category: "Pastry" },
    { id: "p4", supplierId: "s1", name: "Chocolate Croissant", barcode: null, sku: "CHO-004", unit: "each", packSize: 12, cost: 100, price: 300, lowStockBuffer: 24, category: "Pastry" },
    { id: "p5", supplierId: "s1", name: "Wholemeal Loaf", barcode: null, sku: "WHM-005", unit: "each", packSize: 1, cost: 200, price: 450, lowStockBuffer: 10, category: "Bread" },
    { id: "p6", supplierId: "s2", name: "Milk 2L", barcode: null, sku: "MLK-006", unit: "bottle", packSize: 1, cost: 180, price: 320, lowStockBuffer: 6, category: "Dairy" },
    { id: "p7", supplierId: "s2", name: "Butter 250g", barcode: null, sku: "BTR-007", unit: "pack", packSize: 1, cost: 300, price: 550, lowStockBuffer: 8, category: "Dairy" },
    { id: "p8", supplierId: "s2", name: "Eggs (dozen)", barcode: null, sku: "EGG-008", unit: "dozen", packSize: 1, cost: 400, price: 700, lowStockBuffer: 5, category: "Dairy" },
    { id: "p9", supplierId: "s3", name: "Apples", barcode: null, sku: "APP-009", unit: "kg", packSize: 1, cost: 200, price: 450, lowStockBuffer: 5, category: "Produce" },
    { id: "p10", supplierId: "s3", name: "Bananas", barcode: null, sku: "BAN-010", unit: "kg", packSize: 1, cost: 150, price: 300, lowStockBuffer: 10, category: "Produce" },
    { id: "p11", supplierId: "s3", name: "Strawberries", barcode: null, sku: "STR-011", unit: "punnet", packSize: 1, cost: 300, price: 600, lowStockBuffer: 5, category: "Produce" },
    { id: "p12", supplierId: "s3", name: "Blueberries", barcode: null, sku: "BLU-012", unit: "punnet", packSize: 1, cost: 400, price: 800, lowStockBuffer: 5, category: "Produce" },
    { id: "p13", supplierId: "s1", name: "Plain Flour 1kg", barcode: null, sku: "FLR-013", unit: "bag", packSize: 1, cost: 150, price: 300, lowStockBuffer: 10, category: "Baking" },
    { id: "p14", supplierId: "s1", name: "Sugar 1kg", barcode: null, sku: "SUG-014", unit: "bag", packSize: 1, cost: 120, price: 250, lowStockBuffer: 8, category: "Baking" },
    { id: "p15", supplierId: "s1", name: "Yeast", barcode: null, sku: "YEA-015", unit: "pack", packSize: 1, cost: 200, price: 400, lowStockBuffer: 5, category: "Baking" },
    { id: "p16", supplierId: "s1", name: "Vanilla Extract", barcode: null, sku: "VAN-016", unit: "bottle", packSize: 1, cost: 800, price: 1500, lowStockBuffer: 3, category: "Baking" },
  ];
}

function seedSuppliers(): Supplier[] {
  return [
    { id: "s1", name: "Flour & Co", contactMethod: "email", contact: "orders@flourco.example", deliveryDays: ["mon", "wed", "fri"], orderCutoff: "17:00", leadTimeDays: 2, minOrder: 5000 },
    { id: "s2", name: "Dairy Direct", contactMethod: "email", contact: "sales@dairydirect.example", deliveryDays: ["tue", "thu", "sat"], orderCutoff: "16:00", leadTimeDays: 1, minOrder: 3000 },
    { id: "s3", name: "Fresh Produce Co", contactMethod: "message", contact: "+1-555-0100", deliveryDays: ["mon", "tue", "wed", "thu", "fri"], orderCutoff: "18:00", leadTimeDays: 1, minOrder: 4000 },
  ];
}

function seedBatches(): Batch[] {
  const today = todayIso();
  return [
    // p1 Sourdough Loaf - expires in 2 days (urgent)
    { id: "b1", productId: "p1", quantity: 20, expiryDate: addDays(today, 2), receivedAt: Date.now() - 3 * 86400000, costPerUnit: 250, source: "delivery" },
    { id: "b2", productId: "p1", quantity: 15, expiryDate: addDays(today, 7), receivedAt: Date.now() - 3 * 86400000, costPerUnit: 250, source: "delivery" },
    // p2 Baguette - expires in 1 day (very urgent)
    { id: "b3", productId: "p2", quantity: 30, expiryDate: addDays(today, 1), receivedAt: Date.now() - 3 * 86400000, costPerUnit: 150, source: "delivery" },
    { id: "b4", productId: "p2", quantity: 25, expiryDate: addDays(today, 5), receivedAt: Date.now() - 3 * 86400000, costPerUnit: 150, source: "delivery" },
    // p3 Croissant - expires today (critical)
    { id: "b5", productId: "p3", quantity: 48, expiryDate: today, receivedAt: Date.now() - 3 * 86400000, costPerUnit: 80, source: "delivery" },
    { id: "b6", productId: "p3", quantity: 36, expiryDate: addDays(today, 3), receivedAt: Date.now() - 3 * 86400000, costPerUnit: 80, source: "delivery" },
    // p7 Butter - expires in 30 days
    { id: "b7", productId: "p7", quantity: 40, expiryDate: addDays(today, 30), receivedAt: Date.now() - 3 * 86400000, costPerUnit: 300, source: "delivery" },
    // p9 Apples - expires in 4 days
    { id: "b8", productId: "p9", quantity: 25, expiryDate: addDays(today, 4), receivedAt: Date.now() - 3 * 86400000, costPerUnit: 200, source: "delivery" },
    // p11 Strawberries - expires in 1 day
    { id: "b9", productId: "p11", quantity: 20, expiryDate: addDays(today, 1), receivedAt: Date.now() - 3 * 86400000, costPerUnit: 300, source: "delivery" },
    // p15 Yeast - expires in 90 days
    { id: "b10", productId: "p15", quantity: 30, expiryDate: addDays(today, 90), receivedAt: Date.now() - 3 * 86400000, costPerUnit: 200, source: "delivery" },
  ];
}

function seedSales(): Sale[] {
  const now = Date.now();
  const day = 86400000;
  return [
    { id: "sale1", productId: "p1", qty: 5, price: 500, soldAt: now - 3 * day, source: "manual", externalId: null },
    { id: "sale2", productId: "p1", qty: 3, price: 500, soldAt: now - 3 * day, source: "manual", externalId: null },
    { id: "sale3", productId: "p2", qty: 10, price: 350, soldAt: now - 3 * day, source: "manual", externalId: null },
    { id: "sale4", productId: "p3", qty: 20, price: 250, soldAt: now - 3 * day, source: "manual", externalId: null },
    { id: "sale5", productId: "p7", qty: 8, price: 550, soldAt: now - 3 * day, source: "manual", externalId: null },
    { id: "sale6", productId: "p9", qty: 12, price: 450, soldAt: now - 3 * day, source: "manual", externalId: null },
    { id: "sale7", productId: "p11", qty: 15, price: 600, soldAt: now - 3 * day, source: "manual", externalId: null },
  ];
}

function seedSettings(): Settings {
  return {
    id: "settings-1",
    storeId: "store-1",
    expiryWarningDays: 3,
    dateFormat: "DD/MM/YYYY",
    notifyLowStock: true,
    notifyExpiry: true,
    notifyWaste: true,
    weeklyBudget: 180000,
  };
}

function seedStocktake(): Stocktake {
  return {
    id: "stocktake-1",
    status: "confirmed",
    createdAt: Date.now() - 7 * 86400000,
    confirmedAt: Date.now() - 7 * 86400000,
  };
}

function seedOrders(): Order[] {
  const now = Date.now();
  const day = 86400000;
  return [
    {
      id: "order-1",
      number: "#4082",
      supplierId: "s1",
      status: "draft",
      expectedDate: null,
      total: 4420,
      createdAt: now,
    },
    {
      id: "order-2",
      number: "#4083",
      supplierId: "s2",
      status: "draft",
      expectedDate: null,
      total: 12720,
      createdAt: now - 60 * 60 * 1000,
    },
    {
      id: "order-3",
      number: "#4084",
      supplierId: "s2",
      status: "sent",
      expectedDate: addDays(todayIso(), 2),
      total: 8600,
      createdAt: now - day,
    },
    {
      id: "order-4",
      number: "#4081",
      supplierId: "s1",
      status: "received",
      expectedDate: addDays(todayIso(), -2),
      total: 44000,
      createdAt: now - 2 * day,
    },
    {
      id: "order-5",
      number: "#4080",
      supplierId: "s3",
      status: "received",
      expectedDate: addDays(todayIso(), -4),
      total: 34500,
      createdAt: now - 4 * day,
    },
    {
      id: "order-6",
      number: "#4079",
      supplierId: "s2",
      status: "received",
      expectedDate: addDays(todayIso(), -6),
      total: 45500,
      createdAt: now - 6 * day,
    },
  ];
}

function seedOrderLines(): OrderLine[] {
  const received = (orderId: string, lines: Array<[string, string, number, number]>): OrderLine[] =>
    lines.map(([id, productId, qty, unitCost]) => ({
      id,
      orderId,
      productId,
      qty,
      unitCost,
      receivedQty: qty,
    }));
  return [
    { id: "ol1", orderId: "order-1", productId: "p1", qty: 10, unitCost: 250, receivedQty: 0 },
    { id: "ol2", orderId: "order-1", productId: "p3", qty: 24, unitCost: 80, receivedQty: 0 },
    { id: "ol3", orderId: "order-2", productId: "p6", qty: 24, unitCost: 180, receivedQty: 0 },
    { id: "ol4", orderId: "order-2", productId: "p7", qty: 12, unitCost: 300, receivedQty: 0 },
    { id: "ol5", orderId: "order-2", productId: "p8", qty: 12, unitCost: 400, receivedQty: 0 },
    { id: "ol6", orderId: "order-3", productId: "p6", qty: 20, unitCost: 180, receivedQty: 0 },
    { id: "ol7", orderId: "order-3", productId: "p7", qty: 10, unitCost: 300, receivedQty: 0 },
    { id: "ol8", orderId: "order-3", productId: "p8", qty: 5, unitCost: 400, receivedQty: 0 },
    ...received("order-4", [
      ["ol9", "p1", 101, 250],
      ["ol10", "p2", 80, 150],
      ["ol11", "p13", 45, 150],
    ]),
    ...received("order-5", [
      ["ol12", "p9", 40, 200],
      ["ol13", "p10", 50, 150],
      ["ol14", "p11", 30, 300],
      ["ol15", "p12", 25, 400],
    ]),
    ...received("order-6", [
      ["ol16", "p6", 100, 180],
      ["ol17", "p7", 49, 300],
      ["ol18", "p8", 32, 400],
    ]),
  ];
}

function seedWasteLogs(): WasteLog[] {
  return [
    { id: "w1", productId: "p11", batchId: "b9", qty: 3, reason: "Spoilage", dollarValue: 900, createdAt: Date.now() - 2 * 86400000 },
  ];
}

// ---------- DemoStore ----------

export class DemoStore implements DataStore {
  private products: Product[] = [];
  private batches: Batch[] = [];
  private suppliers: Supplier[] = [];
  private orders: Order[] = [];
  private orderLines: OrderLine[] = [];
  private sales: Sale[] = [];
  private wasteLogs: WasteLog[] = [];
  private stocktakes: Stocktake[] = [];
  private stocktakeLines: { [stocktakeId: string]: { [productId: string]: any } } = {};
  private settings: Settings | null = null;
  private storeName = "Maria's Bakery";
  private subscribers: Array<(event: StoreEvent) => void> = [];

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        this.storeName = data.storeName ?? "Maria's Bakery";
        this.products = data.products ?? seedProducts();
        this.batches = data.batches ?? seedBatches();
        this.suppliers = data.suppliers ?? seedSuppliers();
        this.orders = data.orders ?? seedOrders();
        this.orderLines = data.orderLines ?? seedOrderLines();
        this.sales = data.sales ?? seedSales();
        this.wasteLogs = data.wasteLogs ?? seedWasteLogs();
        this.stocktakes = data.stocktakes ?? [seedStocktake()];
        this.settings = data.settings ?? seedSettings();
        return;
      }
    } catch {
      // localStorage blocked or corrupted — fall through to seed
    }
    this.seed();
  }

  private seed(): void {
    this.storeName = "Maria's Bakery";
    this.products = seedProducts();
    this.suppliers = seedSuppliers();
    this.batches = seedBatches();
    this.sales = seedSales();
    this.wasteLogs = seedWasteLogs();
    this.orders = seedOrders();
    this.orderLines = seedOrderLines();
    this.stocktakes = [seedStocktake()];
    this.settings = seedSettings();
    this.save();
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        storeName: this.storeName,
        products: this.products,
        batches: this.batches,
        suppliers: this.suppliers,
        orders: this.orders,
        orderLines: this.orderLines,
        sales: this.sales,
        wasteLogs: this.wasteLogs,
        stocktakes: this.stocktakes,
        settings: this.settings,
      }));
    } catch {
      // localStorage blocked — silently ignore
    }
  }

  private emit(event: StoreEvent): void {
    this.subscribers.forEach((cb) => cb(event));
    this.save();
  }

  // ---------- Store ----------
  async getStoreName(): Promise<string> {
    return this.storeName;
  }

  async updateStoreName(name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) throw new Error("Store name is required");
    this.storeName = trimmed;
    this.emit({ type: "store" });
  }

  // ---------- Products ----------
  async getProducts(): Promise<Product[]> {
    return [...this.products];
  }

  async getProduct(id: string): Promise<Product | null> {
    return this.products.find((p) => p.id === id) ?? null;
  }

  async createProduct(product: Omit<Product, "id">): Promise<string> {
    const id = uid("p");
    this.products.push({ ...product, id });
    this.emit({ type: "products" });
    return id;
  }

  async updateProduct(id: string, patch: Partial<Omit<Product, "id">>): Promise<void> {
    const idx = this.products.findIndex((p) => p.id === id);
    if (idx === -1) return;
    this.products[idx] = { ...this.products[idx], ...patch };
    this.emit({ type: "products" });
  }

  async deleteProduct(id: string): Promise<void> {
    this.products = this.products.filter((p) => p.id !== id);
    this.batches = this.batches.filter((b) => b.productId !== id);
    this.emit({ type: "products" });
  }

  // ---------- Batches ----------
  async getBatches(productId: string): Promise<Batch[]> {
    return this.batches
      .filter((b) => b.productId === productId)
      .sort((a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime());
  }

  async createBatch(batch: Omit<Batch, "id">): Promise<string> {
    const id = uid("b");
    this.batches.push({ ...batch, id });
    this.emit({ type: "batches", productId: batch.productId });
    return id;
  }

  async updateBatch(id: string, patch: Partial<Omit<Batch, "id">>): Promise<void> {
    const idx = this.batches.findIndex((b) => b.id === id);
    if (idx === -1) return;
    this.batches[idx] = { ...this.batches[idx], ...patch };
    this.emit({ type: "batches", productId: this.batches[idx].productId });
  }

  // ---------- Suppliers ----------
  async getSuppliers(): Promise<Supplier[]> {
    return [...this.suppliers];
  }

  async createSupplier(supplier: Omit<Supplier, "id">): Promise<string> {
    const id = uid("s");
    this.suppliers.push({ ...supplier, id });
    this.emit({ type: "suppliers" });
    return id;
  }

  async updateSupplier(id: string, patch: Partial<Omit<Supplier, "id">>): Promise<void> {
    const idx = this.suppliers.findIndex((s) => s.id === id);
    if (idx === -1) return;
    this.suppliers[idx] = { ...this.suppliers[idx], ...patch };
    this.emit({ type: "suppliers" });
  }

  // ---------- Orders ----------
  async getOrders(status?: Order["status"]): Promise<Order[]> {
    let result = [...this.orders];
    if (status) result = result.filter((o) => o.status === status);
    return result.sort((a, b) => b.createdAt - a.createdAt);
  }

  async getOrder(id: string): Promise<Order | null> {
    return this.orders.find((o) => o.id === id) ?? null;
  }

  async createDraftOrder(supplierId: string): Promise<string> {
    const supplier = this.suppliers.find((s) => s.id === supplierId);
    if (!supplier) throw new Error("Supplier not found");

    const number = nextOrderNumber(this.orders);
    const order: Order = {
      id: uid("order"),
      number,
      supplierId,
      status: "draft",
      expectedDate: null,
      total: 0,
      createdAt: Date.now(),
    };
    this.orders.push(order);
    this.emit({ type: "orders" });
    return order.id;
  }

  async addOrderLine(orderId: string, productId: string, qty: number, unitCost: number): Promise<string> {
    const order = this.orders.find((o) => o.id === orderId);
    if (!order) throw new Error("Order not found");
    if (order.status !== "draft") throw new Error("Order is not a draft");

    const line: OrderLine = {
      id: uid("ol"),
      orderId,
      productId,
      qty,
      unitCost,
      receivedQty: 0,
    };
    this.orderLines.push(line);

    order.total = order.total + qty * unitCost;
    this.emit({ type: "orderLines", orderId });
    return line.id;
  }

  async updateOrderLine(orderLineId: string, patch: Partial<OrderLine>): Promise<void> {
    const idx = this.orderLines.findIndex((l) => l.id === orderLineId);
    if (idx === -1) return;
    const line = this.orderLines[idx];
    const oldQty = line.qty;
    const oldCost = line.unitCost;
    this.orderLines[idx] = { ...line, ...patch };
    const updated = this.orderLines[idx];

    const delta = updated.qty * updated.unitCost - oldQty * oldCost;
    if (delta !== 0) {
      const order = this.orders.find((o) => o.id === updated.orderId);
      if (order) order.total += delta;
    }

    this.emit({ type: "orderLines", orderId: updated.orderId });
  }

  async removeOrderLine(orderLineId: string): Promise<void> {
    const idx = this.orderLines.findIndex((l) => l.id === orderLineId);
    if (idx === -1) throw new Error("Order line not found");
    const line = this.orderLines[idx];
    const order = this.orders.find((o) => o.id === line.orderId);
    if (!order) throw new Error("Order not found");
    if (order.status !== "draft") throw new Error("Order is not a draft");

    this.orderLines.splice(idx, 1);
    order.total = Math.max(0, order.total - line.qty * line.unitCost);
    this.emit({ type: "orderLines", orderId: order.id });
    this.emit({ type: "orders" });
  }

  async sendOrder(orderId: string): Promise<void> {
    const order = this.orders.find((o) => o.id === orderId);
    if (!order) throw new Error("Order not found");
    if (order.status !== "draft") throw new Error("Order is not a draft");

    const supplier = this.suppliers.find((s) => s.id === order.supplierId);
    const leadTimeDays = supplier?.leadTimeDays ?? 7;
    order.status = "sent";
    order.expectedDate = addDays(todayIso(), leadTimeDays);
    this.emit({ type: "orders" });
  }

  async receiveDelivery(
    orderId: string,
    lines: ReceiveDeliveryInputLine[]
  ): Promise<ReceiveResult> {
    const order = this.orders.find((o) => o.id === orderId);
    if (!order) throw new Error("Order not found");
    if (order.status !== "sent") throw new Error("Order is not sent");
    if (lines.length === 0) throw new Error("No delivery lines provided");

    const orderLines = this.orderLines.filter((l) => l.orderId === orderId);
    const providedLineIds = new Set(lines.map((l) => l.orderLineId));
    for (const line of orderLines) {
      if (!providedLineIds.has(line.id)) {
        throw new Error("All order lines must be included when receiving a delivery");
      }
    }

    const products = new Map(this.products.map((p) => [p.id, p]));
    const { updatedOrderLines, newBatches, shortages } = coreReceiveDelivery(
      orderLines,
      products,
      lines
    );

    for (const batch of newBatches) {
      this.batches.push({ ...batch, id: uid("b") });
    }
    for (const updated of updatedOrderLines) {
      const idx = this.orderLines.findIndex((l) => l.id === updated.id);
      if (idx !== -1) this.orderLines[idx] = updated;
    }
    order.status = "received";
    this.emit({ type: "orders" });
    this.emit({ type: "orderLines", orderId });
    this.emit({ type: "batches", productId: "" });
    return { orderId, shortages };
  }

  // ---------- Order lines ----------
  async getOrderLines(orderId: string): Promise<OrderLine[]> {
    return this.orderLines.filter((l) => l.orderId === orderId);
  }

  // ---------- Sales ----------
  async getSales(productId?: string): Promise<Sale[]> {
    if (productId) return this.sales.filter((s) => s.productId === productId);
    return [...this.sales].sort((a, b) => b.soldAt - a.soldAt);
  }

  async recordSale(productId: string, qty: number, price: number, source: "manual" | "square" = "manual", externalId: string | null = null): Promise<string> {
    // Idempotency: reject duplicate externalId
    if (externalId) {
      const existing = this.sales.find((s) => s.externalId === externalId);
      if (existing) throw new Error("Duplicate externalId: sale already recorded");
    }

    if (qty <= 0) throw new Error("Quantity must be positive");

    // FEFO deduction using core
    const productBatches = this.batches.filter((b) => b.productId === productId && b.quantity > 0);
    const { batches: newBatches, result } = deductStockFefo(
      productBatches,
      qty
    );

    // Apply batch quantity updates
    const batchMap = new Map(newBatches.map((b) => [b.id, b.quantity]));
    for (const batch of this.batches) {
      if (batchMap.has(batch.id)) {
        batch.quantity = batchMap.get(batch.id)!;
      }
    }

    const sale: Sale = {
      id: uid("sale"),
      productId,
      qty: result.totalDeducted,
      price,
      soldAt: Date.now(),
      source,
      externalId,
    };
    this.sales.push(sale);
    this.emit({ type: "sales" });
    this.emit({ type: "batches", productId });
    return sale.id;
  }

  // ---------- Waste ----------
  async getWasteLogs(): Promise<WasteLog[]> {
    return [...this.wasteLogs].sort((a, b) => b.createdAt - a.createdAt);
  }

  async logWaste(productId: string, batchId: string | null, qty: number, reason: string, dollarValue: number): Promise<string> {
    if (qty <= 0) throw new Error("Quantity must be positive");

    let targetBatch: Batch | null = null;
    if (batchId) {
      targetBatch = this.batches.find((b) => b.id === batchId) ?? null;
      if (!targetBatch) throw new Error("Batch not found");
      if (targetBatch.quantity < qty) throw new Error("Insufficient batch quantity for waste");
      targetBatch.quantity -= qty;
    }

    const waste: WasteLog = {
      id: uid("w"),
      productId,
      batchId,
      qty,
      reason,
      dollarValue,
      createdAt: Date.now(),
    };
    this.wasteLogs.push(waste);
    this.emit({ type: "waste" });
    if (targetBatch) this.emit({ type: "batches", productId: targetBatch.productId });
    return waste.id;
  }

  // ---------- Stocktakes ----------
  async getStocktakes(): Promise<Stocktake[]> {
    return [...this.stocktakes].sort((a, b) => b.createdAt - a.createdAt);
  }

  async openStocktake(): Promise<string> {
    const stocktake = createStocktake();
    const id = uid("stocktake");
    this.stocktakes.push({ ...stocktake, id });
    this.emit({ type: "stocktakes" });
    return id;
  }

  async getStocktakeLines(stocktakeId: string): Promise<StocktakeLine[]> {
    const stocktake = this.stocktakes.find((s) => s.id === stocktakeId);
    if (!stocktake) throw new Error("Stocktake not found");
    return Object.values(this.stocktakeLines[stocktakeId] ?? {});
  }

  async setStocktakeLine(stocktakeId: string, productId: string, countedQty: number): Promise<void> {
    const stocktake = this.stocktakes.find((s) => s.id === stocktakeId);
    if (!stocktake) throw new Error("Stocktake not found");
    if (stocktake.status !== "open") throw new Error("Stocktake already confirmed");

    const batches = this.batches.filter((b) => b.productId === productId);
    const systemQty = batches.reduce((sum, b) => sum + b.quantity, 0);

    const line = coreSetStocktakeLine(stocktakeId, productId, countedQty, systemQty);
    if (!this.stocktakeLines[stocktakeId]) this.stocktakeLines[stocktakeId] = {};
    this.stocktakeLines[stocktakeId][productId] = {
      ...line,
      id: `stl-${stocktakeId}-${productId}`,
    };
    this.emit({ type: "stocktakes" });
  }

  async confirmStocktake(stocktakeId: string): Promise<void> {
    const stocktake = this.stocktakes.find((s) => s.id === stocktakeId);
    if (!stocktake) throw new Error("Stocktake not found");
    if (stocktake.status !== "open") throw new Error("Stocktake already confirmed");

    const lines = Object.values(this.stocktakeLines[stocktakeId] ?? {});
    const batchesByProduct = new Map<string, Batch[]>();
    for (const line of lines) {
      const productId = line.productId;
      if (!batchesByProduct.has(productId)) {
        batchesByProduct.set(productId, this.batches.filter((b) => b.productId === productId));
      }
    }

    const { batchesToInsert, batchDeductions } = applyStocktake(
      lines.map((l) => ({ productId: l.productId, difference: l.difference })),
      batchesByProduct
    );

    // Insert new batches for positive diffs
    for (const b of batchesToInsert) {
      await this.createBatch({ ...b, productId: b.productId });
    }

    // Apply deductions for negative diffs
    for (const d of batchDeductions) {
      const batch = this.batches.find((b) => b.id === d.batchId);
      if (batch) {
        batch.quantity -= d.qty;
      }
    }

    stocktake.status = "confirmed";
    stocktake.confirmedAt = Date.now();
    this.emit({ type: "stocktakes" });
  }

  // ---------- Settings ----------
  async getSettings(): Promise<Settings | null> {
    return this.settings;
  }

  async updateSettings(patch: Partial<Omit<Settings, "id" | "storeId">>): Promise<void> {
    if (!this.settings) {
      this.settings = {
        id: "settings-1",
        storeId: "store-1",
        expiryWarningDays: patch.expiryWarningDays ?? 3,
        dateFormat: patch.dateFormat ?? "DD/MM/YYYY",
        notifyLowStock: patch.notifyLowStock ?? true,
        notifyExpiry: patch.notifyExpiry ?? true,
        notifyWaste: patch.notifyWaste ?? true,
      };
    } else {
      this.settings = { ...this.settings, ...patch };
    }
    this.emit({ type: "settings" });
  }

  // ---------- Forecasting ----------
  async suggestOrders(): Promise<ReorderSuggestion[]> {
    const today = todayIso();
    const day = 86400000;
    const sevenDaysAgo = new Date(Date.now() - 7 * day).getTime();
    const thirtyDaysAgo = new Date(Date.now() - 30 * day).getTime();

    const salesByProduct = new Map<string, { sales7d: number; sales30d: number }>();
    for (const product of this.products) {
      const sales7d = this.sales
        .filter((s) => s.productId === product.id && s.soldAt >= sevenDaysAgo)
        .reduce((sum, s) => sum + s.qty, 0);
      const sales30d = this.sales
        .filter((s) => s.productId === product.id && s.soldAt >= thirtyDaysAgo)
        .reduce((sum, s) => sum + s.qty, 0);
      salesByProduct.set(product.id, { sales7d, sales30d });
    }

    const batchesByProduct = new Map<string, Batch[]>();
    for (const product of this.products) {
      batchesByProduct.set(product.id, this.batches.filter((b) => b.productId === product.id));
    }

    const suppliers = new Map(this.suppliers.map((s) => [s.id, s]));

    return getReorderSuggestionsPure({
      products: this.products,
      batchesByProduct,
      salesByProduct,
      suppliers,
      today,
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

  async reset(): Promise<void> {
    this.seed();
  }

  isSeeded(): boolean {
    return this.products.length > 0;
  }
}

export const demoStore = new DemoStore();
