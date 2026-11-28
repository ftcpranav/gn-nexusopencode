/**
 * Stocktake adjustment logic.
 * Pure function — no Convex, no browser dependencies.
 */

import type { Batch, StocktakeLine, Stocktake } from "./types";
import { BusinessError } from "./types";

/**
 * Set a counted quantity for a product in a stocktake.
 * Returns a stocktake line with the difference computed.
 *
 * `systemQty` is the current total stock for the product (sum of batch quantities).
 */
export function setStocktakeLine(
  stocktakeId: string,
  productId: string,
  countedQty: number,
  systemQty: number
): StocktakeLine {
  if (countedQty < 0) {
    throw new BusinessError("INVALID_QUANTITY", "Counted quantity cannot be negative");
  }

  return {
    id: "", // filled in by store
    stocktakeId,
    productId,
    countedQty,
    systemQty,
    difference: countedQty - systemQty,
  };
}

/**
 * Apply confirmed stocktake adjustments to batches.
 * Returns new batches to insert (positive diff) and batch deductions (negative diff).
 *
 * For positive difference: create new stocktake batches.
 * For negative difference: reduce nearest-expiry batches first (FEFO).
 *
 * Returns:
 *   batchesToInsert: new batch entries (without id) for positive diffs
 *   batchDeductions: { batchId, qty } for negative diffs (FEFO-ordered)
 */
export function applyStocktake(
  lines: Array<{ productId: string; difference: number }>,
  batchesByProduct: Map<string, Batch[]>
): {
  batchesToInsert: Array<Omit<Batch, "id"> & { productId: string }>;
  batchDeductions: Array<{ productId: string; batchId: string; qty: number }>;
} {
  const batchesToInsert: Array<Omit<Batch, "id"> & { productId: string }> = [];
  const batchDeductions: Array<{ productId: string; batchId: string; qty: number }> = [];

  for (const line of lines) {
    if (line.difference > 0) {
      // Create a new batch for the surplus
      batchesToInsert.push({
        productId: line.productId,
        quantity: line.difference,
        expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
          .toISOString()
          .split("T")[0],
        receivedAt: Date.now(),
        costPerUnit: 0,
        source: "stocktake",
      });
    } else if (line.difference < 0) {
      // Reduce nearest-expiry batches first
      const productBatches = batchesByProduct.get(line.productId);
      if (!productBatches) continue;

      const sorted = [...productBatches].filter((b) => b.quantity > 0).sort(
        (a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
      );

      let remaining = Math.abs(line.difference);
      for (const batch of sorted) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, batch.quantity);
        batchDeductions.push({ productId: line.productId, batchId: batch.id, qty: take });
        remaining -= take;
      }
    }
  }

  return { batchesToInsert, batchDeductions };
}

/**
 * Create a new stocktake record (without id — store fills it).
 */
export function createStocktake(): Omit<Stocktake, "id"> {
  return {
    status: "open",
    createdAt: Date.now(),
    confirmedAt: null,
  };
}
