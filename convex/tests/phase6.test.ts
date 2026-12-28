import { describe, expect, test } from "vitest";
import { defineTestApp } from "convex-test";
import schema from "../schema";
import * as storesModule from "../stores";
import * as settingsModule from "../settings";
import * as productsModule from "../products";
import * as suppliersModule from "../suppliers";
import * as batchesModule from "../batches";
import * as ordersModule from "../orders";
import * as stockModule from "../stock";
import * as forecastModule from "../forecast";
import { ConvexStore } from "../../src/data/convex-store";
import type { StoreEvent } from "../../src/data/types";

const DAY = 24 * 60 * 60 * 1000;

function isoDate(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * DAY).toISOString().split("T")[0];
}

const app = defineTestApp({ schema });
const { api, createTest } = app.defineModules({
  stores: storesModule as any,
  settings: settingsModule as any,
  products: productsModule as any,
  suppliers: suppliersModule as any,
  batches: batchesModule as any,
  orders: ordersModule as any,
  stock: stockModule as any,
  forecast: forecastModule as any,
});

const ownerIdentity = { subject: "owner-1", tokenIdentifier: "owner-1" };
const strangerIdentity = { subject: "stranger-1", tokenIdentifier: "stranger-1" };

async function setup(t: any) {
  const { storeId } = await t.run(async (ctx: any) => {
    const ownerId = await ctx.db.insert("users", {
      tokenIdentifier: "owner-1",
      name: "Owner",
      email: "owner@test.example",
    });
    await ctx.db.insert("users", {
      tokenIdentifier: "stranger-1",
      name: "Stranger",
      email: "stranger@test.example",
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

async function seedOrderDraft(store: ConvexStore) {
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
  const lineId = await store.addOrderLine(orderId, productId, 10, 200);
  return { supplierId, productId, orderId, lineId };
}

describe("Step 6A: live data layer parity", () => {
  test("store name round-trip and validation", async () => {
    const t = createTest();
    const { storeId, store } = await setup(t);

    expect(await store.getStoreName()).toBe("Test Store");
    await store.updateStoreName("  New Name  ");
    expect(await store.getStoreName()).toBe("New Name");

    await expect(store.updateStoreName("   ")).rejects.toThrow(/required/i);

    await expect(
      t.withIdentity(strangerIdentity).query(api.stores.getStore, { storeId })
    ).rejects.toThrow(/not a member/i);
    await expect(
      t.withIdentity(strangerIdentity).mutation(api.stores.update, {
        storeId,
        name: "Hacked",
      })
    ).rejects.toThrow(/not a member/i);
  });

  test("removeOrderLine deletes a draft line and updates the total", async () => {
    const t = createTest();
    const { store } = await setup(t);
    const { orderId, lineId, productId } = await seedOrderDraft(store);
    const secondLine = await store.addOrderLine(orderId, productId, 2, 300);
    expect((await store.getOrder(orderId))?.total).toBe(2600);

    await store.removeOrderLine(lineId);
    const lines = await store.getOrderLines(orderId);
    expect(lines.map((l) => l.id)).toEqual([secondLine]);
    expect((await store.getOrder(orderId))?.total).toBe(600);

    await store.sendOrder(orderId);
    await expect(store.removeOrderLine(secondLine)).rejects.toThrow(/draft/i);
  });

  test("receiveDelivery records full delivery, creates batches and marks order received", async () => {
    const t = createTest();
    const { store } = await setup(t);
    const { orderId, lineId, productId } = await seedOrderDraft(store);
    await store.sendOrder(orderId);

    const expiry = isoDate(30);
    const result = await store.receiveDelivery(orderId, [
      {
        orderLineId: lineId,
        productId,
        receivedQty: 10,
        expiryDate: expiry,
        costPerUnit: 200,
      },
    ]);
    expect(result.shortages).toEqual([]);

    const batches = await store.getBatches(productId);
    expect(batches).toHaveLength(1);
    expect(batches[0]).toMatchObject({
      quantity: 10,
      expiryDate: expiry,
      costPerUnit: 200,
      source: "delivery",
    });

    const lines = await store.getOrderLines(orderId);
    expect(lines[0].receivedQty).toBe(10);
    expect((await store.getOrder(orderId))?.status).toBe("received");

    // Cannot receive again after it is received
    await expect(
      store.receiveDelivery(orderId, [
        {
          orderLineId: lineId,
          productId,
          receivedQty: 10,
          expiryDate: expiry,
          costPerUnit: 200,
        },
      ])
    ).rejects.toThrow(/not sent/i);
  });

  test("receiveDelivery reports shortages and only stocks received units", async () => {
    const t = createTest();
    const { store } = await setup(t);
    const { orderId, lineId, productId } = await seedOrderDraft(store);
    await store.sendOrder(orderId);

    const result = await store.receiveDelivery(orderId, [
      {
        orderLineId: lineId,
        productId,
        receivedQty: 6,
        expiryDate: isoDate(10),
        costPerUnit: 200,
      },
    ]);
    expect(result.shortages).toEqual([{ productId, shortBy: 4 }]);
    const batches = await store.getBatches(productId);
    expect(batches[0].quantity).toBe(6);
    expect((await store.getOrderLines(orderId))[0].receivedQty).toBe(6);
  });

  test("receiveDelivery rejects drafts, partial line lists and product mismatches", async () => {
    const t = createTest();
    const { store } = await setup(t);
    const { orderId, lineId, productId, supplierId } = await seedOrderDraft(store);
    const otherProductId = await store.createProduct({
      supplierId,
      name: "Other",
      barcode: null,
      sku: null,
      unit: "each",
      packSize: 1,
      cost: 100,
      price: 200,
      lowStockBuffer: 1,
      category: null,
    });

    const validLine = {
      orderLineId: lineId,
      productId,
      receivedQty: 10,
      expiryDate: isoDate(10),
      costPerUnit: 200,
    };

    await expect(store.receiveDelivery(orderId, [validLine])).rejects.toThrow(/not sent/i);

    const secondLineId = await store.addOrderLine(orderId, otherProductId, 1, 100);
    await store.sendOrder(orderId);
    await expect(
      store.receiveDelivery(orderId, [
        { ...validLine, productId: otherProductId },
        {
          orderLineId: secondLineId,
          productId: otherProductId,
          receivedQty: 1,
          expiryDate: isoDate(10),
          costPerUnit: 100,
        },
      ])
    ).rejects.toThrow(/does not match/i);

    await expect(store.receiveDelivery(orderId, [validLine])).rejects.toThrow(/all order lines/i);
  });

  test("stocktake lines can be read back and locked after confirmation", async () => {
    const t = createTest();
    const { store } = await setup(t);
    const { productId } = await seedOrderDraft(store);
    await store.createBatch({
      productId,
      quantity: 10,
      expiryDate: isoDate(20),
      receivedAt: Date.now(),
      costPerUnit: 200,
      source: "adjustment",
    });

    const stocktakeId = await store.openStocktake();
    await expect(store.setStocktakeLine(stocktakeId, productId, -1)).rejects.toThrow(/negative/i);
    await store.setStocktakeLine(stocktakeId, productId, 7);
    const lines = await store.getStocktakeLines(stocktakeId);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      stocktakeId,
      productId,
      countedQty: 7,
      systemQty: 10,
      difference: -3,
    });

    await store.confirmStocktake(stocktakeId);
    await expect(store.setStocktakeLine(stocktakeId, productId, 5)).rejects.toThrow(/confirmed/i);
  });

  test("ConvexStore emits change events after mutations", async () => {
    const t = createTest();
    const { store } = await setup(t);
    const events: StoreEvent[] = [];
    const unsubscribe = store.subscribe((event) => events.push(event));

    await store.updateStoreName("Renamed");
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
      name: "Bun",
      barcode: null,
      sku: null,
      unit: "each",
      packSize: 1,
      cost: 100,
      price: 250,
      lowStockBuffer: 2,
      category: null,
    });
    await store.updateProduct(productId, { price: 300 });
    const orderId = await store.createDraftOrder(supplierId);
    await store.addOrderLine(orderId, productId, 1, 100);
    unsubscribe();

    const types = events.map((e) => e.type);
    expect(types).toContain("store");
    expect(types).toContain("suppliers");
    expect(types.filter((type) => type === "products")).toHaveLength(2);
    expect(types).toContain("orders");
    expect(types).toContain("orderLines");

    // After unsubscribe no further events are delivered
    const count = events.length;
    await store.updateStoreName("Renamed Again");
    expect(events).toHaveLength(count);
  });
});
