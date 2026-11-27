import { query } from "./_generated/server";
import { v } from "convex/values";
import { requireStoreMember } from "./helpers";

/**
 * Query: list products for a store, optionally filtered by search.
 */
export const listByStore = query({
  args: {
    storeId: v.string(),
    search: v.optional(v.string()),
  },
  returns: v.array(
    v.object({
      id: v.id("products"),
      name: v.string(),
      barcode: v.optional(v.string()),
      sku: v.optional(v.string()),
      unit: v.string(),
      packSize: v.number(),
      cost: v.number(),
      price: v.number(),
      lowStockBuffer: v.number(),
      category: v.optional(v.string()),
      supplierId: v.optional(v.id("suppliers")),
    })
  ),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    let q = ctx.db.query("products").withIndex("by_store", (q) =>
      q.eq("storeId", args.storeId)
    );

    if (args.search) {
      q = q.filter((q) =>
        q.contains(q.field("name").toLowerCase(), args.search.toLowerCase())
      );
    }

    const products = await q.collect();

    return products.map((p: any) => ({
      id: p._id,
      name: p.name,
      barcode: p.barcode,
      sku: p.sku,
      unit: p.unit,
      packSize: p.packSize,
      cost: p.cost,
      price: p.price,
      lowStockBuffer: p.lowStockBuffer,
      category: p.category,
      supplierId: p.supplierId,
    }));
  },
});
