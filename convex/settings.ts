import { query } from "./_generated/server";
import { v } from "convex/values";
import { requireStoreMember } from "./helpers";

/**
 * Query: get settings for a store.
 */
export const getByStore = query({
  args: {
    storeId: v.string(),
  },
  returns: v.optional(
    v.object({
      id: v.id("settings"),
      storeId: v.id("stores"),
      expiryWarningDays: v.number(),
      dateFormat: v.string(),
      notifyLowStock: v.boolean(),
      notifyExpiry: v.boolean(),
      notifyWaste: v.boolean(),
    })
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
