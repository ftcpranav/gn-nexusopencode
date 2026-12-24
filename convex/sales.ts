import { query } from "./_generated/server";
import { v } from "convex/values";
import { requireStoreMember } from "./helpers";

/**
 * Query: list sales for a store, optionally filtered by product.
 */
export const listSales = query({
  args: {
    storeId: v.id("stores"),
    productId: v.optional(v.id("products")),
  },
  returns: v.array(
    v.object({
      id: v.id("sales"),
      productId: v.id("products"),
      qty: v.number(),
      price: v.number(),
      soldAt: v.number(),
      source: v.union(v.literal("manual"), v.literal("square")),
      externalId: v.union(v.string(), v.null()),
    })
  ),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    const sales = await ctx.db
      .query("sales")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .collect();

    const filtered = args.productId
      ? sales.filter((s: any) => s.productId === args.productId)
      : sales;

    return filtered
      .map((s: any) => ({
        id: s._id,
        productId: s.productId,
        qty: s.qty,
        price: s.price,
        soldAt: s.soldAt,
        source: s.source,
        externalId: s.externalId ?? null,
      }))
      .sort((a: any, b: any) => b.soldAt - a.soldAt);
  },
});
