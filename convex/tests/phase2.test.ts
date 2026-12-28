import { describe, expect, test } from "vitest";
import { defineTestApp } from "convex-test";
import schema from "../schema";
import { v } from "convex/values";
import * as stockModule from "../stock";
import * as ordersModule from "../orders";

const DAY = 24 * 60 * 60 * 1000;

function futureDate(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * DAY).toISOString().split("T")[0];
}

const app = defineTestApp({ schema });
const { api, createTest } = app.defineModules({
  stock: stockModule as any,
  orders: ordersModule as any,
});

// Setup helpers
async function setupStore(t: any) {
  return await t.run(async (ctx) => {
    const ownerId = await ctx.db.insert("users", {
      tokenIdentifier: "owner-1",
      name: "Owner",
      email: "owner@test.example",
    });
    const staffId = await ctx.db.insert("users", {
      tokenIdentifier: "staff-1",
      name: "Staff",
      email: "staff@test.example",
    });
    const storeAId = await ctx.db.insert("stores", {
      name: "Store A",
      ownerId,
      dateFormat: "DD/MM/YYYY",
      expiryWarningDays: 3,
      createdAt: Date.now(),
    });
    const storeBId = await ctx.db.insert("stores", {
      name: "Store B",
      ownerId,
      dateFormat: "DD/MM/YYYY",
      expiryWarningDays: 3,
      createdAt: Date.now(),
    });
    await ctx.db.insert("storeMembers", {
      storeId: storeAId,
      userId: ownerId,
      role: "owner",
    });
    await ctx.db.insert("storeMembers", {
      storeId: storeBId,
      userId: ownerId,
      role: "owner",
    });
    await ctx.db.insert("storeMembers", {
      storeId: storeAId,
      userId: staffId,
      role: "staff",
    });
    return { storeAId, storeBId, ownerId, staffId };
  });
}

async function setupProduct(t: any, storeId: string, name: string) {
  return await t.run(async (ctx) => {
    const supplierId = await ctx.db.insert("suppliers", {
      storeId,
      name: "Test Supplier",
      contactMethod: "email",
      contact: "test@test.example",
      deliveryDays: ["mon", "wed", "fri"],
      orderCutoff: "17:00",
      leadTimeDays: 2,
      minOrder: 50,
    });
    const productId = await ctx.db.insert("products", {
      storeId,
      supplierId,
      name,
      sku: "SKU-" + name,
      unit: "each",
      packSize: 1,
      cost: 2.0,
      price: 5.0,
      lowStockBuffer: 5,
      category: "Test",
    });
    return { productId, supplierId };
  });
}

async function setupBatch(t: any, storeId: string, productId: string, qty: number, daysToExpiry: number) {
  return await t.run(async (ctx) => {
    const batchId = await ctx.db.insert("batches", {
      storeId,
      productId,
      quantity: qty,
      expiryDate: futureDate(daysToExpiry),
      receivedAt: Date.now(),
      costPerUnit: 2.0,
      source: "delivery",
    });
    return batchId;
  });
}

// ============================================
// TEST SUITE
// ============================================

describe("Phase 2: Core logic", () => {
  test("FEFO: batch1 10 units (expires in 3 days), batch2 20 units (10 days), sell 15 → batch1=0, batch2=15", async () => {
    const t = createTest();

    const { storeAId } = await setupStore(t);
    const { productId } = await setupProduct(t, storeAId, "Test Bread");

    const batch1 = await setupBatch(t, storeAId, productId, 10, 3);
    const batch2 = await setupBatch(t, storeAId, productId, 20, 10);

    const result = await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
      api.stock.deductStockFefo,
      {
        storeId: storeAId,
        productId,
        qty: 15,
        price: 5.0,
        source: "manual",
      }
    );

    expect(result.totalDeducted).toBe(15);

    const batches = await t.run(async (ctx) => {
      const b1 = await ctx.db.get(batch1);
      const b2 = await ctx.db.get(batch2);
      return { b1Qty: b1?.quantity, b2Qty: b2?.quantity };
    });
    expect(batches.b1Qty).toBe(0);
    expect(batches.b2Qty).toBe(15);
  });

  test("Selling at zero stock is rejected", async () => {
    const t = createTest();

    const { storeAId } = await setupStore(t);
    const { productId } = await setupProduct(t, storeAId, "Zero Stock Item");

    await expect(
      t.mutation(api.stock.deductStockFefo, {
        storeId: storeAId,
        productId,
        qty: 1,
        price: 5.0,
        source: "manual",
      })
    ).rejects.toThrow();
  });

  test("Two simultaneous deductions of the last unit: exactly one succeeds", async () => {
    const t = createTest();

    const { storeAId } = await setupStore(t);
    const { productId } = await setupProduct(t, storeAId, "Last Unit Item");

    await setupBatch(t, storeAId, productId, 1, 30);

    const results = await Promise.allSettled([
      t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
        api.stock.deductStockFefo,
        {
          storeId: storeAId,
          productId,
          qty: 1,
          price: 5.0,
          source: "manual",
        }
      ),
      t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
        api.stock.deductStockFefo,
        {
          storeId: storeAId,
          productId,
          qty: 1,
          price: 5.0,
          source: "manual",
        }
      ),
    ]);

    const successes = results.filter((r) => r.status === "fulfilled").length;
    const failures = results.filter((r) => r.status === "rejected").length;
    expect(successes).toBe(1);
    expect(failures).toBe(1);
  });

  test("Tenant isolation: user in store A cannot write to store B", async () => {
    const t = createTest();

    const { storeAId, storeBId } = await setupStore(t);
    const { productId: productB } = await setupProduct(t, storeBId, "Product B");
    await setupBatch(t, storeBId, productB, 5, 30);

    await expect(
      t.withIdentity({ subject: "staff-1", tokenIdentifier: "staff-1" }).mutation(
        api.stock.deductStockFefo,
        {
          storeId: storeBId,
          productId: productB,
          qty: 1,
          price: 5.0,
          source: "manual",
        }
      )
    ).rejects.toThrow();
  });

  test("Non-member cannot call any store function", async () => {
    const t = createTest();

    const { storeAId } = await setupStore(t);
    const { productId } = await setupProduct(t, storeAId, "Test Product");
    await setupBatch(t, storeAId, productId, 10, 30);

    await expect(
      t.mutation(api.stock.deductStockFefo, {
        storeId: storeAId,
        productId,
        qty: 1,
        price: 5.0,
        source: "manual",
      })
    ).rejects.toThrow();
  });

  test("Duplicate externalId is processed only once", async () => {
    const t = createTest();

    const { storeAId } = await setupStore(t);
    const { productId } = await setupProduct(t, storeAId, "Dup Product");
    await setupBatch(t, storeAId, productId, 100, 30);

    const externalId = "ext-12345";

    const result1 = await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
      api.stock.deductStockFefo,
      {
        storeId: storeAId,
        productId,
        qty: 5,
        price: 5.0,
        source: "manual",
        externalId,
      }
    );
    expect(result1.totalDeducted).toBe(5);

    await expect(
      t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
        api.stock.deductStockFefo,
        {
          storeId: storeAId,
          productId,
          qty: 5,
          price: 5.0,
          source: "manual",
          externalId,
        }
      )
    ).rejects.toThrow(/duplicate/i);
  });

  test("Forecast: low stock triggers reorder suggestion", async () => {
    const t = createTest();

    const { storeAId } = await setupStore(t);
    const { productId } = await setupProduct(t, storeAId, "Low Stock Item");
    await setupBatch(t, storeAId, productId, 2, 30);

    const suggestions = await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
      api.orders.suggestOrders,
      { storeId: storeAId }
    );

    expect(suggestions.length).toBeGreaterThan(0);
  });

  test("Forecast: healthy stock produces no reorder", async () => {
    const t = createTest();

    const { storeAId } = await setupStore(t);
    const { productId } = await setupProduct(t, storeAId, "Healthy Item");
    await setupBatch(t, storeAId, productId, 1000, 365);

    const suggestions = await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
      api.orders.suggestOrders,
      { storeId: storeAId }
    );

    expect(suggestions.length).toBe(0);
  });

  test("receiveDelivery creates batches and updates order", async () => {
    const t = createTest();

    const { storeAId } = await setupStore(t);
    const { productId, supplierId } = await setupProduct(t, storeAId, "Delivery Product");

    const orderId = await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
      api.orders.createDraftOrder,
      { storeId: storeAId, supplierId }
    );

    const lineId = await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
      api.orders.addOrderLine,
      { storeId: storeAId, orderId, productId, qty: 10, unitCost: 2.0 }
    );

    await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
      api.orders.approveAndSendOrder,
      { storeId: storeAId, orderId }
    );

    const result = await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
      api.stock.receiveDelivery,
      {
        storeId: storeAId,
        orderId,
        lines: [
          {
            orderLineId: lineId,
            productId,
            receivedQty: 10,
            expiryDate: futureDate(30),
            costPerUnit: 2.0,
          },
        ],
      }
    );

    expect(result.shortages).toEqual([]);

    const stock = await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).query(
      api.stock.getStockByProduct,
      { storeId: storeAId, productId }
    );
    expect(stock).toBe(10);
  });

  test("logWaste reduces batch and records dollar value", async () => {
    const t = createTest();

    const { storeAId } = await setupStore(t);
    const { productId } = await setupProduct(t, storeAId, "Waste Product");
    const batchId = await setupBatch(t, storeAId, productId, 20, 30);

    const wasteId = await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
      api.stock.logWaste,
      {
        storeId: storeAId,
        productId,
        batchId,
        qty: 5,
        reason: "spoilage",
        dollarValue: 25.0,
      }
    );

    expect(typeof wasteId).toBe("string");

    const stock = await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).query(
      api.stock.getStockByProduct,
      { storeId: storeAId, productId }
    );
    expect(stock).toBe(15);
  });

  test("Order number format is short per-store (e.g. #4082)", async () => {
    const t = createTest();

    const { storeAId } = await setupStore(t);
    const { supplierId } = await setupProduct(t, storeAId, "Number Test");

    const order1 = await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
      api.orders.createDraftOrder,
      { storeId: storeAId, supplierId }
    );
    const order2 = await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
      api.orders.createDraftOrder,
      { storeId: storeAId, supplierId }
    );

    const o1 = await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).query(
      api.orders.listOrders,
      { storeId: storeAId }
    );

    const n1 = o1.find((o: any) => o.id === order1)?.number;
    const n2 = o1.find((o: any) => o.id === order2)?.number;

    expect(n1).toMatch(/^#\d+$/);
    expect(n2).toMatch(/^#\d+$/);
    expect(parseInt(n1!.slice(1), 10) + 1).toBe(parseInt(n2!.slice(1), 10));
  });

  test("suggestOrders is idempotent: pressing twice returns same drafts", async () => {
    const t = createTest();

    const { storeAId } = await setupStore(t);
    const { productId } = await setupProduct(t, storeAId, "Idempotent Product");
    await setupBatch(t, storeAId, productId, 1, 30);
    await t.run(async (ctx) => {
      await ctx.db.insert("sales", {
        storeId: storeAId,
        productId,
        qty: 50,
        price: 5.0,
        soldAt: Date.now() - DAY,
        source: "manual",
      });
    });

    const result1 = await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
      api.orders.suggestOrders,
      { storeId: storeAId }
    );
    expect(result1.length).toBeGreaterThan(0);

    const result2 = await t.withIdentity({ subject: "owner-1", tokenIdentifier: "owner-1" }).mutation(
      api.orders.suggestOrders,
      { storeId: storeAId }
    );
    expect(result2).toEqual(result1);
  });
});
