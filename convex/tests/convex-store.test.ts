import { describe, expect, test } from "vitest";
import { defineTestApp } from "convex-test";
import schema from "../schema";
import * as productsModule from "../products";
import * as batchesModule from "../batches";
import * as suppliersModule from "../suppliers";
import * as salesModule from "../sales";
import * as ordersModule from "../orders";
import * as settingsModule from "../settings";
import * as stockModule from "../stock";
import * as forecastModule from "../forecast";
import { ConvexStore } from "../../src/data/convex-store";

const DAY = 24 * 60 * 60 * 1000;

function isoDate(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * DAY).toISOString().split("T")[0];
}

const app = defineTestApp({ schema });
const { createTest } = app.defineModules({
  products: productsModule as any,
  batches: batchesModule as any,
  suppliers: suppliersModule as any,
  sales: salesModule as any,
  orders: ordersModule as any,
  settings: settingsModule as any,
  stock: stockModule as any,
  forecast: forecastModule as any,
});

const ownerIdentity = { subject: "owner-1", tokenIdentifier: "owner-1" };

async function setup(t: any) {
  const { storeId } = await t.run(async (ctx: any) => {
    const ownerId = await ctx.db.insert("users", {
      tokenIdentifier: "owner-1",
      name: "Owner",
      email: "owner@test.example",
    });
    const storeId = await ctx.db.insert("stores", {
      name: "Test Store",
      ownerId,
      dateFormat: "DD/MM/YYYY",
      expiryWarningDays: 3,
      createdAt: Date.now(),
    });
    await ctx.db.insert("storeMembers", {
      storeId,
      userId: ownerId,
      role: "owner",
    });
    return { storeId };
  });

  const client = t.withIdentity(ownerIdentity);
  const store = new ConvexStore(
    {
      query: (func: any, args?: any) => client.query(func, args),
      mutation: (func: any, args?: any) => client.mutation(func, args),
    },
    storeId
  );
  return { storeId, store };
}

describe("ConvexStore: DataStore wrapper over live backend", () => {
  test("products, suppliers and batches round-trip", async () => {
    const t = createTest();
    const { store } = await setup(t);

    const supplierId = await store.createSupplier({
      name: "Local Bakery",
      contactMethod: "email",
      contact: "hi@bakery.example",
      deliveryDays: ["mon", "fri"],
      orderCutoff: "17:00",
      leadTimeDays: 2,
      minOrder: 1500,
    });
    expect(supplierId).toBeTruthy();
    const suppliers = await store.getSuppliers();
    expect(suppliers).toHaveLength(1);
    expect(suppliers[0].name).toBe("Local Bakery");
    await store.updateSupplier(supplierId, { leadTimeDays: 4 });
    expect((await store.getSuppliers())[0].leadTimeDays).toBe(4);

    const productId = await store.createProduct({
      supplierId,
      name: "Bun",
      barcode: null,
      sku: null,
      unit: "each",
      packSize: 1,
      cost: 100,
      price: 250,
      lowStockBuffer: 5,
      category: "Bread",
    });
    let products = await store.getProducts();
    expect(products).toHaveLength(1);
    expect(products[0].supplierId).toBe(supplierId);
    expect(products[0].category).toBe("Bread");
    expect(await store.getProduct(productId)).toMatchObject({ name: "Bun" });

    await store.updateProduct(productId, { price: 300, supplierId: null });
    products = await store.getProducts();
    expect(products[0].price).toBe(300);
    expect(products[0].supplierId).toBeNull();

    const b1 = await store.createBatch({
      productId,
      quantity: 10,
      expiryDate: isoDate(10),
      receivedAt: Date.now(),
      costPerUnit: 100,
      source: "delivery",
    });
    const b2 = await store.createBatch({
      productId,
      quantity: 5,
      expiryDate: isoDate(2),
      receivedAt: Date.now(),
      costPerUnit: 100,
      source: "adjustment",
    });
    let batches = await store.getBatches(productId);
    expect(batches.map((b) => b.id)).toEqual([b2, b1]);
    await store.updateBatch(b1, { quantity: 12 });
    batches = await store.getBatches(productId);
    expect(batches.find((b) => b.id === b1)?.quantity).toBe(12);

    await store.deleteProduct(productId);
    expect(await store.getProducts()).toHaveLength(0);
  });

  test("order lifecycle and totals", async () => {
    const t = createTest();
    const { store } = await setup(t);

    const supplierId = await store.createSupplier({
      name: "Supplier",
      contactMethod: "email",
      contact: "s@example.com",
      deliveryDays: ["mon"],
      orderCutoff: "17:00",
      leadTimeDays: 2,
      minOrder: 0,
    });
    const productId = await store.createProduct({
      supplierId,
      name: "Loaf",
      barcode: null,
      sku: null,
      unit: "each",
      packSize: 1,
      cost: 200,
      price: 500,
      lowStockBuffer: 2,
      category: null,
    });

    const orderId = await store.createDraftOrder(supplierId);
    const drafts = await store.getOrders("draft");
    expect(drafts).toHaveLength(1);
    expect(drafts[0].id).toBe(orderId);
    expect(drafts[0].expectedDate).toBeNull();
    expect((await store.getOrder(orderId))?.number).toMatch(/^#\d+$/);

    const lineId = await store.addOrderLine(orderId, productId, 10, 200);
    let lines = await store.getOrderLines(orderId);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      id: lineId,
      orderId,
      productId,
      qty: 10,
      unitCost: 200,
      receivedQty: 0,
    });
    expect((await store.getOrder(orderId))?.total).toBe(2000);

    await store.updateOrderLine(lineId, { qty: 4, unitCost: 250 });
    lines = await store.getOrderLines(orderId);
    expect(lines[0].qty).toBe(4);
    expect((await store.getOrder(orderId))?.total).toBe(1000);

    await store.sendOrder(orderId);
    expect(await store.getOrders("draft")).toHaveLength(0);
    const sent = await store.getOrders("sent");
    expect(sent).toHaveLength(1);
    expect(sent[0].expectedDate).toBeTruthy();
  });

  test("sales, waste, stocktakes, settings and forecast", async () => {
    const t = createTest();
    const { store } = await setup(t);

    const supplierId = await store.createSupplier({
      name: "Supplier",
      contactMethod: "email",
      contact: "s@example.com",
      deliveryDays: ["mon"],
      orderCutoff: "17:00",
      leadTimeDays: 2,
      minOrder: 0,
    });
    const productId = await store.createProduct({
      supplierId,
      name: "Yeast",
      barcode: null,
      sku: null,
      unit: "pack",
      packSize: 1,
      cost: 200,
      price: 400,
      lowStockBuffer: 20,
      category: null,
    });
    const batchId = await store.createBatch({
      productId,
      quantity: 10,
      expiryDate: isoDate(30),
      receivedAt: Date.now(),
      costPerUnit: 200,
      source: "delivery",
    });

    const saleId = await store.recordSale(productId, 3, 400, "square", "ext-1");
    expect(typeof saleId).toBe("string");
    const sales = await store.getSales(productId);
    expect(sales).toHaveLength(1);
    expect(sales[0]).toMatchObject({
      id: saleId,
      qty: 3,
      source: "square",
      externalId: "ext-1",
    });
    expect((await store.getSales())[0].externalId).toBe("ext-1");

    await store.logWaste(productId, batchId, 2, "Spoilage", 400);
    await store.logWaste(productId, null, 1, "Damaged", 200);
    const wasteLogs = await store.getWasteLogs();
    expect(wasteLogs).toHaveLength(2);
    expect(wasteLogs.map((w) => w.batchId)).toContain(batchId);
    expect(wasteLogs.map((w) => w.batchId)).toContain(null);

    const stocktakeId = await store.openStocktake();
    await store.setStocktakeLine(stocktakeId, productId, 5);
    await store.confirmStocktake(stocktakeId);
    const stocktakes = await store.getStocktakes();
    expect(stocktakes[0]).toMatchObject({ id: stocktakeId, status: "confirmed" });
    expect(typeof stocktakes[0].confirmedAt).toBe("number");

    expect(await store.getSettings()).toBeNull();
    await store.updateSettings({ expiryWarningDays: 7, dateFormat: "MM/DD/YYYY" });
    expect(await store.getSettings()).toMatchObject({
      expiryWarningDays: 7,
      dateFormat: "MM/DD/YYYY",
    });

    // Low stock + no sales → reorder suggestion includes supplierId
    const suggestions = await store.suggestOrders();
    const suggestion = suggestions.find((s) => s.productId === productId);
    expect(suggestion).toBeDefined();
    expect(suggestion?.supplierId).toBe(supplierId);
  });

  test("reset is demo-only", async () => {
    const t = createTest();
    const { store } = await setup(t);
    await expect(store.reset()).rejects.toThrow(/demo mode only/i);
  });
});
