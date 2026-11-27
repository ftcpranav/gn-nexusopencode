import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireStoreMember, getCurrentUserId } from "./helpers";

export const create = mutation({
  args: {
    name: v.string(),
  },
  returns: v.id("stores"),
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx);
    if (!userId) {
      throw new Error("Unauthenticated");
    }
    const storeId = await ctx.db.insert("stores", {
      name: args.name,
      ownerId: userId,
      dateFormat: "DD/MM/YYYY",
      expiryWarningDays: 3,
      createdAt: Date.now(),
    });
    await ctx.db.insert("storeMembers", {
      storeId,
      userId,
      role: "owner",
    });
    return storeId;
  },
});

/**
 * Query: get the current user's primary store (first membership).
 */
export const getCurrentStore = query({
  args: {},
  returns: v.optional(
    v.object({
      id: v.id("stores"),
      name: v.string(),
      ownerId: v.id("users"),
      dateFormat: v.optional(v.string()),
      expiryWarningDays: v.optional(v.number()),
    })
  ),
  handler: async (ctx) => {
    const userId = await getCurrentUserId(ctx);
    if (!userId) return null;

    const member = await ctx.db
      .query("storeMembers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!member) return null;

    const store = await ctx.db.get(member.storeId);
    if (!store) return null;

    return {
      id: store._id,
      name: store.name,
      ownerId: store.ownerId,
      dateFormat: store.dateFormat,
      expiryWarningDays: store.expiryWarningDays,
    };
  },
});
