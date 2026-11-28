/**
 * Waste / spoilage logging.
 * Pure function — no Convex, no browser dependencies.
 */

import type { Batch, WasteLog } from "./types";
import { BusinessError } from "./types";

/**
 * Log waste against a specific batch.
 * Returns the updated batch and a waste log entry (without id — store fills it).
 *
 * Throws BusinessError("INVALID_QUANTITY") if qty <= 0.
 * Throws BusinessError("INSUFFICIENT_STOCK") if batch quantity < qty.
 */
export function logWaste(
  batch: Batch | null,
  qty: number,
  reason: string,
  dollarValue: number // cents
): { batch: Batch | null; wasteEntry: Omit<WasteLog, "id"> } {
  if (qty <= 0) {
    throw new BusinessError("INVALID_QUANTITY", "Quantity must be positive");
  }

  let updatedBatch: Batch | null = null;

  if (batch) {
    if (batch.quantity < qty) {
      throw new BusinessError(
        "INSUFFICIENT_STOCK",
        `Insufficient batch quantity for waste: have ${batch.quantity}, need ${qty}`
      );
    }
    updatedBatch = { ...batch, quantity: batch.quantity - qty };
  }

  return {
    batch: updatedBatch,
    wasteEntry: {
      productId: batch?.productId ?? "",
      batchId: batch?.id ?? null,
      qty,
      reason,
      dollarValue,
      createdAt: Date.now(),
    },
  };
}
