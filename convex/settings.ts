import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireStoreMember } from "./helpers";

/**
 * Query: get settings for a store.
 */
export const getByStore = query({
  args: {
    storeId: v.id("stores"),
  },
  returns: v.union(
    v.object({
      id: v.id("settings"),
      storeId: v.id("stores"),
      expiryWarningDays: v.number(),
      dateFormat: v.string(),
      notifyLowStock: v.boolean(),
      notifyExpiry: v.boolean(),
      notifyWaste: v.boolean(),
    }),
    v.null()
  ),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    const settings = await ctx.db
      .query("settings")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .first();
    if (!settings) return null;
    return {
      id: settings._id,
      storeId: settings.storeId,
      expiryWarningDays: settings.expiryWarningDays,
      dateFormat: settings.dateFormat,
      notifyLowStock: settings.notifyLowStock,
      notifyExpiry: settings.notifyExpiry,
      notifyWaste: settings.notifyWaste,
    };
  },
});

/**
 * Mutation: update settings for a store, creating defaults if absent.
 */
export const updateSettings = mutation({
  args: {
    storeId: v.id("stores"),
    patch: v.object({
      expiryWarningDays: v.optional(v.number()),
      dateFormat: v.optional(v.string()),
      notifyLowStock: v.optional(v.boolean()),
      notifyExpiry: v.optional(v.boolean()),
      notifyWaste: v.optional(v.boolean()),
    }),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    const p = args.patch;
    const patch: Record<string, unknown> = {};
    if (p.expiryWarningDays !== undefined) patch.expiryWarningDays = p.expiryWarningDays;
    if (p.dateFormat !== undefined) patch.dateFormat = p.dateFormat;
    if (p.notifyLowStock !== undefined) patch.notifyLowStock = p.notifyLowStock;
    if (p.notifyExpiry !== undefined) patch.notifyExpiry = p.notifyExpiry;
    if (p.notifyWaste !== undefined) patch.notifyWaste = p.notifyWaste;

    const existing = await ctx.db
      .query("settings")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, patch as any);
    } else {
      await ctx.db.insert("settings", {
        storeId: args.storeId,
        expiryWarningDays: p.expiryWarningDays ?? 3,
        dateFormat: p.dateFormat ?? "DD/MM/YYYY",
        notifyLowStock: p.notifyLowStock ?? true,
        notifyExpiry: p.notifyExpiry ?? true,
        notifyWaste: p.notifyWaste ?? true,
      });
    }
    return null;
  },
});
