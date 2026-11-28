/**
 * Order helpers: short order numbers, grouping by supplier, idempotency.
 * Pure function — no Convex, no browser dependencies.
 */

import type { Order, OrderLine, Product, ReorderSuggestion } from "./types";
import { BusinessError } from "./types";
import { todayIso } from "./date";

/** Generate the next short per-store order number (e.g. #4082). */
export function nextOrderNumber(existingOrders: Order[]): string {
  let next = 4001;
  if (existingOrders.length > 0) {
    const latest = existingOrders.reduce((max, o) => {
      const match = String(o.number).match(/#?(\d+)/);
      const n = match ? parseInt(match[1], 10) : 0;
      return Math.max(max, n);
    }, 0);
    next = latest + 1;
  }
  return `#${next}`;
}

/**
 * Group reorder suggestions by supplier into draft order specifications.
 * Idempotent concept: caller checks if a draft already exists before calling.
 *
 * Returns one draft spec per supplier that has suggestions.
 * Each draft spec includes order lines and an expected delivery date.
 */
export function groupSuggestionsBySupplier({
  suggestions,
  existingOrders,
  suppliers,
  today = todayIso(),
}: {
  suggestions: ReorderSuggestion[];
  existingOrders: Order[];
  suppliers: Map<string, Supplier>;
  today?: IsoDate;
}): Array<{
  supplierId: string | null;
  supplierName: string;
  orderNumber: string;
  lines: Array<{ productId: string; qty: number; unitCost: number }>;
  expectedDate: string; // ISO date
}> {
  const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  const orderNumber = nextOrderNumber(existingOrders);

  const bySupplier = new Map<string | null, typeof suggestions>();
  for (const s of suggestions) {
    const key = s.supplierId ?? null;
    if (!bySupplier.has(key)) {
      bySupplier.set(key, []);
    }
    bySupplier.get(key)!.push(s);
  }

  const result: Array<{
    supplierId: string | null;
    supplierName: string;
    orderNumber: string;
    lines: Array<{ productId: string; qty: number; unitCost: number }>;
    expectedDate: string;
  }> = [];

  for (const [supplierId, items] of bySupplier.entries()) {
    const supplier = supplierId ? suppliers.get(supplierId) : undefined;
    const supplierName = supplier?.name ?? "Unknown supplier";

    // Determine expected delivery date respecting supplier delivery days
    let expectedDate = today;
    if (supplier) {
      const leadTimeDays = supplier.leadTimeDays;
      const deliveryDays = supplier.deliveryDays;

      let candidateDate = new Date(
        new Date(today).getTime() + leadTimeDays * 24 * 60 * 60 * 1000
      );

      if (deliveryDays.length > 0) {
        let daysToAdd = 0;
        while (
          !deliveryDays.includes(
            dayNames[
              new Date(
                candidateDate.getTime() + daysToAdd * 24 * 60 * 60 * 1000
              ).getDay()
            ]
          )
        ) {
          daysToAdd++;
        }
        expectedDate = new Date(
          candidateDate.getTime() + daysToAdd * 24 * 60 * 60 * 1000
        ).toISOString().split("T")[0];
      } else {
        expectedDate = candidateDate.toISOString().split("T")[0];
      }
    }

    // We don't know unit costs from suggestions alone; default 0.
    // Caller fills in actual costs from product data.
    const lines = items.map((s) => ({
      productId: s.productId,
      qty: s.suggestedQty,
      unitCost: 0,
    }));

    result.push({
      supplierId,
      supplierName,
      orderNumber,
      lines,
      expectedDate,
    });
  }

  return result;
}

export type IsoDate = string;
