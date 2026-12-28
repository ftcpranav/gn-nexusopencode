import { describe, expect, test } from "vitest";
import { deductStockFefo } from "./fefo";
import { forecastProduct, getReorderSuggestionsPure } from "./forecast";
import { nextOrderNumber, groupSuggestionsBySupplier } from "./orders";
import { setStocktakeLine, applyStocktake } from "./stocktake";
import { logWaste } from "./waste";
import { todayIso, addDays, formatDateDisplay, parseDateDisplay, daysToExpiry } from "./date";
import type { Batch, ReorderSuggestion, Supplier } from "./types";
import { formatDeliveryDays } from "./supplier-days";
import {
  formatMoney,
  formatMoneyInput,
  parseMoneyInput,
  parseNonNegativeInt,
  formatDateBySetting,
} from "../lib/format";

describe("Pure core functions", () => {
  test("FEFO: batch1 10 units (3 days), batch2 20 units (10 days), sell 15 → batch1=0, batch2=15", () => {
    const today = todayIso();
    const batches: Batch[] = [
      { id: "b1", productId: "p1", quantity: 10, expiryDate: addDays(today, 3), receivedAt: Date.now(), costPerUnit: 100, source: "delivery" },
      { id: "b2", productId: "p1", quantity: 20, expiryDate: addDays(today, 10), receivedAt: Date.now(), costPerUnit: 100, source: "delivery" },
    ];

    const { batches: newBatches, result } = deductStockFefo(batches, 15);

    expect(result.totalDeducted).toBe(15);
    expect(result.remainingUnfulfilled).toBe(0);

    const b1 = newBatches.find((b) => b.id === "b1");
    const b2 = newBatches.find((b) => b.id === "b2");
    expect(b1?.quantity).toBe(0);
    expect(b2?.quantity).toBe(15);
  });

  test("Selling more than stock is rejected", () => {
    const today = todayIso();
    const batches: Batch[] = [
      { id: "b1", productId: "p1", quantity: 5, expiryDate: addDays(today, 30), receivedAt: Date.now(), costPerUnit: 100, source: "delivery" },
    ];

    expect(() => deductStockFefo(batches, 10)).toThrow("Insufficient stock");
  });

  test("Zero or negative quantity is rejected", () => {
    const today = todayIso();
    const batches: Batch[] = [
      { id: "b1", productId: "p1", quantity: 10, expiryDate: addDays(today, 30), receivedAt: Date.now(), costPerUnit: 100, source: "delivery" },
    ];

    expect(() => deductStockFefo(batches, 0)).toThrow();
    expect(() => deductStockFefo(batches, -1)).toThrow();
  });

  test("Waste reduces batch quantity", () => {
    const batch: Batch = {
      id: "b1", productId: "p1", quantity: 20, expiryDate: addDays(todayIso(), 30),
      receivedAt: Date.now(), costPerUnit: 100, source: "delivery",
    };

    const { batch: updatedBatch, wasteEntry } = logWaste(batch, 5, "Spoilage", 500);

    expect(updatedBatch?.quantity).toBe(15);
    expect(wasteEntry.qty).toBe(5);
    expect(wasteEntry.reason).toBe("Spoilage");
    expect(wasteEntry.dollarValue).toBe(500);
  });

  test("Waste with insufficient batch quantity is rejected", () => {
    const batch: Batch = {
      id: "b1", productId: "p1", quantity: 3, expiryDate: addDays(todayIso(), 30),
      receivedAt: Date.now(), costPerUnit: 100, source: "delivery",
    };

    expect(() => logWaste(batch, 5, "Spoilage", 500)).toThrow("Insufficient");
  });

  test("Stocktake: set line computes difference", () => {
    const line = setStocktakeLine("st-1", "p1", 25, 20);
    expect(line.countedQty).toBe(25);
    expect(line.systemQty).toBe(20);
    expect(line.difference).toBe(5);
  });

  test("Stocktake: apply positive difference creates new batch", () => {
    const { batchesToInsert, batchDeductions } = applyStocktake(
      [{ productId: "p1", difference: 5 }],
      new Map()
    );

    expect(batchesToInsert.length).toBe(1);
    expect(batchesToInsert[0].quantity).toBe(5);
    expect(batchDeductions.length).toBe(0);
  });

  test("Stocktake: apply negative difference deducts from nearest-expiry batch", () => {
    const today = todayIso();
    const batches = new Map<string, Batch[]>([
      [
        "p1",
        [
          { id: "b1", productId: "p1", quantity: 10, expiryDate: addDays(today, 1), receivedAt: Date.now(), costPerUnit: 100, source: "delivery" },
          { id: "b2", productId: "p1", quantity: 10, expiryDate: addDays(today, 10), receivedAt: Date.now(), costPerUnit: 100, source: "delivery" },
        ],
      ],
    ]);

    const { batchDeductions } = applyStocktake(
      [{ productId: "p1", difference: -8 }],
      batches
    );

    expect(batchDeductions.length).toBe(1);
    expect(batchDeductions[0].batchId).toBe("b1"); // nearest expiry first
    expect(batchDeductions[0].qty).toBe(8);
  });

  test("Forecast: healthy stock with no sales → no reorder", () => {
    const product = { id: "p1", name: "Yeast", lowStockBuffer: 5 };
    const batches = [
      { quantity: 1000, expiryDate: addDays(todayIso(), 365) },
    ];

    const suggestion = forecastProduct({
      product,
      batches,
      sales7d: 0,
      sales30d: 0,
      leadTimeDays: 7,
      minOrder: 0,
      packSize: 1,
      expiryWarningDays: 3,
    });

    expect(suggestion.suggestedQty).toBe(0);
    expect(suggestion.reason).toContain("healthy");
  });

  test("Forecast: low stock triggers reorder", () => {
    const product = { id: "p1", name: "Bread", lowStockBuffer: 10 };
    const batches = [
      { quantity: 2, expiryDate: addDays(todayIso(), 30) },
    ];

    const suggestion = forecastProduct({
      product,
      batches,
      sales7d: 35, // 5/day
      sales30d: 150, // 5/day
      leadTimeDays: 2,
      minOrder: 0,
      packSize: 1,
      expiryWarningDays: 3,
    });

    expect(suggestion.suggestedQty).toBeGreaterThan(0);
  });

  test("Forecast: expiry pressure reduces suggested qty", () => {
    const product = { id: "p1", name: "Croissant", lowStockBuffer: 5 };
    const batches = [
      { quantity: 10, expiryDate: todayIso() }, // expires today
    ];

    const suggestion = forecastProduct({
      product,
      batches,
      sales7d: 0,
      sales30d: 0,
      leadTimeDays: 2,
      minOrder: 0,
      packSize: 1,
      expiryWarningDays: 3,
    });

    expect(suggestion.expiryPressure).toBe("high");
  });

  test("getReorderSuggestionsPure: filters out healthy stock", () => {
    const products = [
      { id: "p1", name: "Yeast", lowStockBuffer: 5, supplierId: null },
      { id: "p2", name: "Bread", lowStockBuffer: 10, supplierId: null },
    ];

    const batchesByProduct = new Map([
      ["p1", [{ quantity: 1000, expiryDate: addDays(todayIso(), 365) }]],
      ["p2", [{ quantity: 2, expiryDate: addDays(todayIso(), 30) }]],
    ]);

    const salesByProduct = new Map<string, { sales7d: number; sales30d: number }>([
      ["p1", { sales7d: 0, sales30d: 0 }],
      ["p2", { sales7d: 35, sales30d: 150 }],
    ]);

    const suggestions = getReorderSuggestionsPure({
      products,
      batchesByProduct,
      salesByProduct,
      suppliers: new Map(),
    });

    // Only p2 (Bread) should need reordering
    expect(suggestions.length).toBe(1);
    expect(suggestions[0].productId).toBe("p2");
  });

  test("nextOrderNumber: sequential numbering", () => {
    const orders = [
      { id: "o1", number: "#4082" },
      { id: "o2", number: "#4083" },
    ];
    expect(nextOrderNumber(orders)).toBe("#4084");

    expect(nextOrderNumber([])).toBe("#4001");
  });

  test("Date: format DD/MM/YYYY", () => {
    expect(formatDateDisplay("2026-11-28")).toBe("28/11/2026");
    expect(formatDateDisplay("2026-01-05")).toBe("05/01/2026");
  });

  test("Date: parse DD/MM/YYYY", () => {
    expect(parseDateDisplay("28/11/2026")).toBe("2026-11-28");
    expect(parseDateDisplay("05/01/2026")).toBe("2026-01-05");
    expect(parseDateDisplay("invalid")).toBeNull();
  });

  test("Date: daysToExpiry", () => {
    expect(daysToExpiry("2026-12-03", "2026-11-28")).toBe(5);
    expect(daysToExpiry("2026-11-28", "2026-11-28")).toBe(0);
    expect(daysToExpiry("2026-11-27", "2026-11-28")).toBe(-1);
  });

  test("groupSuggestionsBySupplier: groups by supplier", () => {
    const suggestions: ReorderSuggestion[] = [
      { productId: "p1", productName: "Bread", suggestedQty: 10, supplierId: "s1", currentStock: 2, velocity7d: 1, velocity30d: 1, daysOfStock: 2, expiryPressure: "none", reason: "test" },
      { productId: "p2", productName: "Milk", suggestedQty: 5, supplierId: "s2", currentStock: 1, velocity7d: 1, velocity30d: 1, daysOfStock: 1, expiryPressure: "none", reason: "test" },
      { productId: "p3", productName: "Butter", suggestedQty: 8, supplierId: "s1", currentStock: 0, velocity7d: 1, velocity30d: 1, daysOfStock: 0, expiryPressure: "none", reason: "test" },
    ];

    const suppliers = new Map<string, Supplier>([
      ["s1", { id: "s1", name: "Flour & Co", contactMethod: "email", contact: "x", deliveryDays: ["mon"], orderCutoff: "17:00", leadTimeDays: 2, minOrder: 0 }],
      ["s2", { id: "s2", name: "Dairy", contactMethod: "email", contact: "y", deliveryDays: ["tue"], orderCutoff: "16:00", leadTimeDays: 1, minOrder: 0 }],
    ]);

    const result = groupSuggestionsBySupplier({
      suggestions,
      existingOrders: [],
      suppliers,
    });

    expect(result.length).toBe(2);
    const s1 = result.find((r) => r.supplierId === "s1");
    const s2 = result.find((r) => r.supplierId === "s2");
    expect(s1?.lines.length).toBe(2); // Bread + Butter
    expect(s2?.lines.length).toBe(1); // Milk
  });

  test("formatMoney and parseMoneyInput round-trip integer cents", () => {
    expect(formatMoney(0)).toBe("$0.00");
    expect(formatMoney(1234)).toBe("$12.34");
    expect(formatMoney(-50)).toBe("-$0.50");
    expect(formatMoneyInput(1234)).toBe("12.34");
    expect(parseMoneyInput("12.34")).toBe(1234);
    expect(parseMoneyInput("12.3")).toBe(1230);
    expect(parseMoneyInput("12")).toBe(1200);
    expect(parseMoneyInput("12.345")).toBeNull();
    expect(parseMoneyInput("-1")).toBeNull();
    expect(parseMoneyInput("abc")).toBeNull();
    expect(parseNonNegativeInt("0")).toBe(0);
    expect(parseNonNegativeInt("7")).toBe(7);
    expect(parseNonNegativeInt("-2")).toBeNull();
    expect(parseNonNegativeInt("1.5")).toBeNull();
  });

  test("formatDateBySetting respects the store date format", () => {
    expect(formatDateBySetting("2026-11-28", "DD/MM/YYYY")).toBe("28/11/2026");
    expect(formatDateBySetting("2026-11-28", "MM/DD/YYYY")).toBe("11/28/2026");
    expect(formatDateBySetting("2026-11-28", "YYYY-MM-DD")).toBe("2026-11-28");
    expect(formatDateBySetting("", "DD/MM/YYYY")).toBe("—");
  });

  test("formatDeliveryDays orders known days and handles empty", () => {
    expect(formatDeliveryDays(["fri", "mon", "wed"])).toBe("Mon, Wed, Fri");
    expect(formatDeliveryDays([])).toBe("No delivery days");
  });
});
