import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireStoreMember } from "./helpers";

/**
 * Query: list products for a store, optionally filtered by search.
 */
export const listByStore = query({
  args: {
    storeId: v.id("stores"),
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

    const q = ctx.db.query("products").withIndex("by_store", (q) =>
      q.eq("storeId", args.storeId)
    );

    const products = await q.collect();
    const term = args.search?.trim().toLowerCase();

    return products
      .filter((p: any) => !term || String(p.name).toLowerCase().includes(term))
      .map((p: any) => ({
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

/**
 * Mutation: create a product in a store.
 */
export const create = mutation({
  args: {
    storeId: v.id("stores"),
    supplierId: v.optional(v.union(v.id("suppliers"), v.null())),
    name: v.string(),
    barcode: v.optional(v.union(v.string(), v.null())),
    sku: v.optional(v.union(v.string(), v.null())),
    unit: v.string(),
    packSize: v.number(),
    cost: v.number(),
    price: v.number(),
    lowStockBuffer: v.number(),
    category: v.optional(v.union(v.string(), v.null())),
  },
  returns: v.id("products"),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    if (args.supplierId) {
      const supplier = await ctx.db.get(args.supplierId);
      if (!supplier || (supplier as any).storeId !== args.storeId) {
        throw new Error("Supplier does not belong to this store");
      }
    }

    const doc: Record<string, unknown> = {
      storeId: args.storeId,
      name: args.name,
      unit: args.unit,
      packSize: args.packSize,
      cost: args.cost,
      price: args.price,
      lowStockBuffer: args.lowStockBuffer,
    };
    if (args.supplierId) doc.supplierId = args.supplierId;
    if (args.barcode != null) doc.barcode = args.barcode;
    if (args.sku != null) doc.sku = args.sku;
    if (args.category != null) doc.category = args.category;

    return await ctx.db.insert("products", doc as any);
  },
});

/**
 * Mutation: update fields on a product.
 */
export const update = mutation({
  args: {
    storeId: v.id("stores"),
    productId: v.id("products"),
    patch: v.object({
      supplierId: v.optional(v.union(v.id("suppliers"), v.null())),
      name: v.optional(v.string()),
      barcode: v.optional(v.union(v.string(), v.null())),
      sku: v.optional(v.union(v.string(), v.null())),
      unit: v.optional(v.string()),
      packSize: v.optional(v.number()),
      cost: v.optional(v.number()),
      price: v.optional(v.number()),
      lowStockBuffer: v.optional(v.number()),
      category: v.optional(v.union(v.string(), v.null())),
    }),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    const product = await ctx.db.get(args.productId);
    if (!product || (product as any).storeId !== args.storeId) {
      throw new Error("Product not found");
    }

    const p = args.patch;
    const patch: Record<string, unknown> = {};
    if (p.name !== undefined) patch.name = p.name;
    if (p.unit !== undefined) patch.unit = p.unit;
    if (p.packSize !== undefined) patch.packSize = p.packSize;
    if (p.cost !== undefined) patch.cost = p.cost;
    if (p.price !== undefined) patch.price = p.price;
    if (p.lowStockBuffer !== undefined) patch.lowStockBuffer = p.lowStockBuffer;
    if (p.supplierId !== undefined) {
      if (p.supplierId === null) {
        patch.supplierId = undefined;
      } else {
        const supplier = await ctx.db.get(p.supplierId);
        if (!supplier || (supplier as any).storeId !== args.storeId) {
          throw new Error("Supplier does not belong to this store");
        }
        patch.supplierId = p.supplierId;
      }
    }
    if (p.barcode !== undefined) patch.barcode = p.barcode ?? undefined;
    if (p.sku !== undefined) patch.sku = p.sku ?? undefined;
    if (p.category !== undefined) patch.category = p.category ?? undefined;

    await ctx.db.patch(args.productId, patch as any);
    return null;
  },
});

/**
 * Mutation: delete a product and its batches.
 */
export const remove = mutation({
  args: {
    storeId: v.id("stores"),
    productId: v.id("products"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    const product = await ctx.db.get(args.productId);
    if (!product || (product as any).storeId !== args.storeId) {
      throw new Error("Product not found");
    }

    const batches = await ctx.db
      .query("batches")
      .withIndex("by_product", (q) => q.eq("productId", args.productId))
      .collect();
    for (const batch of batches) {
      await ctx.db.delete(batch._id);
    }

    await ctx.db.delete(args.productId);
    return null;
  },
});
