import { query } from "./_generated/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { requireStoreMember } from "./helpers";

/**
 * Reorder suggestion for a single product.
 */
export type ReorderSuggestion = {
  productId: Id<"products">;
  supplierId: Id<"suppliers"> | null;
  productName: string;
  currentStock: number;
  velocity7d: number; // units per day (7-day average)
  velocity30d: number; // units per day (30-day average)
  daysOfStock: number; // how many days current stock lasts at current velocity
  expiryPressure: "none" | "low" | "medium" | "high";
  suggestedQty: number; // recommended order quantity
  reason: string; // plain-English explanation
};

/** Result of forecastProduct before store-level ids are attached. */
export type ForecastResult = Omit<ReorderSuggestion, "productId" | "supplierId">;

/**
 * Pure forecasting engine. No external keys, no AI.
 * Ported from the legacy rule-based engine.
 *
 * Logic:
 * 1. Calculate velocity from sales history (7d and 30d windows)
 * 2. Use the more conservative (lower) velocity for safety stock
 * 3. Calculate days of stock remaining
 * 4. Apply expiry pressure: if batches expire soon, reduce reorder qty
 * 5. Apply lead time: ensure enough stock to cover delivery lead time
 * 6. Round up to pack size and respect minimum order
 */
export function forecastProduct({
  product,
  batches,
  sales7d,
  sales30d,
  leadTimeDays,
  minOrder,
  packSize,
  expiryWarningDays,
  today,
}: {
  product: { name: string; lowStockBuffer: number };
  batches: Array<{ quantity: number; expiryDate: string }>;
  sales7d: number; // total units sold in last 7 days
  sales30d: number; // total units sold in last 30 days
  leadTimeDays: number;
  minOrder: number;
  packSize: number;
  expiryWarningDays: number;
  today: Date;
}): ForecastResult {
  const currentStock = batches.reduce(
    (sum, b) => sum + b.quantity,
    0
  );

  const velocity7d = sales7d / 7;
  const velocity30d = sales30d / 30;

  // Use the higher velocity for reordering (conservative = more stock)
  const velocity = Math.max(velocity7d, velocity30d);

  // Days of stock at current velocity
  const daysOfStock = velocity > 0 ? currentStock / velocity : Infinity;

  // Expiry pressure: check nearest expiry
  const sortedBatches = [...batches].sort(
    (a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
  );
  const nearestBatch = sortedBatches[0];
  let expiryPressure: "none" | "low" | "medium" | "high" = "none";
  let expiryFactor = 1;

  if (nearestBatch) {
    const daysToExpiry =
      (new Date(nearestBatch.expiryDate).getTime() - today.getTime()) /
      (24 * 60 * 60 * 1000);
    if (daysToExpiry <= 0) {
      expiryPressure = "high";
      expiryFactor = 0.5; // Don't reorder much if stock is expiring
    } else if (daysToExpiry <= expiryWarningDays) {
      expiryPressure = "medium";
      expiryFactor = 0.75;
    } else if (daysToExpiry <= expiryWarningDays * 2) {
      expiryPressure = "low";
      expiryFactor = 0.9;
    }
  }

  // Suggested qty: cover lead time + low stock buffer, minus current stock
  const leadTimeDemand = velocity * leadTimeDays;
  const safetyStock = product.lowStockBuffer;
  const targetStock = leadTimeDemand + safetyStock;
  let suggestedQty = Math.max(0, targetStock - currentStock) * expiryFactor;

  // Round up to pack size
  if (packSize > 0) {
    suggestedQty = Math.ceil(suggestedQty / packSize) * packSize;
  }

  // Respect minimum order
  if (suggestedQty > 0 && suggestedQty < minOrder) {
    suggestedQty = minOrder;
  }

  // Build reason
  let reason: string;
  if (currentStock <= product.lowStockBuffer) {
    reason = `Below low-stock buffer (${product.lowStockBuffer})`;
  } else if (daysOfStock <= leadTimeDays) {
    reason = `Only ${Math.floor(daysOfStock)} days of stock, lead time is ${leadTimeDays} days`;
  } else if (expiryPressure !== "none") {
    reason = `Expiry pressure: ${expiryPressure}`;
  } else {
    reason = "Stock level is healthy";
  }

  return {
    productName: product.name,
    currentStock,
    velocity7d,
    velocity30d,
    daysOfStock: isFinite(daysOfStock) ? daysOfStock : 999,
    expiryPressure,
    suggestedQty: Math.round(suggestedQty),
    reason,
  };
}

/**
 * getReorderSuggestions: Returns reorder suggestions per product for a store.
 * This is the single entry point for forecasting. All intelligence comes from
 * the local rule-based engine above — no external keys, no AI.
 */
export const getReorderSuggestions = query({
  args: {
    storeId: v.id("stores"),
  },
  returns: v.array(
    v.object({
      productId: v.id("products"),
      supplierId: v.union(v.id("suppliers"), v.null()),
      productName: v.string(),
      currentStock: v.number(),
      velocity7d: v.number(),
      velocity30d: v.number(),
      daysOfStock: v.number(),
      expiryPressure: v.string(),
      suggestedQty: v.number(),
      reason: v.string(),
    })
  ),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    const today = new Date();
    const thirtyDaysAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);

    const products = await ctx.db
      .query("products")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .collect();

    const suggestions: ReorderSuggestion[] = [];

    for (const product of products) {
      const productAny = product as any;

      // Get batches
      const batches = await ctx.db
        .query("batches")
        .withIndex("by_product", (q) => q.eq("productId", product._id))
        .collect();

      // Get sales in 7d and 30d windows
      const sales7dResult = await ctx.db
        .query("sales")
        .withIndex("by_product", (q) => q.eq("productId", product._id))
        .filter((q) =>
          q.gte(q.field("soldAt"), sevenDaysAgo.getTime())
        )
        .collect();
      const sales7d = sales7dResult.reduce(
        (sum: number, s: any) => sum + (s.qty as number),
        0
      );

      const sales30dResult = await ctx.db
        .query("sales")
        .withIndex("by_product", (q) => q.eq("productId", product._id))
        .filter((q) =>
          q.gte(q.field("soldAt"), thirtyDaysAgo.getTime())
        )
        .collect();
      const sales30d = sales30dResult.reduce(
        (sum: number, s: any) => sum + (s.qty as number),
        0
      );

      // Get supplier for lead time, min order, pack size
      const supplier =
        productAny.supplierId &&
        (await ctx.db.get(productAny.supplierId));

      const leadTimeDays = supplier
        ? (supplier as any).leadTimeDays
        : 7;
      const minOrder = supplier ? (supplier as any).minOrder : 0;
      const packSize = productAny.packSize || 1;

      const suggestion = forecastProduct({
        product: { name: productAny.name, lowStockBuffer: productAny.lowStockBuffer },
        batches: batches.map((b: any) => ({
          quantity: b.quantity,
          expiryDate: b.expiryDate,
        })),
        sales7d,
        sales30d,
        leadTimeDays,
        minOrder,
        packSize,
        expiryWarningDays: 3,
        today,
      });

      suggestions.push({
        productId: product._id,
        supplierId: productAny.supplierId ?? null,
        productName: suggestion.productName,
        currentStock: suggestion.currentStock,
        velocity7d: suggestion.velocity7d,
        velocity30d: suggestion.velocity30d,
        daysOfStock: suggestion.daysOfStock,
        expiryPressure: suggestion.expiryPressure,
        suggestedQty: suggestion.suggestedQty,
        reason: suggestion.reason,
      });
    }

    // Only return suggestions that need reordering (suggestedQty > 0)
    return suggestions.filter((s) => s.suggestedQty > 0);
  },
});

/**
 * Swap point for alternative forecasting implementations.
 *
 * To replace the local rule-based engine with a different implementation
 * (e.g. a future ML-based forecaster), implement a function with the same
 * signature as `getReorderSuggestions` and swap it in here. No changes to
 * callers are required.
 *
 * Current implementation: local rule-based engine only — no external keys,
 * no AI, no LLM.
 */
export const forecastingEngine = {
  forecastProduct,
  getReorderSuggestions,
};
