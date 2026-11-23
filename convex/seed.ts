import { internalMutation } from "./_generated/server";
import { v } from "convex/values";

/**
 * Seed development data: "Maria's Bakery" with 16 products, 3 suppliers,
 * batches with varied expiry, and some sales history.
 * Development only — call via `npx convex run seed`.
 */
export const seed = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    // 1. Create a demo user
    const userId = await ctx.db.insert("users", {
      tokenIdentifier: "dev:marias-bakery-owner",
      name: "Maria",
      email: "maria@bakery.example",
    });

    // 2. Create the store
    const storeId = await ctx.db.insert("stores", {
      name: "Maria's Bakery",
      ownerId: userId,
      dateFormat: "DD/MM/YYYY",
      expiryWarningDays: 3,
      createdAt: Date.now(),
    });

    // 3. Owner membership
    await ctx.db.insert("storeMembers", {
      storeId,
      userId,
      role: "owner",
    });

    // 4. Suppliers
    const [supFlour, supDairy, supProduce] = await Promise.all([
      ctx.db.insert("suppliers", {
        storeId,
        name: "Flour & Co",
        contactMethod: "email",
        contact: "orders@flourco.example",
        deliveryDays: ["mon", "wed", "fri"],
        orderCutoff: "17:00",
        leadTimeDays: 2,
        minOrder: 50,
      }),
      ctx.db.insert("suppliers", {
        storeId,
        name: "Dairy Direct",
        contactMethod: "email",
        contact: "sales@dairydirect.example",
        deliveryDays: ["tue", "thu", "sat"],
        orderCutoff: "16:00",
        leadTimeDays: 1,
        minOrder: 30,
      }),
      ctx.db.insert("suppliers", {
        storeId,
        name: "Fresh Produce Co",
        contactMethod: "message",
        contact: "+1-555-0100",
        deliveryDays: ["mon", "tue", "wed", "thu", "fri"],
        orderCutoff: "18:00",
        leadTimeDays: 1,
        minOrder: 40,
      }),
    ]);

    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;

    // 5. Products (16 items for a bakery)
    const products = [
      { name: "Sourdough Loaf", sku: "SRD-001", unit: "each", packSize: 1, cost: 2.5, price: 5.0, lowStockBuffer: 10, category: "Bread", supplierId: supFlour },
      { name: "Baguette", sku: "BAG-002", unit: "each", packSize: 1, cost: 1.5, price: 3.5, lowStockBuffer: 15, category: "Bread", supplierId: supFlour },
      { name: "Croissant", sku: "CRO-003", unit: "each", packSize: 12, cost: 0.8, price: 2.5, lowStockBuffer: 24, category: "Pastry", supplierId: supFlour },
      { name: "Chocolate Croissant", sku: "CHO-004", unit: "each", packSize: 12, cost: 1.0, price: 3.0, lowStockBuffer: 24, category: "Pastry", supplierId: supFlour },
      { name: "Wholemeal Loaf", sku: "WHM-005", unit: "each", packSize: 1, cost: 2.0, price: 4.5, lowStockBuffer: 10, category: "Bread", supplierId: supFlour },
      { name: "Milk 2L", sku: "MLK-006", unit: "bottle", packSize: 1, cost: 1.8, price: 3.2, lowStockBuffer: 6, category: "Dairy", supplierId: supDairy },
      { name: "Butter 250g", sku: "BTR-007", unit: "pack", packSize: 1, cost: 3.0, price: 5.5, lowStockBuffer: 8, category: "Dairy", supplierId: supDairy },
      { name: "Eggs (dozen)", sku: "EGG-008", unit: "dozen", packSize: 1, cost: 4.0, price: 7.0, lowStockBuffer: 5, category: "Dairy", supplierId: supDairy },
      { name: "Apples", sku: "APP-009", unit: "kg", packSize: 1, cost: 2.0, price: 4.5, lowStockBuffer: 5, category: "Produce", supplierId: supProduce },
      { name: "Bananas", sku: "BAN-010", unit: "kg", packSize: 1, cost: 1.5, price: 3.0, lowStockBuffer: 10, category: "Produce", supplierId: supProduce },
      { name: "Strawberries", sku: "STR-011", unit: "punnet", packSize: 1, cost: 3.0, price: 6.0, lowStockBuffer: 5, category: "Produce", supplierId: supProduce },
      { name: "Blueberries", sku: "BLU-012", unit: "punnet", packSize: 1, cost: 4.0, price: 8.0, lowStockBuffer: 5, category: "Produce", supplierId: supProduce },
      { name: "Plain Flour 1kg", sku: "FLR-013", unit: "bag", packSize: 1, cost: 1.5, price: 3.0, lowStockBuffer: 10, category: "Baking", supplierId: supFlour },
      { name: "Sugar 1kg", sku: "SUG-014", unit: "bag", packSize: 1, cost: 1.2, price: 2.5, lowStockBuffer: 8, category: "Baking", supplierId: supFlour },
      { name: "Yeast", sku: "YEA-015", unit: "pack", packSize: 1, cost: 2.0, price: 4.0, lowStockBuffer: 5, category: "Baking", supplierId: supFlour },
      { name: "Vanilla Extract", sku: "VAN-016", unit: "bottle", packSize: 1, cost: 8.0, price: 15.0, lowStockBuffer: 3, category: "Baking", supplierId: supFlour },
    ];

    const productIds = [];
    for (const p of products) {
      const id = await ctx.db.insert("products", {
        storeId,
        supplierId: p.supplierId,
        name: p.name,
        sku: p.sku,
        unit: p.unit,
        packSize: p.packSize,
        cost: p.cost,
        price: p.price,
        lowStockBuffer: p.lowStockBuffer,
        category: p.category,
      });
      productIds.push(id);
    }

    // 6. Batches with varied expiry (some expiring soon, some later)
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const batchData = [
      // Product 0: Sourdough Loaf - expires in 2 days (urgent)
      { productId: productIds[0], qty: 20, daysOffset: 2, costPerUnit: 2.5 },
      { productId: productIds[0], qty: 15, daysOffset: 7, costPerUnit: 2.5 },
      // Product 1: Baguette - expires in 1 day (very urgent)
      { productId: productIds[1], qty: 30, daysOffset: 1, costPerUnit: 1.5 },
      { productId: productIds[1], qty: 25, daysOffset: 5, costPerUnit: 1.5 },
      // Product 2: Croissant - expires today (critical)
      { productId: productIds[2], qty: 48, daysOffset: 0, costPerUnit: 0.8 },
      { productId: productIds[2], qty: 36, daysOffset: 3, costPerUnit: 0.8 },
      // Product 6: Butter - expires in 30 days
      { productId: productIds[6], qty: 40, daysOffset: 30, costPerUnit: 3.0 },
      // Product 8: Apples - expires in 4 days
      { productId: productIds[8], qty: 25, daysOffset: 4, costPerUnit: 2.0 },
      // Product 10: Strawberries - expires in 1 day
      { productId: productIds[10], qty: 20, daysOffset: 1, costPerUnit: 3.0 },
      // Product 14: Yeast - expires in 90 days
      { productId: productIds[14], qty: 30, daysOffset: 90, costPerUnit: 2.0 },
    ];

    for (const b of batchData) {
      const expiry = new Date(today.getTime() + b.daysOffset * day);
      await ctx.db.insert("batches", {
        storeId,
        productId: b.productId,
        quantity: b.qty,
        expiryDate: expiry.toISOString(),
        receivedAt: now - 7 * day,
        costPerUnit: b.costPerUnit,
        source: "delivery",
      });
    }

    // 7. Some sales history (past 7 days)
    const saleData = [
      { productId: productIds[0], qty: 5 },
      { productId: productIds[0], qty: 3 },
      { productId: productIds[1], qty: 10 },
      { productId: productIds[2], qty: 20 },
      { productId: productIds[6], qty: 8 },
      { productId: productIds[8], qty: 12 },
      { productId: productIds[10], qty: 15 },
    ];

    for (const s of saleData) {
      const product = await ctx.db.get("products", s.productId);
      await ctx.db.insert("sales", {
        storeId,
        productId: s.productId,
        qty: s.qty,
        price: product!.price,
        soldAt: now - 3 * day,
        source: "manual",
      });
    }

    return null;
  },
});
