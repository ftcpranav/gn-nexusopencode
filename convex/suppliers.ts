import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireStoreMember } from "./helpers";

/**
 * Query: list suppliers for a store.
 */
export const listByStore = query({
  args: {
    storeId: v.id("stores"),
  },
  returns: v.array(
    v.object({
      id: v.id("suppliers"),
      name: v.string(),
      contactMethod: v.string(),
      contact: v.string(),
      deliveryDays: v.array(v.string()),
      orderCutoff: v.string(),
      leadTimeDays: v.number(),
      minOrder: v.number(),
    })
  ),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    const suppliers = await ctx.db
      .query("suppliers")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .collect();
    return suppliers.map((s: any) => ({
      id: s._id,
      name: s.name,
      contactMethod: s.contactMethod,
      contact: s.contact,
      deliveryDays: s.deliveryDays,
      orderCutoff: s.orderCutoff,
      leadTimeDays: s.leadTimeDays,
      minOrder: s.minOrder,
    }));
  },
});

const contactMethod = v.union(v.literal("email"), v.literal("message"));

/**
 * Mutation: create a supplier in a store.
 */
export const create = mutation({
  args: {
    storeId: v.id("stores"),
    name: v.string(),
    contactMethod,
    contact: v.string(),
    deliveryDays: v.array(v.string()),
    orderCutoff: v.string(),
    leadTimeDays: v.number(),
    minOrder: v.number(),
  },
  returns: v.id("suppliers"),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    return await ctx.db.insert("suppliers", {
      storeId: args.storeId,
      name: args.name,
      contactMethod: args.contactMethod,
      contact: args.contact,
      deliveryDays: args.deliveryDays,
      orderCutoff: args.orderCutoff,
      leadTimeDays: args.leadTimeDays,
      minOrder: args.minOrder,
    });
  },
});

/**
 * Mutation: update fields on a supplier.
 */
export const update = mutation({
  args: {
    storeId: v.id("stores"),
    supplierId: v.id("suppliers"),
    patch: v.object({
      name: v.optional(v.string()),
      contactMethod: v.optional(contactMethod),
      contact: v.optional(v.string()),
      deliveryDays: v.optional(v.array(v.string())),
      orderCutoff: v.optional(v.string()),
      leadTimeDays: v.optional(v.number()),
      minOrder: v.optional(v.number()),
    }),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    const supplier = await ctx.db.get(args.supplierId);
    if (!supplier || (supplier as any).storeId !== args.storeId) {
      throw new Error("Supplier not found");
    }

    const p = args.patch;
    const patch: Record<string, unknown> = {};
    if (p.name !== undefined) patch.name = p.name;
    if (p.contactMethod !== undefined) patch.contactMethod = p.contactMethod;
    if (p.contact !== undefined) patch.contact = p.contact;
    if (p.deliveryDays !== undefined) patch.deliveryDays = p.deliveryDays;
    if (p.orderCutoff !== undefined) patch.orderCutoff = p.orderCutoff;
    if (p.leadTimeDays !== undefined) patch.leadTimeDays = p.leadTimeDays;
    if (p.minOrder !== undefined) patch.minOrder = p.minOrder;

    await ctx.db.patch(args.supplierId, patch as any);
    return null;
  },
});
