import { describe, expect, test } from "vitest";
import { defineTestApp } from "convex-test";
import schema from "../schema";
import * as storesModule from "../stores";
import * as settingsModule from "../settings";

const app = defineTestApp({ schema });
const { api, createTest } = app.defineModules({
  stores: storesModule as any,
  settings: settingsModule as any,
});

const ownerIdentity = { subject: "owner-1", tokenIdentifier: "owner-1" };

async function setupUser(t: any) {
  return await t.run(async (ctx: any) => {
    return await ctx.db.insert("users", {
      tokenIdentifier: "owner-1",
      name: "Owner",
      email: "owner@test.example",
    });
  });
}

describe("Phase 5: live onboarding", () => {
  test("rejects unauthenticated callers and blank names", async () => {
    const t = createTest();
    await setupUser(t);

    await expect(
      t.mutation(api.stores.create, { name: "No Auth" })
    ).rejects.toThrow(/unauthenticated/i);

    await expect(
      t.withIdentity(ownerIdentity).mutation(api.stores.create, {
        name: "   ",
      })
    ).rejects.toThrow(/required/i);
  });

  test("creates a store with default settings and an empty catalog", async () => {
    const t = createTest();
    const userId = await setupUser(t);

    const storeId = await t.withIdentity(ownerIdentity).mutation(
      api.stores.create,
      { name: "  My Shop  " }
    );

    const current = await t
      .withIdentity(ownerIdentity)
      .query(api.stores.getCurrentStore, {});
    expect(current?.id).toBe(storeId);
    expect(current?.name).toBe("My Shop");

    const settings = await t
      .withIdentity(ownerIdentity)
      .query(api.settings.getByStore, { storeId });
    expect(settings).toMatchObject({
      storeId,
      expiryWarningDays: 3,
      dateFormat: "DD/MM/YYYY",
      notifyLowStock: true,
      notifyExpiry: true,
      notifyWaste: true,
    });

    const counts = await t.run(async (ctx: any) => {
      const members = await ctx.db
        .query("storeMembers")
        .withIndex("by_store", (q: any) => q.eq("storeId", storeId))
        .collect();
      const products = await ctx.db
        .query("products")
        .withIndex("by_store", (q: any) => q.eq("storeId", storeId))
        .collect();
      const suppliers = await ctx.db
        .query("suppliers")
        .withIndex("by_store", (q: any) => q.eq("storeId", storeId))
        .collect();
      const orders = await ctx.db
        .query("orders")
        .withIndex("by_store", (q: any) => q.eq("storeId", storeId))
        .collect();
      return { members, products, suppliers, orders };
    });

    expect(counts.members).toHaveLength(1);
    expect(counts.members[0]).toMatchObject({
      storeId,
      userId,
      role: "owner",
    });
    expect(counts.products).toEqual([]);
    expect(counts.suppliers).toEqual([]);
    expect(counts.orders).toEqual([]);
  });

  test("can seed the starter bakery catalog during onboarding", async () => {
    const t = createTest();
    await setupUser(t);

    const storeId = await t.withIdentity(ownerIdentity).mutation(
      api.stores.create,
      { name: "Maria's Bakery", withSampleData: true }
    );

    const data = await t.run(async (ctx: any) => {
      const suppliers = await ctx.db
        .query("suppliers")
        .withIndex("by_store", (q: any) => q.eq("storeId", storeId))
        .collect();
      const products = await ctx.db
        .query("products")
        .withIndex("by_store", (q: any) => q.eq("storeId", storeId))
        .collect();
      const orders = await ctx.db
        .query("orders")
        .withIndex("by_store", (q: any) => q.eq("storeId", storeId))
        .collect();
      const orderLines = await ctx.db.query("orderLines").collect();
      const batches = await ctx.db
        .query("batches")
        .withIndex("by_store", (q: any) => q.eq("storeId", storeId))
        .collect();
      const sales = await ctx.db
        .query("sales")
        .withIndex("by_store", (q: any) => q.eq("storeId", storeId))
        .collect();
      const wasteLogs = await ctx.db
        .query("wasteLogs")
        .withIndex("by_store", (q: any) => q.eq("storeId", storeId))
        .collect();
      return { suppliers, products, orders, orderLines, batches, sales, wasteLogs };
    });

    expect(data.suppliers).toHaveLength(3);
    const flour = data.suppliers.find((s: any) => s.name === "Flour & Co");
    expect(flour?.minOrder).toBe(5000);

    expect(data.products).toHaveLength(16);
    const sourdough = data.products.find(
      (p: any) => p.name === "Sourdough Loaf"
    );
    expect(sourdough).toMatchObject({ cost: 250, price: 500, packSize: 1 });

    expect(data.batches).toHaveLength(10);
    for (const batch of data.batches) {
      expect(batch.expiryDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(batch.source).toBe("delivery");
    }

    expect(data.sales).toHaveLength(7);
    for (const sale of data.sales) {
      expect(sale.source).toBe("manual");
    }

    expect(data.wasteLogs).toHaveLength(1);
    expect(data.wasteLogs[0]).toMatchObject({
      qty: 3,
      reason: "Spoilage",
      dollarValue: 900,
    });

    expect(data.orders).toHaveLength(1);
    expect(data.orders[0]).toMatchObject({
      status: "draft",
      total: 4420,
      number: "#4082",
    });
    expect(data.orderLines).toHaveLength(2);
    expect(
      data.orderLines.reduce(
        (sum: number, line: any) => sum + line.qty * line.unitCost,
        0
      )
    ).toBe(data.orders[0].total);
  });
});
