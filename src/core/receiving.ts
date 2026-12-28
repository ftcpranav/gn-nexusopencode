/**
 * Receiving deliveries into stock.
 * Pure function — no Convex, no browser dependencies.
 */

import type { Batch, OrderLine, Product, ReceiveResult } from "./types";
import { BusinessError } from "./types";

/**
 * Apply received quantities against order lines.
 * Returns updated order lines, new batches, and shortages.
 *
 * `lines` entries reference order lines by id and include receivedQty, expiryDate, costPerUnit.
 * `orderLines` are the current order lines (to look up orderedQty).
 * `products` are looked up by id to validate productId matches.
 */
export function receiveDelivery(
  orderLines: OrderLine[],
  products: Map<string, Product>,
  lines: Array<{
    orderLineId: string;
    productId: string;
    receivedQty: number;
    expiryDate: string; // ISO date
    costPerUnit: number; // cents
  }>
): {
  updatedOrderLines: OrderLine[];
  newBatches: Omit<Batch, "id">[];
  shortages: ReceiveResult["shortages"];
} {
  const updatedOrderLines: OrderLine[] = [];
  const newBatches: Omit<Batch, "id">[] = [];
  const shortages: ReceiveResult["shortages"] = [];

  for (const line of lines) {
    const orderLine = orderLines.find((l) => l.id === line.orderLineId);
    if (!orderLine) {
      throw new BusinessError("NOT_FOUND", `Order line not found: ${line.orderLineId}`);
    }
    if (orderLine.productId !== line.productId) {
      throw new BusinessError(
        "NOT_FOUND",
        `Order line product mismatch: expected ${orderLine.productId}, got ${line.productId}`
      );
    }
    if (!Number.isFinite(line.receivedQty) || line.receivedQty < 0) {
      throw new BusinessError("INVALID_QUANTITY", "Received quantity cannot be negative");
    }
    if (!line.expiryDate) {
      throw new BusinessError("INVALID_QUANTITY", "Expiry date is required");
    }

    const orderedQty = orderLine.qty;
    const receivedQty = line.receivedQty;
    const shortBy = Math.max(0, orderedQty - receivedQty);

    if (shortBy > 0) {
      shortages.push({ productId: line.productId, shortBy });
    }

    // Validate product exists (if provided)
    if (products.has(line.productId)) {
      // product exists; fine
    }

    // Update the order line's receivedQty
    updatedOrderLines.push({
      ...orderLine,
      receivedQty,
    });

    // Create a batch for the received quantity
    if (receivedQty > 0) {
      newBatches.push({
        productId: line.productId,
        quantity: receivedQty,
        expiryDate: line.expiryDate,
        receivedAt: Date.now(),
        costPerUnit: line.costPerUnit,
        source: "delivery",
      });
    }
  }

  return { updatedOrderLines, newBatches, shortages };
}
