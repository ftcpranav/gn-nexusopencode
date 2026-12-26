import { internalMutation } from "./_generated/server";
import { v } from "convex/values";

const DAY = 24 * 60 * 60 * 1000;

/** Return YYYY-MM-DD for a day offset from today (local date). */
function isoDateFromToday(daysOffset: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Insert default settings for a store if it doesn't have any yet.
 * Safe to call from any mutation when creating a store.
 */
export async function seedDefaultSettings(ctx: any, storeId: any) {
  const existing = await ctx.db
    .query("settings")
    .withIndex("by_store", (q: any) => q.eq("storeId", storeId))
    .first();
  if (existing) return;

  await ctx.db.insert("settings", {
    storeId,
    expiryWarningDays: 3,
    dateFormat: "DD/MM/YYYY",
    notifyLowStock: true,
    notifyExpiry: true,
    notifyWaste: true,
  });
}

/**
 * Insert starter "Maria's Bakery" catalog into an empty store:
 * 3 suppliers, 16 products, 10 batches with varied expiry, sales history,
 * one waste log and one draft order. All money values are integer cents,
 * matching DemoStore and the UI.
 *
 * Sample-data helper, not a Convex function.
 */
export async function seedStoreSampleData(ctx: any, storeId: any) {
  const now = Date.now();

  // 1. Suppliers
  const supplierIds = [];
  const suppliers = [
    {
      name: "Flour & Co",
      contactMethod: "email",
      contact: "orders@flourco.example",
      deliveryDays: ["mon", "wed", "fri"],
      orderCutoff: "17:00",
      leadTimeDays: 2,
      minOrder: 5000,
    },
    {
      name: "Dairy Direct",
      contactMethod: "email",
      contact: "sales@dairydirect.example",
      deliveryDays: ["tue", "thu", "sat"],
      orderCutoff: "16:00",
      leadTimeDays: 1,
      minOrder: 3000,
    },
    {
      name: "Fresh Produce Co",
      contactMethod: "message",
      contact: "+1-555-0100",
      deliveryDays: ["mon", "tue", "wed", "thu", "fri"],
      orderCutoff: "18:00",
      leadTimeDays: 1,
      minOrder: 4000,
    },
  ];
  for (const s of suppliers) {
    supplierIds.push(
      await ctx.db.insert("suppliers", { storeId, ...s })
    );
  }
  const [supFlour, supDairy, supProduce] = supplierIds;

  // 2. Products
  const productIds = [];
  const products = [
    { supplierId: supFlour, name: "Sourdough Loaf", sku: "SRD-001", unit: "each", packSize: 1, cost: 250, price: 500, lowStockBuffer: 10, category: "Bread" },
    { supplierId: supFlour, name: "Baguette", sku: "BAG-002", unit: "each", packSize: 1, cost: 150, price: 350, lowStockBuffer: 15, category: "Bread" },
    { supplierId: supFlour, name: "Croissant", sku: "CRO-003", unit: "each", packSize: 12, cost: 80, price: 250, lowStockBuffer: 24, category: "Pastry" },
    { supplierId: supFlour, name: "Chocolate Croissant", sku: "CHO-004", unit: "each", packSize: 12, cost: 100, price: 300, lowStockBuffer: 24, category: "Pastry" },
    { supplierId: supFlour, name: "Wholemeal Loaf", sku: "WHM-005", unit: "each", packSize: 1, cost: 200, price: 450, lowStockBuffer: 10, category: "Bread" },
    { supplierId: supDairy, name: "Milk 2L", sku: "MLK-006", unit: "bottle", packSize: 1, cost: 180, price: 320, lowStockBuffer: 6, category: "Dairy" },
    { supplierId: supDairy, name: "Butter 250g", sku: "BTR-007", unit: "pack", packSize: 1, cost: 300, price: 550, lowStockBuffer: 8, category: "Dairy" },
    { supplierId: supDairy, name: "Eggs (dozen)", sku: "EGG-008", unit: "dozen", packSize: 1, cost: 400, price: 700, lowStockBuffer: 5, category: "Dairy" },
    { supplierId: supProduce, name: "Apples", sku: "APP-009", unit: "kg", packSize: 1, cost: 200, price: 450, lowStockBuffer: 5, category: "Produce" },
    { supplierId: supProduce, name: "Bananas", sku: "BAN-010", unit: "kg", packSize: 1, cost: 150, price: 300, lowStockBuffer: 10, category: "Produce" },
    { supplierId: supProduce, name: "Strawberries", sku: "STR-011", unit: "punnet", packSize: 1, cost: 300, price: 600, lowStockBuffer: 5, category: "Produce" },
    { supplierId: supProduce, name: "Blueberries", sku: "BLU-012", unit: "punnet", packSize: 1, cost: 400, price: 800, lowStockBuffer: 5, category: "Produce" },
    { supplierId: supFlour, name: "Plain Flour 1kg", sku: "FLR-013", unit: "bag", packSize: 1, cost: 150, price: 300, lowStockBuffer: 10, category: "Baking" },
    { supplierId: supFlour, name: "Sugar 1kg", sku: "SUG-014", unit: "bag", packSize: 1, cost: 120, price: 250, lowStockBuffer: 8, category: "Baking" },
    { supplierId: supFlour, name: "Yeast", sku: "YEA-015", unit: "pack", packSize: 1, cost: 200, price: 400, lowStockBuffer: 5, category: "Baking" },
    { supplierId: supFlour, name: "Vanilla Extract", sku: "VAN-016", unit: "bottle", packSize: 1, cost: 800, price: 1500, lowStockBuffer: 3, category: "Baking" },
  ];
  for (const p of products) {
    productIds.push(
      await ctx.db.insert("products", { storeId, ...p })
    );
  }

  // 3. Batches with varied expiry (some expiring soon, some later)
  const batchIds = [];
  const batches = [
    { productIndex: 0, quantity: 20, daysOffset: 2, costPerUnit: 250 },
    { productIndex: 0, quantity: 15, daysOffset: 7, costPerUnit: 250 },
    { productIndex: 1, quantity: 30, daysOffset: 1, costPerUnit: 150 },
    { productIndex: 1, quantity: 25, daysOffset: 5, costPerUnit: 150 },
    { productIndex: 2, quantity: 48, daysOffset: 0, costPerUnit: 80 },
    { productIndex: 2, quantity: 36, daysOffset: 3, costPerUnit: 80 },
    { productIndex: 6, quantity: 40, daysOffset: 30, costPerUnit: 300 },
    { productIndex: 8, quantity: 25, daysOffset: 4, costPerUnit: 200 },
    { productIndex: 10, quantity: 20, daysOffset: 1, costPerUnit: 300 },
    { productIndex: 14, quantity: 30, daysOffset: 90, costPerUnit: 200 },
  ];
  for (const b of batches) {
    batchIds.push(
      await ctx.db.insert("batches", {
        storeId,
        productId: productIds[b.productIndex],
        quantity: b.quantity,
        expiryDate: isoDateFromToday(b.daysOffset),
        receivedAt: now - 3 * DAY,
        costPerUnit: b.costPerUnit,
        source: "delivery",
      })
    );
  }

  // 4. Sales history
  const sales = [
    { productIndex: 0, qty: 5, price: 500 },
    { productIndex: 0, qty: 3, price: 500 },
    { productIndex: 1, qty: 10, price: 350 },
    { productIndex: 2, qty: 20, price: 250 },
    { productIndex: 6, qty: 8, price: 550 },
    { productIndex: 8, qty: 12, price: 450 },
    { productIndex: 10, qty: 15, price: 600 },
  ];
  for (const s of sales) {
    await ctx.db.insert("sales", {
      storeId,
      productId: productIds[s.productIndex],
      qty: s.qty,
      price: s.price,
      soldAt: now - 3 * DAY,
      source: "manual",
    });
  }

  // 5. One waste log
  await ctx.db.insert("wasteLogs", {
    storeId,
    productId: productIds[10],
    batchId: batchIds[8],
    qty: 3,
    reason: "Spoilage",
    dollarValue: 900,
    createdAt: now - 2 * DAY,
  });

  // 6. One draft order with two lines
  const orderId = await ctx.db.insert("orders", {
    storeId,
    supplierId: supFlour,
    number: "#4082",
    status: "draft",
    total: 4420,
    createdAt: now,
  });
  await ctx.db.insert("orderLines", {
    orderId,
    productId: productIds[0],
    qty: 10,
    unitCost: 250,
    receivedQty: 0,
  });
  await ctx.db.insert("orderLines", {
    orderId,
    productId: productIds[2],
    qty: 24,
    unitCost: 80,
    receivedQty: 0,
  });
}

/**
 * Development seed: create a "Maria's Bakery" store and sample data.
 * Development only — call via `npx convex run seed`.
 */
export const seed = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const userId = await ctx.db.insert("users", {
      tokenIdentifier: "dev:marias-bakery-owner",
      name: "Maria",
      email: "maria@bakery.example",
    });

    const storeId = await ctx.db.insert("stores", {
      name: "Maria's Bakery",
      ownerId: userId,
      dateFormat: "DD/MM/YYYY",
      expiryWarningDays: 3,
      createdAt: Date.now(),
    });

    await ctx.db.insert("storeMembers", {
      storeId,
      userId,
      role: "owner",
    });

    await seedDefaultSettings(ctx, storeId);
    await seedStoreSampleData(ctx, storeId);
    return null;
  },
});
