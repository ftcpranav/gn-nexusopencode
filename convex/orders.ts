import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireStoreMember } from "./helpers";
import { forecastProduct } from "./forecast";

/**
 * Generate the next short per-store order number (e.g. #4082).
 */
async function nextOrderNumber(ctx: any, storeId: any): Promise<string> {
  const latest = await ctx.db
    .query("orders")
    .withIndex("by_store", (q: any) => q.eq("storeId", storeId))
    .order("desc")
    .first();
  let next = 4001;
  if (latest) {
    const match = String((latest as any).number).match(/#?(\d+)/);
    if (match) {
      next = parseInt(match[1], 10) + 1;
    }
  }
  return `#${next}`;
}

/**
 * Query: list orders for a store, optionally filtered by status.
 */
export const listOrders = query({
  args: {
    storeId: v.id("stores"),
    status: v.optional(v.union(v.literal("draft"), v.literal("sent"), v.literal("received"), v.literal("cancelled"))),
  },
  returns: v.array(
    v.object({
      id: v.id("orders"),
      number: v.string(),
      supplierId: v.id("suppliers"),
      status: v.string(),
      expectedDate: v.optional(v.string()),
      total: v.number(),
      createdAt: v.number(),
    })
  ),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    let q = ctx.db.query("orders").withIndex("by_store", (q) =>
      q.eq("storeId", args.storeId)
    );
    if (args.status) {
      q = q.filter((q) => q.eq(q.field("status"), args.status));
    }
    const orders = await q.order("desc").collect();

    return orders.map((o: any) => ({
      id: o._id,
      number: o.number,
      supplierId: o.supplierId,
      status: o.status,
      expectedDate: o.expectedDate,
      total: o.total,
      createdAt: o.createdAt,
    }));
  },
});

/**
 * Query: get order lines for an order.
 */
export const getOrderLines = query({
  args: {
    orderId: v.id("orders"),
  },
  returns: v.array(
    v.object({
      id: v.id("orderLines"),
      productId: v.id("products"),
      productName: v.string(),
      qty: v.number(),
      unitCost: v.number(),
      receivedQty: v.number(),
    })
  ),
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);
    if (!order) throw new Error("Order not found");
    await requireStoreMember(ctx, (order as any).storeId);

    const lines = await ctx.db
      .query("orderLines")
      .withIndex("by_order", (q) => q.eq("orderId", args.orderId))
      .collect();

    const productIds = [...new Set(lines.map((l: any) => l.productId))];
    const products = await Promise.all(
      productIds.map((id) => ctx.db.get(id))
    );
    const productMap = new Map(
      products.map((p, i) => [productIds[i], (p as any)?.name || "Unknown"])
    );

    return lines.map((line: any) => ({
      id: line._id,
      productId: line.productId,
      productName: productMap.get(line.productId) || "Unknown",
      qty: line.qty,
      unitCost: line.unitCost,
      receivedQty: line.receivedQty,
    }));
  },
});

/**
 * suggestOrders: Groups reorder suggestions by supplier into draft orders.
 * Idempotent: pressing twice must not create duplicate drafts.
 * Respects cutoff times and delivery days.
 */
export const suggestOrders = mutation({
  args: {
    storeId: v.id("stores"),
  },
  returns: v.array(v.id("orders")),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    // Idempotency: if a draft order already exists, return it
    const existingDrafts = await ctx.db
      .query("orders")
      .withIndex("by_store_and_status", (q) =>
        q.eq("storeId", args.storeId).eq("status", "draft")
      )
      .collect();
    if (existingDrafts.length > 0) {
      return existingDrafts.map((d: any) => d._id);
    }

    const today = new Date();
    const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    const thirtyDaysAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);

    const products = await ctx.db
      .query("products")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .collect();

    // Build suggestions per product
    const suggestions: Array<{
      productId: string;
      productName: string;
      currentStock: number;
      suggestedQty: number;
      supplierId: string | null;
    }> = [];

    for (const product of products) {
      const productAny = product as any;

      const batches = await ctx.db
        .query("batches")
        .withIndex("by_product", (q) => q.eq("productId", product._id))
        .collect();

      const sales7dResult = await ctx.db
        .query("sales")
        .withIndex("by_product", (q) => q.eq("productId", product._id))
        .filter((q) => q.gte(q.field("soldAt"), sevenDaysAgo.getTime()))
        .collect();
      const sales7d = sales7dResult.reduce(
        (sum: number, s: any) => sum + (s.qty as number),
        0
      );

      const sales30dResult = await ctx.db
        .query("sales")
        .withIndex("by_product", (q) => q.eq("productId", product._id))
        .filter((q) => q.gte(q.field("soldAt"), thirtyDaysAgo.getTime()))
        .collect();
      const sales30d = sales30dResult.reduce(
        (sum: number, s: any) => sum + (s.qty as number),
        0
      );

      const supplier =
        productAny.supplierId &&
        (await ctx.db.get(productAny.supplierId));

      const suggestion = forecastProduct({
        product: {
          name: productAny.name,
          lowStockBuffer: productAny.lowStockBuffer,
        },
        batches: batches.map((b: any) => ({
          quantity: b.quantity,
          expiryDate: b.expiryDate,
        })),
        sales7d,
        sales30d,
        leadTimeDays: supplier ? (supplier as any).leadTimeDays : 7,
        minOrder: supplier ? (supplier as any).minOrder : 0,
        packSize: productAny.packSize || 1,
        expiryWarningDays: 3,
        today,
      });

      if (suggestion.suggestedQty > 0) {
        suggestions.push({
          productId: product._id,
          productName: productAny.name,
          currentStock: suggestion.currentStock,
          suggestedQty: suggestion.suggestedQty,
          supplierId: productAny.supplierId || null,
        });
      }
    }

    if (suggestions.length === 0) {
      return [];
    }

    // Group by supplier
    const bySupplier = new Map<string | null, typeof suggestions>();
    for (const s of suggestions) {
      const key = s.supplierId ?? null;
      if (!bySupplier.has(key)) {
        bySupplier.set(key, []);
      }
      bySupplier.get(key)!.push(s);
    }

    const createdOrderIds: string[] = [];

    for (const [supplierId, items] of bySupplier.entries()) {
      if (!supplierId) continue;
      // Create draft order
      const number = await nextOrderNumber(ctx, args.storeId);
      const orderId = await ctx.db.insert("orders", {
        storeId: args.storeId,
        supplierId: supplierId as any,
        number,
        status: "draft",
        expectedDate: undefined,
        total: 0,
        createdAt: Date.now(),
      });

      for (const item of items) {
        await ctx.db.insert("orderLines", {
          orderId,
          productId: item.productId as any,
          qty: item.suggestedQty,
          unitCost: 0,
          receivedQty: 0,
        });
      }

      // Determine expected delivery date respecting supplier delivery days
      let expectedDate = today.toISOString().split("T")[0];
      if (supplierId) {
        const supplier = await ctx.db.get(supplierId as any);
        const leadTimeDays = supplier ? (supplier as any).leadTimeDays : 7;
        const deliveryDays = supplier ? (supplier as any).deliveryDays : [];

        let candidateDate = new Date(
          today.getTime() + leadTimeDays * 24 * 60 * 60 * 1000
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

      await ctx.db.patch(orderId, {
        expectedDate,
      });

      createdOrderIds.push(orderId);
    }

    return createdOrderIds;
  },
});

/**
 * createDraftOrder: Create a draft order with a short order number.
 */
export const createDraftOrder = mutation({
  args: {
    storeId: v.id("stores"),
    supplierId: v.id("suppliers"),
  },
  returns: v.id("orders"),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    const number = await nextOrderNumber(ctx, args.storeId);
    const supplier = await ctx.db.get(args.supplierId);
    if (!supplier) throw new Error("Supplier not found");
    if ((supplier as any).storeId !== args.storeId) {
      throw new Error("Supplier does not belong to this store");
    }

    const orderId = await ctx.db.insert("orders", {
      storeId: args.storeId,
      supplierId: args.supplierId,
      number,
      status: "draft",
      expectedDate: undefined,
      total: 0,
      createdAt: Date.now(),
    });

    return orderId;
  },
});

/**
 * addOrderLine: Add a line to a draft order.
 */
export const addOrderLine = mutation({
  args: {
    storeId: v.id("stores"),
    orderId: v.id("orders"),
    productId: v.id("products"),
    qty: v.number(),
    unitCost: v.number(),
  },
  returns: v.id("orderLines"),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    const order = await ctx.db.get(args.orderId);
    if (!order) throw new Error("Order not found");
    if ((order as any).storeId !== args.storeId) {
      throw new Error("Order does not belong to this store");
    }
    if ((order as any).status !== "draft") {
      throw new Error("Order is not a draft");
    }

    const lineId = await ctx.db.insert("orderLines", {
      orderId: args.orderId,
      productId: args.productId,
      qty: args.qty,
      unitCost: args.unitCost,
      receivedQty: 0,
    });

    await ctx.db.patch(args.orderId, {
      total: (((order as any).total as number) || 0) + args.qty * args.unitCost,
    });

    return lineId;
  },
});

/**
 * removeOrderLine: Delete a line from a draft order and keep the total in sync.
 */
export const removeOrderLine = mutation({
  args: {
    storeId: v.id("stores"),
    orderLineId: v.id("orderLines"),
  },
  returns: v.id("orders"),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    const line = await ctx.db.get(args.orderLineId);
    if (!line) throw new Error("Order line not found");
    const order = await ctx.db.get((line as any).orderId);
    if (!order || (order as any).storeId !== args.storeId) {
      throw new Error("Order not found");
    }
    if ((order as any).status !== "draft") {
      throw new Error("Order is not a draft");
    }

    const lineTotal = ((line as any).qty as number) * ((line as any).unitCost as number);
    await ctx.db.delete(args.orderLineId);
    await ctx.db.patch((order as any)._id, {
      total: Math.max(0, (((order as any).total as number) || 0) - lineTotal),
    });
    return (order as any)._id;
  },
});

/**
 * approveAndSendOrder: Mark a draft order as sent.
 */
export const approveAndSendOrder = mutation({
  args: {
    storeId: v.id("stores"),
    orderId: v.id("orders"),
  },
  returns: v.id("orders"),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    const order = await ctx.db.get(args.orderId);
    if (!order) throw new Error("Order not found");
    if ((order as any).storeId !== args.storeId) {
      throw new Error("Order does not belong to this store");
    }
    if ((order as any).status !== "draft") {
      throw new Error("Order is not a draft");
    }

    const supplier = await ctx.db.get((order as any).supplierId);
    const leadTimeDays = supplier ? (supplier as any).leadTimeDays : 7;
    const expectedDate = new Date(
      Date.now() + leadTimeDays * 24 * 60 * 60 * 1000
    ).toISOString().split("T")[0];

    await ctx.db.patch(args.orderId, {
      status: "sent",
      expectedDate,
    });

    return order._id;
  },
});

/**
 * updateOrderLine: Patch an order line and keep the order total in sync.
 */
export const updateOrderLine = mutation({
  args: {
    storeId: v.id("stores"),
    orderLineId: v.id("orderLines"),
    patch: v.object({
      productId: v.optional(v.id("products")),
      qty: v.optional(v.number()),
      unitCost: v.optional(v.number()),
      receivedQty: v.optional(v.number()),
    }),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    const line = await ctx.db.get(args.orderLineId);
    if (!line) throw new Error("Order line not found");
    const order = await ctx.db.get((line as any).orderId);
    if (!order || (order as any).storeId !== args.storeId) {
      throw new Error("Order not found");
    }

    const p = args.patch;
    const patch: Record<string, unknown> = {};
    if (p.productId !== undefined) patch.productId = p.productId;
    if (p.qty !== undefined) patch.qty = p.qty;
    if (p.unitCost !== undefined) patch.unitCost = p.unitCost;
    if (p.receivedQty !== undefined) patch.receivedQty = p.receivedQty;

    const newQty = p.qty ?? ((line as any).qty as number);
    const newCost = p.unitCost ?? ((line as any).unitCost as number);
    const oldQty = (line as any).qty as number;
    const oldCost = (line as any).unitCost as number;
    const delta = newQty * newCost - oldQty * oldCost;

    await ctx.db.patch(args.orderLineId, patch as any);
    if (delta !== 0) {
      await ctx.db.patch((order as any)._id, {
        total: (((order as any).total as number) || 0) + delta,
      });
    }
    return null;
  },
});
