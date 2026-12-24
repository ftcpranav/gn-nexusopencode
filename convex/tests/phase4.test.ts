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

const DAY = 24 * 60 * 60 * 1000;

function isoDate(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * DAY).toISOString().split("T")[0];
}

const app = defineTestApp({ schema });
const { api, createTest } = app.defineModules({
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
const outsiderIdentity = { subject: "outsider-1", tokenIdentifier: "outsider-1" };

async function setupStore(t: any) {
  return await t.run(async (ctx: any) => {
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
    const supplierId = await ctx.db.insert("suppliers", {
      storeId,
      name: "Seed Supplier",
      contactMethod: "email",
      contact: "s@test.example",
      deliveryDays: ["mon"],
      orderCutoff: "17:00",
      leadTimeDays: 2,
      minOrder: 1000,
    });
    return { storeId, supplierId };
  });
}

describe("Phase 4: live-mode backend functions", () => {
  test("products create/update/remove with batch cascade", async () => {
    const t = createTest();
    const { storeId, supplierId } = await setupStore(t);
    const asOwner = t.withIdentity(ownerIdentity);

    const productId = await asOwner.mutation(api.products.create, {
      storeId,
      supplierId,
      name: "Sourdough",
      unit: "each",
      packSize: 1,
      cost: 250,
      price: 500,
      lowStockBuffer: 10,
    });

    const listed = await asOwner.query(api.products.listByStore, { storeId });
    expect(listed.some((p: any) => p.id === productId)).toBe(true);

    await asOwner.mutation(api.products.update, {
      storeId,
      productId,
      patch: { name: "Sourdough Loaf", price: 600, supplierId: null },
    });
    const updated = (await asOwner.query(api.products.listByStore, { storeId })).find(
      (p: any) => p.id === productId
    );
    expect(updated?.name).toBe("Sourdough Loaf");
    expect(updated?.price).toBe(600);
    expect(updated?.supplierId).toBeUndefined();

    const batchId = await asOwner.mutation(api.batches.create, {
      storeId,
      productId,
      quantity: 5,
      expiryDate: isoDate(10),
      receivedAt: Date.now(),
      costPerUnit: 250,
      source: "adjustment",
    });
    expect(typeof batchId).toBe("string");

    await asOwner.mutation(api.products.remove, { storeId, productId });
    const remainingBatches = await t.run(async (ctx: any) =>
      ctx.db
        .query("batches")
        .withIndex("by_product", (q: any) => q.eq("productId", productId))
        .collect()
    );
    expect(remainingBatches).toEqual([]);

    await expect(
      t.withIdentity(outsiderIdentity).mutation(api.products.create, {
        storeId,
        supplierId,
        name: "Nope",
        unit: "each",
        packSize: 1,
        cost: 1,
        price: 2,
        lowStockBuffer: 1,
      })
    ).rejects.toThrow();
  });

  test("batches listByProduct sorts by expiry and update patches", async () => {
    const t = createTest();
    const { storeId, supplierId } = await setupStore(t);
    const asOwner = t.withIdentity(ownerIdentity);

    const productId = await asOwner.mutation(api.products.create, {
      storeId,
      supplierId,
      name: "Baguette",
      unit: "each",
      packSize: 1,
      cost: 150,
      price: 350,
      lowStockBuffer: 5,
    });

    const laterId = await asOwner.mutation(api.batches.create, {
      storeId,
      productId,
      quantity: 10,
      expiryDate: isoDate(20),
      receivedAt: Date.now(),
      costPerUnit: 150,
      source: "delivery",
    });
    const soonerId = await asOwner.mutation(api.batches.create, {
      storeId,
      productId,
      quantity: 4,
      expiryDate: isoDate(2),
      receivedAt: Date.now(),
      costPerUnit: 150,
      source: "delivery",
    });

    let batches = await asOwner.query(api.batches.listByProduct, {
      storeId,
      productId,
    });
    expect(batches.map((b: any) => b.id)).toEqual([soonerId, laterId]);

    await asOwner.mutation(api.batches.update, {
      storeId,
      batchId: soonerId,
      patch: { quantity: 9 },
    });
    batches = await asOwner.query(api.batches.listByProduct, {
      storeId,
      productId,
    });
    expect(batches.find((b: any) => b.id === soonerId)?.quantity).toBe(9);
  });

  test("suppliers create/update/listByStore", async () => {
    const t = createTest();
    const { storeId } = await setupStore(t);
    const asOwner = t.withIdentity(ownerIdentity);

    const supplierId = await asOwner.mutation(api.suppliers.create, {
      storeId,
      name: "New Supplier",
      contactMethod: "email",
      contact: "new@test.example",
      deliveryDays: ["tue", "thu"],
      orderCutoff: "16:00",
      leadTimeDays: 1,
      minOrder: 2000,
    });

    await asOwner.mutation(api.suppliers.update, {
      storeId,
      supplierId,
      patch: { leadTimeDays: 3, contactMethod: "message" },
    });

    const suppliers = await asOwner.query(api.suppliers.listByStore, { storeId });
    const found = suppliers.find((s: any) => s.id === supplierId);
    expect(found?.leadTimeDays).toBe(3);
    expect(found?.contactMethod).toBe("message");
  });

  test("recordSale stores source/externalId, rejects duplicates, listSales filters", async () => {
    const t = createTest();
    const { storeId, supplierId } = await setupStore(t);
    const asOwner = t.withIdentity(ownerIdentity);

    const productId = await asOwner.mutation(api.products.create, {
      storeId,
      supplierId,
      name: "Croissant",
      unit: "each",
      packSize: 1,
      cost: 80,
      price: 250,
      lowStockBuffer: 5,
    });
    await asOwner.mutation(api.batches.create, {
      storeId,
      productId,
      quantity: 20,
      expiryDate: isoDate(3),
      receivedAt: Date.now(),
      costPerUnit: 80,
      source: "delivery",
    });

    const saleId = await asOwner.mutation(api.stock.recordSale, {
      storeId,
      productId,
      qty: 4,
      price: 250,
      source: "square",
      externalId: "sq-1",
    });

    await expect(
      asOwner.mutation(api.stock.recordSale, {
        storeId,
        productId,
        qty: 1,
        price: 250,
        source: "square",
        externalId: "sq-1",
      })
    ).rejects.toThrow(/duplicate/i);

    const sales = await asOwner.query(api.sales.listSales, { storeId });
    const sale = sales.find((s: any) => s.id === saleId);
    expect(sale?.source).toBe("square");
    expect(sale?.externalId).toBe("sq-1");
    expect(sale?.qty).toBe(4);
    expect(sales.length).toBe(1);
  });

  test("updateOrderLine recalculates order total", async () => {
    const t = createTest();
    const { storeId, supplierId } = await setupStore(t);
    const asOwner = t.withIdentity(ownerIdentity);

    const productId = await asOwner.mutation(api.products.create, {
      storeId,
      supplierId,
      name: "Milk",
      unit: "bottle",
      packSize: 1,
      cost: 180,
      price: 320,
      lowStockBuffer: 5,
    });
    const orderId = await asOwner.mutation(api.orders.createDraftOrder, {
      storeId,
      supplierId,
    });
    const lineId = await asOwner.mutation(api.orders.addOrderLine, {
      storeId,
      orderId,
      productId,
      qty: 10,
      unitCost: 180,
    });

    await asOwner.mutation(api.orders.updateOrderLine, {
      storeId,
      orderLineId: lineId,
      patch: { qty: 5, unitCost: 200 },
    });

    const orders = await asOwner.query(api.orders.listOrders, { storeId });
    const order = orders.find((o: any) => o.id === orderId);
    expect(order?.total).toBe(1000);
  });

  test("updateSettings upserts defaults then patches", async () => {
    const t = createTest();
    const { storeId } = await setupStore(t);
    const asOwner = t.withIdentity(ownerIdentity);

    expect(
      await asOwner.query(api.settings.getByStore, { storeId })
    ).toBeNull();

    await asOwner.mutation(api.settings.updateSettings, {
      storeId,
      patch: { expiryWarningDays: 5 },
    });
    let settings = await asOwner.query(api.settings.getByStore, { storeId });
    expect(settings?.expiryWarningDays).toBe(5);
    expect(settings?.dateFormat).toBe("DD/MM/YYYY");

    await asOwner.mutation(api.settings.updateSettings, {
      storeId,
      patch: { notifyWaste: false, dateFormat: "MM/DD/YYYY" },
    });
    settings = await asOwner.query(api.settings.getByStore, { storeId });
    expect(settings?.expiryWarningDays).toBe(5);
    expect(settings?.notifyWaste).toBe(false);
    expect(settings?.dateFormat).toBe("MM/DD/YYYY");
  });

  test("listStocktakes and logWaste without a batch", async () => {
    const t = createTest();
    const { storeId, supplierId } = await setupStore(t);
    const asOwner = t.withIdentity(ownerIdentity);

    const stocktakeId = await asOwner.mutation(api.stock.openStocktake, { storeId });
    let stocktakes = await asOwner.query(api.stock.listStocktakes, { storeId });
    const open = stocktakes.find((s: any) => s.id === stocktakeId);
    expect(open?.status).toBe("open");
    expect(open?.confirmedAt).toBeNull();

    await asOwner.mutation(api.stock.confirmStocktake, { storeId, stocktakeId });
    stocktakes = await asOwner.query(api.stock.listStocktakes, { storeId });
    const confirmed = stocktakes.find((s: any) => s.id === stocktakeId);
    expect(confirmed?.status).toBe("confirmed");
    expect(typeof confirmed?.confirmedAt).toBe("number");

    const productId = await asOwner.mutation(api.products.create, {
      storeId,
      supplierId,
      name: "Butter",
      unit: "pack",
      packSize: 1,
      cost: 300,
      price: 550,
      lowStockBuffer: 5,
    });
    const wasteId = await asOwner.mutation(api.stock.logWaste, {
      storeId,
      productId,
      qty: 2,
      reason: "Spoilage",
      dollarValue: 600,
    });
    const logs = await asOwner.query(api.stock.listWasteLogs, { storeId });
    const log = logs.find((w: any) => w.id === wasteId);
    expect(log?.batchId).toBeUndefined();
    expect(log?.dollarValue).toBe(600);
  });

  test("getReorderSuggestions includes supplierId", async () => {
    const t = createTest();
    const { storeId, supplierId } = await setupStore(t);
    const asOwner = t.withIdentity(ownerIdentity);

    const productId = await asOwner.mutation(api.products.create, {
      storeId,
      supplierId,
      name: "Yeast",
      unit: "pack",
      packSize: 1,
      cost: 200,
      price: 400,
      lowStockBuffer: 20,
    });
    await asOwner.mutation(api.batches.create, {
      storeId,
      productId,
      quantity: 1,
      expiryDate: isoDate(90),
      receivedAt: Date.now(),
      costPerUnit: 200,
      source: "delivery",
    });

    const suggestions = await asOwner.query(api.forecast.getReorderSuggestions, {
      storeId,
    });
    const suggestion = suggestions.find((s: any) => s.productId === productId);
    expect(suggestion).toBeDefined();
    expect(suggestion?.supplierId).toBe(supplierId);
    expect(suggestion?.suggestedQty).toBeGreaterThan(0);
  });
});
