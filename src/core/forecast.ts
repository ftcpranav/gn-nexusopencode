/**
 * Pure forecasting engine. No external keys, no AI, no Convex.
 *
 * Logic:
 * 1. Calculate velocity from sales history (7d and 30d windows)
 * 2. Use the higher velocity for reordering (conservative = more stock)
 * 3. Calculate days of stock remaining
 * 4. Apply expiry pressure: if batches expire soon, reduce reorder qty
 * 5. Apply lead time: ensure enough stock to cover delivery lead time
 * 6. Round up to pack size and respect minimum order
 *
 * swap point: to replace with a different implementation, implement a function
 * with the same signature as `forecastProduct` and use it instead.
 */

import type {
  Batch,
  Product,
  ReorderSuggestion,
  Supplier,
} from "./types";
import { daysToExpiry, todayIso } from "./date";

/**
 * Generate a reorder suggestion for a single product.
 * Pure function.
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
  today = todayIso(),
}: {
  product: Pick<Product, "name" | "lowStockBuffer">;
  batches: Pick<Batch, "quantity" | "expiryDate">[];
  sales7d: number; // total units sold in last 7 days
  sales30d: number; // total units sold in last 30 days
  leadTimeDays: number;
  minOrder: number;
  packSize: number;
  expiryWarningDays: number;
  today?: IsoDate;
}): ReorderSuggestion {
  const currentStock = batches.reduce((sum, b) => sum + b.quantity, 0);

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
    const dte = daysToExpiry(nearestBatch.expiryDate, today);
    if (dte <= 0) {
      expiryPressure = "high";
      expiryFactor = 0.5; // Don't reorder much if stock is expiring
    } else if (dte <= expiryWarningDays) {
      expiryPressure = "medium";
      expiryFactor = 0.75;
    } else if (dte <= expiryWarningDays * 2) {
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
    productId: "", // placeholder; caller (getReorderSuggestionsPure) overrides
    supplierId: null,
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

export type IsoDate = string;

/**
 * Compute reorder suggestions for all products in a store.
 * Pure function: takes plain arrays, returns suggestions.
 *
 * `products` must include supplierId to look up leadTime/minOrder.
 * `suppliers` is a map from supplier id to supplier.
 * `salesByProduct` is a map from product id to { sales7d, sales30d }.
 */
export function getReorderSuggestionsPure({
  products,
  batchesByProduct,
  salesByProduct,
  suppliers,
  today = todayIso(),
}: {
  products: Array<{
    id: string;
    name: string;
    lowStockBuffer: number;
    supplierId: string | null;
    packSize?: number;
  }>;
  batchesByProduct: Map<string, Pick<Batch, "quantity" | "expiryDate">[]>;
  salesByProduct: Map<string, { sales7d: number; sales30d: number }>;
  suppliers: Map<string, Supplier>;
  today?: IsoDate;
}): ReorderSuggestion[] {
  const suggestions: ReorderSuggestion[] = [];

  for (const product of products) {
    const batches = batchesByProduct.get(product.id) ?? [];
    const sales = salesByProduct.get(product.id) ?? { sales7d: 0, sales30d: 0 };
    const supplier = product.supplierId ? suppliers.get(product.supplierId) : undefined;

    const suggestion = forecastProduct({
      product: { name: product.name, lowStockBuffer: product.lowStockBuffer },
      batches: batches.map((b) => ({ quantity: b.quantity, expiryDate: b.expiryDate })),
      sales7d: sales.sales7d,
      sales30d: sales.sales30d,
      leadTimeDays: supplier?.leadTimeDays ?? 7,
      minOrder: supplier?.minOrder ?? 0,
      packSize: product.packSize || 1,
      expiryWarningDays: 3,
      today,
    });

    suggestions.push({
      ...suggestion,
      productId: product.id,
      supplierId: product.supplierId ?? null,
    });
  }

  // Only return suggestions that need reordering (suggestedQty > 0)
  return suggestions.filter((s) => s.suggestedQty > 0);
}
