/**
 * FEFO (First Expiry, First Out) stock deduction.
 * Pure function — no Convex, no browser dependencies.
 *
 * Depletes nearest-expiry batches first. Rejects if insufficient stock.
 * Returns the deductions and any unfulfilled remainder.
 */

import type { Batch, FefoResult } from "./types";
import { BusinessError } from "./types";

/**
 * Deduct `qty` units from `batches`, nearest-expiry first.
 * Returns a new array of batches with updated quantities plus a FefoResult.
 *
 * Throws BusinessError("INSUFFICIENT_STOCK") if total available < qty.
 * Throws BusinessError("INVALID_QUANTITY") if qty <= 0.
 */
export function deductStockFefo(
  batches: Batch[],
  qty: number
): { batches: Batch[]; result: FefoResult } {
  if (qty <= 0) {
    throw new BusinessError("INVALID_QUANTITY", "Quantity must be positive");
  }

  // Sort by expiry date ascending (FEFO)
  const sorted = [...batches].sort(
    (a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
  );

  let remaining = qty;
  const deductions: { batchId: string; qty: number }[] = [];

  for (const batch of sorted) {
    if (remaining <= 0) break;
    if (batch.quantity <= 0) continue;
    const take = Math.min(remaining, batch.quantity);
    deductions.push({ batchId: batch.id, qty: take });
    remaining -= take;
  }

  if (remaining > 0) {
    throw new BusinessError(
      "INSUFFICIENT_STOCK",
      `Insufficient stock: requested ${qty}, only ${qty - remaining} available`
    );
  }

  // Apply deductions to produce new batch array
  const deductionMap = new Map(deductions.map((d) => [d.batchId, d]));
  const newBatches = batches.map((b) => {
    const d = deductionMap.get(b.id);
    if (d) {
      return { ...b, quantity: b.quantity - d.qty };
    }
    return b;
  });

  return {
    batches: newBatches,
    result: {
      saleId: "", // filled in by the store implementation
      totalDeducted: qty,
      deductions,
      remainingUnfulfilled: 0,
    },
  };
}
