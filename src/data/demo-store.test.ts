/**
 * Shared behaviour tests run against DemoStore.
 *
 * These tests verify the core business logic works identically in demo mode.
 * ConvexStore equivalents are tested in convex/tests/phase2.test.ts.
 */

import { describe, expect, test, beforeEach } from "vitest";
import { DemoStore } from "./demo-store";
import type { DataStore } from "./types";

/**
 * Runs the shared behaviour test suite against a DataStore factory.
 */
function runSharedBehaviourTests(makeStore: () => DataStore) {
  describe("FEFO deduction", () => {
    test("nearest-expiry batch depleted first: sell 15 from two batches", async () => {
      const store = makeStore();
      const products = await store.getProducts();
      // Find a product with at least 2 batches
      let targetProduct: typeof products[number] | null = null;
      let targetBatches: any[] = [];
      for (const p of products) {
        const bs = await store.getBatches(p.id);
        if (bs.length >= 2) {
          targetProduct = p;
          targetBatches = bs.sort(
            (a, b) =>
              new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
          );
          break;
        }
      }
      expect(targetProduct).toBeDefined();
      expect(targetBatches.length).toBeGreaterThanOrEqual(2);

      const [b1, b2] = targetBatches;
      // b1 is nearest expiry. Set quantities: b1=10, b2=20
      await store.updateBatch(b1.id, { quantity: 10 });
      await store.updateBatch(b2.id, { quantity: 20 });

      // Sell 15 units — should deplete b1 first (FEFO), then b2
      const saleId = await store.recordSale(targetProduct!.id, 15, 500);

      const updatedBatches = await store.getBatches(targetProduct!.id);
      const updatedB1 = updatedBatches.find((b) => b.id === b1.id)!;
      const updatedB2 = updatedBatches.find((b) => b.id === b2.id)!;
      expect(updatedB1.quantity).toBe(0);
      expect(updatedB2.quantity).toBe(15);

      const sales = await store.getSales(targetProduct!.id);
      const sale = sales.find((s) => s.id === saleId);
      expect(sale?.qty).toBe(15);
    });

    test("selling more than stock is rejected", async () => {
      const store = makeStore();
      const products = await store.getProducts();
      const product = products[0];
      const batches = await store.getBatches(product.id);
      const totalStock = batches.reduce((sum, b) => sum + b.quantity, 0);

      await expect(
        store.recordSale(product.id, totalStock + 100, 500)
      ).rejects.toThrow(/insufficient/i);
    });

    test("zero or negative quantity is rejected", async () => {
      const store = makeStore();
      const products = await store.getProducts();
      const product = products[0];

      await expect(store.recordSale(product.id, 0, 500)).rejects.toThrow();
      await expect(store.recordSale(product.id, -5, 500)).rejects.toThrow();
    });
  });

  describe("logWaste", () => {
    test("reduces stock and records dollar value", async () => {
      const store = makeStore();
      const products = await store.getProducts();
      const product = products[0];
      const batches = await store.getBatches(product.id);
      const batch = batches.find((b) => b.quantity > 0)!;
      const beforeQty = batch.quantity;

      const wasteId = await store.logWaste(
        product.id,
        batch.id,
        5,
        "Spoilage",
        500
      );

      expect(typeof wasteId).toBe("string");

      const updatedBatches = await store.getBatches(product.id);
      const updatedBatch = updatedBatches.find((b) => b.id === batch.id)!;
      expect(updatedBatch.quantity).toBe(beforeQty - 5);

      const wasteLogs = await store.getWasteLogs();
      const log = wasteLogs.find((w) => w.id === wasteId);
      expect(log?.dollarValue).toBe(500);
      expect(log?.reason).toBe("Spoilage");
    });

    test("waste with insufficient batch quantity is rejected", async () => {
      const store = makeStore();
      const products = await store.getProducts();
      const product = products[0];
      const batches = await store.getBatches(product.id);
      const batch = batches.find((b) => b.quantity > 0)!;

      await expect(
        store.logWaste(
          product.id,
          batch.id,
          batch.quantity + 100,
          "Damage",
          100
        )
      ).rejects.toThrow();
    });
  });

  describe("stocktake", () => {
    test("stocktake differences apply correctly", async () => {
      const store = makeStore();
      const products = await store.getProducts();
      const product = products[0];
      const batches = await store.getBatches(product.id);
      const systemQty = batches.reduce((sum, b) => sum + b.quantity, 0);

      const stocktakeId = await store.openStocktake();

      // Count 5 more than system
      await store.setStocktakeLine(stocktakeId, product.id, systemQty + 5);

      await store.confirmStocktake(stocktakeId);

      // Verify new batch created for the surplus
      const updatedBatches = await store.getBatches(product.id);
      const stocktakeBatch = updatedBatches.find((b) => b.source === "stocktake");
      expect(stocktakeBatch).toBeDefined();
      expect(stocktakeBatch?.quantity).toBe(5);

      const stocktakes = await store.getStocktakes();
      const st = stocktakes.find((s) => s.id === stocktakeId);
      expect(st?.status).toBe("confirmed");
    });
  });

  describe("suggestOrders", () => {
    test("idempotent: pressing twice returns same suggestions", async () => {
      const store = makeStore();
      const products = await store.getProducts();
      const product = products.find((p) => p.supplierId)!;

      // Set very low stock to trigger reorder
      await store.updateProduct(product.id, { lowStockBuffer: 1000 });

      const result1 = await store.suggestOrders();
      const result2 = await store.suggestOrders();

      expect(result1.length).toBe(result2.length);
      for (const s of result1) {
        expect(s.suggestedQty).toBeGreaterThan(0);
        expect(s.productName).toBeTruthy();
        expect(s.reason).toBeTruthy();
      }
    });

    test("forecast gives sensible output with no external keys", async () => {
      const store = makeStore();
      const suggestions = await store.suggestOrders();

      for (const s of suggestions) {
        expect(typeof s.velocity7d).toBe("number");
        expect(typeof s.velocity30d).toBe("number");
        expect(typeof s.daysOfStock).toBe("number");
        expect(["none", "low", "medium", "high"]).toContain(s.expiryPressure);
        expect(typeof s.reason).toBe("string");
        expect(s.reason.length).toBeGreaterThan(0);
      }
    });
  });
}

// Run shared tests against DemoStore
describe("DemoStore shared behaviour", () => {
  beforeEach(() => {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("gn-nexus-demo-store");
    }
  });

  runSharedBehaviourTests(() => new DemoStore());
});

describe("DemoStore Step 6 data parity", () => {
  beforeEach(() => {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("gn-nexus-demo-store");
    }
  });

  test("store name can be read and updated", async () => {
    const store = new DemoStore();
    expect(await store.getStoreName()).toBe("Maria's Bakery");
    await store.updateStoreName("  Corner Cafe  ");
    expect(await store.getStoreName()).toBe("Corner Cafe");
    await expect(store.updateStoreName("   ")).rejects.toThrow(/required/i);
  });

  test("seeded orders cover drafts, sent and received for the Orders screen", async () => {
    const store = new DemoStore();
    const drafts = await store.getOrders("draft");
    const sent = await store.getOrders("sent");
    const received = await store.getOrders("received");

    expect(drafts).toHaveLength(2);
    expect(sent).toHaveLength(1);
    expect(received).toHaveLength(3);
    expect(drafts.reduce((sum, o) => sum + o.total, 0)).toBe(4420 + 12720);
    expect(sent[0].expectedDate).toBeTruthy();

    const weekAgo = Date.now() - 7 * 86400000;
    const weeklySpend = received
      .filter((o) => o.createdAt >= weekAgo)
      .reduce((sum, o) => sum + o.total, 0);
    expect(weeklySpend).toBe(124000);
    expect((await store.getSettings())?.weeklyBudget).toBe(180000);
  });

  test("removeOrderLine removes a draft line and updates total", async () => {
    const store = new DemoStore();
    const order = await store.getOrder("order-1");
    expect(order?.total).toBe(4420);

    await store.removeOrderLine("ol1");
    const lines = await store.getOrderLines("order-1");
    expect(lines.map((l) => l.id)).toEqual(["ol2"]);
    expect((await store.getOrder("order-1"))?.total).toBe(1920);

    await store.sendOrder("order-1");
    await expect(store.removeOrderLine("ol2")).rejects.toThrow(/draft/i);
  });

  test("receiveDelivery stocks received units and reports shortages", async () => {
    const store = new DemoStore();
    const orderId = await store.createDraftOrder("s1");
    const line1 = await store.addOrderLine(orderId, "p1", 10, 250);
    const line2 = await store.addOrderLine(orderId, "p3", 24, 80);

    const payload = [
      {
        orderLineId: line1,
        productId: "p1",
        receivedQty: 10,
        expiryDate: "2030-01-01",
        costPerUnit: 250,
      },
      {
        orderLineId: line2,
        productId: "p3",
        receivedQty: 20,
        expiryDate: "2030-01-02",
        costPerUnit: 80,
      },
    ];

    await expect(store.receiveDelivery(orderId, payload)).rejects.toThrow(/not sent/i);

    await store.sendOrder(orderId);
    const before = await store.getBatches("p3");
    const beforeQty = before.reduce((sum, b) => sum + b.quantity, 0);

    const result = await store.receiveDelivery(orderId, payload);
    expect(result.shortages).toEqual([{ productId: "p3", shortBy: 4 }]);

    const p1Batches = await store.getBatches("p1");
    const received = p1Batches.find(
      (b) => b.expiryDate === "2030-01-01" && b.source === "delivery"
    );
    expect(received?.quantity).toBe(10);

    const afterQty = (await store.getBatches("p3")).reduce(
      (sum, b) => sum + b.quantity,
      0
    );
    expect(afterQty).toBe(beforeQty + 20);

    const lines = await store.getOrderLines(orderId);
    expect(lines.find((l) => l.id === line2)?.receivedQty).toBe(20);
    expect((await store.getOrder(orderId))?.status).toBe("received");

    await expect(store.receiveDelivery(orderId, payload)).rejects.toThrow(/not sent/i);
  });

  test("receiveDelivery requires every order line", async () => {
    const store = new DemoStore();
    const orderId = await store.createDraftOrder("s1");
    const line1 = await store.addOrderLine(orderId, "p1", 10, 250);
    await store.addOrderLine(orderId, "p3", 24, 80);
    await store.sendOrder(orderId);

    await expect(
      store.receiveDelivery(orderId, [
        {
          orderLineId: line1,
          productId: "p1",
          receivedQty: 10,
          expiryDate: "2030-01-01",
          costPerUnit: 250,
        },
      ])
    ).rejects.toThrow(/all order lines/i);
  });

  test("stocktake lines can be read back and locked after confirmation", async () => {
    const store = new DemoStore();
    const stocktakeId = await store.openStocktake();
    const productId = "p1";
    const before = (await store.getBatches(productId)).reduce(
      (sum, b) => sum + b.quantity,
      0
    );
    await store.setStocktakeLine(stocktakeId, productId, before + 2);

    const lines = await store.getStocktakeLines(stocktakeId);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      stocktakeId,
      productId,
      countedQty: before + 2,
      systemQty: before,
      difference: 2,
    });

    await store.confirmStocktake(stocktakeId);
    await expect(
      store.setStocktakeLine(stocktakeId, productId, before)
    ).rejects.toThrow(/confirmed/i);
  });
});
