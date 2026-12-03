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
