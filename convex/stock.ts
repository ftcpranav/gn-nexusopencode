import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireStoreMember } from "./helpers";

/**
 * deductStockFefo: Depletes nearest-expiry batches first across batches.
 * Rejects if insufficient stock. Records a sale. Atomic (Convex transaction).
 */
export const deductStockFefo = mutation({
  args: {
    storeId: v.id("stores"),
    productId: v.id("products"),
    qty: v.number(),
    price: v.number(),
    source: v.union(v.literal("manual"), v.literal("square")),
    externalId: v.optional(v.string()),
  },
  returns: v.object({
    saleId: v.id("sales"),
    totalDeducted: v.number(),
  }),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    // Idempotency: reject duplicate externalId
    if (args.externalId) {
      const existing = await ctx.db
        .query("sales")
        .withIndex("by_external_id", (q) => q.eq("externalId", args.externalId))
        .first();
      if (existing) {
        throw new Error("Duplicate externalId: sale already recorded");
      }
    }

    if (args.qty <= 0) {
      throw new Error("Quantity must be positive");
    }

    // Fetch batches for this product, sorted by expiry date (FEFO)
    const batches = await ctx.db
      .query("batches")
      .withIndex("by_product_and_expiry", (q) =>
        q.eq("productId", args.productId)
      )
      .order("asc")
      .filter((q) => q.gt(q.field("quantity"), 0))
      .collect();

    let remaining = args.qty;
    const deductions: { batchId: any; qty: number }[] = [];

    for (const batch of batches) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, batch.quantity);
      deductions.push({ batchId: batch._id, qty: take });
      remaining -= take;
    }

    if (remaining > 0) {
      throw new Error("Insufficient stock");
    }

    // Apply deductions and record sale atomically
    const soldAt = Date.now();
    const saleId = await ctx.db.insert("sales", {
      storeId: args.storeId,
      productId: args.productId,
      qty: args.qty,
      price: args.price,
      soldAt,
      source: args.source,
      externalId: args.externalId,
    });

    // Subtract from batches (read-modify-write within transaction)
    for (const d of deductions) {
      const batch = await ctx.db.get(d.batchId);
      if (!batch) throw new Error("Batch not found");
      await ctx.db.patch(d.batchId, {
        quantity: ((batch as any).quantity as number) - d.qty,
      });
    }

    return { saleId, totalDeducted: args.qty };
  },
});

/**
 * receiveDelivery: Creates batches from confirmed order lines,
 * updates order lines and status, flags shortages.
 */
export const receiveDelivery = mutation({
  args: {
    storeId: v.id("stores"),
    orderId: v.id("orders"),
    lines: v.array(
      v.object({
        orderLineId: v.id("orderLines"),
        productId: v.id("products"),
        receivedQty: v.number(),
        expiryDate: v.string(), // ISO date string
        costPerUnit: v.number(),
      })
    ),
  },
  returns: v.object({
    orderId: v.id("orders"),
    shortages: v.array(v.object({ productId: v.id("products"), shortBy: v.number() })),
  }),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    const order = await ctx.db.get(args.orderId);
    if (!order) throw new Error("Order not found");
    if ((order as any).storeId !== args.storeId) {
      throw new Error("Order does not belong to this store");
    }
    if ((order as any).status !== "sent") {
      throw new Error("Order is not sent");
    }
    if (args.lines.length === 0) {
      throw new Error("No delivery lines provided");
    }

    const orderLines = await ctx.db
      .query("orderLines")
      .withIndex("by_order", (q) => q.eq("orderId", args.orderId))
      .collect();
    const providedLineIds = new Set(args.lines.map((l) => l.orderLineId as string));
    for (const orderLine of orderLines) {
      if (!providedLineIds.has(orderLine._id as string)) {
        throw new Error("All order lines must be included when receiving a delivery");
      }
    }

    const shortages: { productId: any; shortBy: number }[] = [];

    for (const line of args.lines) {
      const orderLine = await ctx.db.get(line.orderLineId);
      if (!orderLine) throw new Error("Order line not found");
      if ((orderLine as any).orderId !== args.orderId) {
        throw new Error("Order line does not belong to this order");
      }
      if ((orderLine as any).productId !== line.productId) {
        throw new Error("Product does not match order line");
      }
      if (!Number.isFinite(line.receivedQty) || line.receivedQty < 0) {
        throw new Error("Received quantity cannot be negative");
      }
      if (!line.expiryDate) {
        throw new Error("Expiry date is required");
      }

      const orderedQty = (orderLine as any).qty as number;
      const receivedQty = line.receivedQty;
      const shortBy = Math.max(0, orderedQty - receivedQty);

      if (shortBy > 0) {
        shortages.push({ productId: line.productId, shortBy });
      }

      // Create batch for received quantity
      if (receivedQty > 0) {
        await ctx.db.insert("batches", {
          storeId: args.storeId,
          productId: line.productId,
          quantity: receivedQty,
          expiryDate: line.expiryDate,
          receivedAt: Date.now(),
          costPerUnit: line.costPerUnit,
          source: "delivery",
        });
      }

      // Update order line receivedQty
      await ctx.db.patch(line.orderLineId, {
        receivedQty: receivedQty,
      });
    }

    // Mark the order received (shortages are recorded on the lines)
    await ctx.db.patch(args.orderId, {
      status: "received",
    });

    return { orderId: args.orderId, shortages };
  },
});

/**
 * logWaste: Reduces the batch, stores the dollar value.
 */
export const logWaste = mutation({
  args: {
    storeId: v.id("stores"),
    productId: v.id("products"),
    batchId: v.optional(v.id("batches")),
    qty: v.number(),
    reason: v.string(),
    dollarValue: v.number(),
  },
  returns: v.id("wasteLogs"),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    if (args.qty <= 0) {
      throw new Error("Quantity must be positive");
    }

    // If batch specified, reduce it
    if (args.batchId) {
      const batch = await ctx.db.get(args.batchId);
      if (!batch) throw new Error("Batch not found");
      if ((batch as any).quantity < args.qty) {
        throw new Error("Insufficient batch quantity for waste");
      }
      await ctx.db.patch(args.batchId, {
        quantity: ((batch as any).quantity as number) - args.qty,
      });
    }

    const wasteDoc: Record<string, unknown> = {
      storeId: args.storeId,
      productId: args.productId,
      qty: args.qty,
      reason: args.reason,
      dollarValue: args.dollarValue,
      createdAt: Date.now(),
    };
    if (args.batchId) wasteDoc.batchId = args.batchId;
    const wasteId = await ctx.db.insert("wasteLogs", wasteDoc as any);

    return wasteId;
  },
});

/**
 * Stocktake queries and mutations
 */
export const openStocktake = mutation({
  args: {
    storeId: v.id("stores"),
  },
  returns: v.id("stocktakes"),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    return await ctx.db.insert("stocktakes", {
      storeId: args.storeId,
      status: "open",
      createdAt: Date.now(),
    });
  },
});

export const setStocktakeLine = mutation({
  args: {
    stocktakeId: v.id("stocktakes"),
    productId: v.id("products"),
    countedQty: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    // Verify stocktake belongs to store and check membership
    const stocktake = await ctx.db.get(args.stocktakeId);
    if (!stocktake) throw new Error("Stocktake not found");
    if ((stocktake as any).status !== "open") {
      throw new Error("Stocktake already confirmed");
    }
    await requireStoreMember(ctx, (stocktake as any).storeId);
    if (!Number.isFinite(args.countedQty) || args.countedQty < 0) {
      throw new Error("Counted quantity cannot be negative");
    }

    const product = await ctx.db.get(args.productId);
    if (!product || (product as any).storeId !== (stocktake as any).storeId) {
      throw new Error("Product not found");
    }

    // Get current system qty for this product
    const batches = await ctx.db
      .query("batches")
      .withIndex("by_product", (q) => q.eq("productId", args.productId))
      .collect();
    const systemQty = batches.reduce(
      (sum: number, b: any) => sum + (b.quantity as number),
      0
    );

    const existingLine = await ctx.db
      .query("stocktakeLines")
      .withIndex("by_stocktake", (q) => q.eq("stocktakeId", args.stocktakeId))
      .filter((q) => q.eq(q.field("productId"), args.productId))
      .first();

    if (existingLine) {
      await ctx.db.patch(existingLine._id, {
        countedQty: args.countedQty,
        systemQty,
        difference: args.countedQty - systemQty,
      });
    } else {
      await ctx.db.insert("stocktakeLines", {
        stocktakeId: args.stocktakeId,
        productId: args.productId,
        countedQty: args.countedQty,
        systemQty,
        difference: args.countedQty - systemQty,
      });
    }
    return null;
  },
});

export const listStocktakeLines = query({
  args: {
    stocktakeId: v.id("stocktakes"),
  },
  returns: v.array(
    v.object({
      id: v.id("stocktakeLines"),
      stocktakeId: v.id("stocktakes"),
      productId: v.id("products"),
      countedQty: v.number(),
      systemQty: v.number(),
      difference: v.number(),
    })
  ),
  handler: async (ctx, args) => {
    const stocktake = await ctx.db.get(args.stocktakeId);
    if (!stocktake) throw new Error("Stocktake not found");
    await requireStoreMember(ctx, (stocktake as any).storeId);

    const lines = await ctx.db
      .query("stocktakeLines")
      .withIndex("by_stocktake", (q) => q.eq("stocktakeId", args.stocktakeId))
      .collect();
    return lines.map((line: any) => ({
      id: line._id,
      stocktakeId: args.stocktakeId,
      productId: line.productId,
      countedQty: line.countedQty,
      systemQty: line.systemQty,
      difference: line.difference,
    }));
  },
});

export const confirmStocktake = mutation({
  args: {
    storeId: v.id("stores"),
    stocktakeId: v.id("stocktakes"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    const stocktake = await ctx.db.get(args.stocktakeId);
    if (!stocktake) throw new Error("Stocktake not found");
    if ((stocktake as any).storeId !== args.storeId) {
      throw new Error("Stocktake does not belong to this store");
    }
    if ((stocktake as any).status !== "open") {
      throw new Error("Stocktake already confirmed");
    }

    const lines = await ctx.db
      .query("stocktakeLines")
      .withIndex("by_stocktake", (q) => q.eq("stocktakeId", args.stocktakeId))
      .collect();

    for (const line of lines) {
      // Apply adjustment: create a batch for positive diff, or reduce for negative
      if ((line as any).difference > 0) {
        await ctx.db.insert("batches", {
          storeId: args.storeId,
          productId: (line as any).productId,
          quantity: (line as any).difference as number,
          expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
          receivedAt: Date.now(),
          costPerUnit: 0,
          source: "stocktake",
        });
      } else if ((line as any).difference < 0) {
        // Reduce nearest-expiry batches first
        const batches = await ctx.db
          .query("batches")
          .withIndex("by_product_and_expiry", (q) =>
            q.eq("productId", (line as any).productId)
          )
          .order("asc")
          .filter((q) => q.gt(q.field("quantity"), 0))
          .collect();

        let remaining = Math.abs((line as any).difference as number);
        for (const batch of batches) {
          if (remaining <= 0) break;
          const take = Math.min(remaining, (batch.quantity as number));
          await ctx.db.patch(batch._id, {
            quantity: (batch.quantity as number) - take,
          });
          remaining -= take;
        }
      }
    }

    await ctx.db.patch(args.stocktakeId, {
      status: "confirmed",
      confirmedAt: Date.now(),
    });
  },
});

/**
 * Query: current stock per product (sum of batch quantities)
 */
export const getStockByProduct = query({
  args: {
    storeId: v.id("stores"),
    productId: v.id("products"),
  },
  returns: v.number(),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    const batches = await ctx.db
      .query("batches")
      .withIndex("by_product", (q) => q.eq("productId", args.productId))
      .collect();
    return batches.reduce(
      (sum: number, b: any) => sum + (b.quantity as number),
      0
    );
  },
});

/**
 * Mutation: record a sale manually (scan or tap a product, quantity).
 * Calls deductStockFefo internally.
 */
export const recordSale = mutation({
  args: {
    storeId: v.id("stores"),
    productId: v.id("products"),
    qty: v.number(),
    price: v.number(),
    source: v.optional(v.union(v.literal("manual"), v.literal("square"))),
    externalId: v.optional(v.string()),
  },
  returns: v.id("sales"),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    // Idempotency: reject duplicate externalId
    if (args.externalId) {
      const existing = await ctx.db
        .query("sales")
        .withIndex("by_external_id", (q) => q.eq("externalId", args.externalId))
        .first();
      if (existing) {
        throw new Error("Duplicate externalId: sale already recorded");
      }
    }

    if (args.qty <= 0) {
      throw new Error("Quantity must be positive");
    }

    const product = await ctx.db.get(args.productId);
    if (!product || (product as any).storeId !== args.storeId) {
      throw new Error("Product not found");
    }

    // Fetch batches for this product, sorted by expiry date (FEFO)
    const batches = await ctx.db
      .query("batches")
      .withIndex("by_product_and_expiry", (q) =>
        q.eq("productId", args.productId)
      )
      .order("asc")
      .filter((q) => q.gt(q.field("quantity"), 0))
      .collect();

    let remaining = args.qty;
    const deductions: { batchId: any; qty: number }[] = [];

    for (const batch of batches) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, (batch.quantity as number));
      deductions.push({ batchId: batch._id, qty: take });
      remaining -= take;
    }

    if (remaining > 0) {
      throw new Error("Insufficient stock");
    }

    // Record the sale
    const soldAt = Date.now();
    const saleId = await ctx.db.insert("sales", {
      storeId: args.storeId,
      productId: args.productId,
      qty: args.qty,
      price: args.price,
      soldAt,
      source: args.source ?? "manual",
      externalId: args.externalId,
    });

    // Subtract from batches (read-modify-write within transaction)
    for (const d of deductions) {
      const batch = await ctx.db.get(d.batchId);
      if (!batch) throw new Error("Batch not found");
      await ctx.db.patch(d.batchId, {
        quantity: ((batch as any).quantity as number) - d.qty,
      });
    }

    return saleId;
  },
});

/**
 * Query: list waste logs for a store.
 */
export const listWasteLogs = query({
  args: {
    storeId: v.id("stores"),
  },
  returns: v.array(
    v.object({
      id: v.id("wasteLogs"),
      productId: v.id("products"),
      batchId: v.optional(v.id("batches")),
      qty: v.number(),
      reason: v.string(),
      dollarValue: v.number(),
      createdAt: v.number(),
    })
  ),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    const logs = await ctx.db
      .query("wasteLogs")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .order("desc")
      .collect();
    return logs.map((w: any) => ({
      id: w._id,
      productId: w.productId,
      batchId: w.batchId,
      qty: w.qty,
      reason: w.reason,
      dollarValue: w.dollarValue,
      createdAt: w.createdAt,
    }));
  },
});

/**
 * Query: list stocktakes for a store, newest first.
 */
export const listStocktakes = query({
  args: {
    storeId: v.id("stores"),
  },
  returns: v.array(
    v.object({
      id: v.id("stocktakes"),
      status: v.union(v.literal("open"), v.literal("confirmed")),
      createdAt: v.number(),
      confirmedAt: v.union(v.number(), v.null()),
    })
  ),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    const stocktakes = await ctx.db
      .query("stocktakes")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .collect();
    return stocktakes
      .map((s: any) => ({
        id: s._id,
        status: s.status as "open" | "confirmed",
        createdAt: s.createdAt,
        confirmedAt: s.confirmedAt ?? null,
      }))
      .sort((a: any, b: any) => b.createdAt - a.createdAt);
  },
});
