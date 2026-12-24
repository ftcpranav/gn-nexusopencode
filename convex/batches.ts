import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireStoreMember } from "./helpers";

const batchSource = v.union(
  v.literal("delivery"),
  v.literal("adjustment"),
  v.literal("stocktake")
);

async function requireProductInStore(ctx: any, storeId: string, productId: string) {
  const product = await ctx.db.get(productId);
  if (!product || (product as any).storeId !== storeId) {
    throw new Error("Product not found");
  }
}

/**
 * Query: list batches for a product, sorted by nearest expiry first (FEFO).
 */
export const listByProduct = query({
  args: {
    storeId: v.id("stores"),
    productId: v.id("products"),
  },
  returns: v.array(
    v.object({
      id: v.id("batches"),
      productId: v.id("products"),
      quantity: v.number(),
      expiryDate: v.string(),
      receivedAt: v.number(),
      costPerUnit: v.number(),
      source: batchSource,
    })
  ),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    await requireProductInStore(ctx, args.storeId, args.productId);

    const batches = await ctx.db
      .query("batches")
      .withIndex("by_product", (q) => q.eq("productId", args.productId))
      .collect();

    return batches
      .map((b: any) => ({
        id: b._id,
        productId: b.productId,
        quantity: b.quantity,
        expiryDate: b.expiryDate,
        receivedAt: b.receivedAt,
        costPerUnit: b.costPerUnit,
        source: (b.source ?? "adjustment") as
          | "delivery"
          | "adjustment"
          | "stocktake",
      }))
      .sort(
        (a: any, b: any) =>
          new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
      );
  },
});

/**
 * Mutation: create a batch for a product.
 */
export const create = mutation({
  args: {
    storeId: v.id("stores"),
    productId: v.id("products"),
    quantity: v.number(),
    expiryDate: v.string(),
    receivedAt: v.number(),
    costPerUnit: v.number(),
    source: batchSource,
  },
  returns: v.id("batches"),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    await requireProductInStore(ctx, args.storeId, args.productId);

    return await ctx.db.insert("batches", {
      storeId: args.storeId,
      productId: args.productId,
      quantity: args.quantity,
      expiryDate: args.expiryDate,
      receivedAt: args.receivedAt,
      costPerUnit: args.costPerUnit,
      source: args.source,
    });
  },
});

/**
 * Mutation: update fields on a batch.
 */
export const update = mutation({
  args: {
    storeId: v.id("stores"),
    batchId: v.id("batches"),
    patch: v.object({
      productId: v.optional(v.id("products")),
      quantity: v.optional(v.number()),
      expiryDate: v.optional(v.string()),
      receivedAt: v.optional(v.number()),
      costPerUnit: v.optional(v.number()),
      source: v.optional(batchSource),
    }),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    const batch = await ctx.db.get(args.batchId);
    if (!batch || (batch as any).storeId !== args.storeId) {
      throw new Error("Batch not found");
    }

    const p = args.patch;
    const patch: Record<string, unknown> = {};
    if (p.productId !== undefined) {
      await requireProductInStore(ctx, args.storeId, p.productId);
      patch.productId = p.productId;
    }
    if (p.quantity !== undefined) patch.quantity = p.quantity;
    if (p.expiryDate !== undefined) patch.expiryDate = p.expiryDate;
    if (p.receivedAt !== undefined) patch.receivedAt = p.receivedAt;
    if (p.costPerUnit !== undefined) patch.costPerUnit = p.costPerUnit;
    if (p.source !== undefined) patch.source = p.source;

    await ctx.db.patch(args.batchId, patch as any);
    return null;
  },
});
