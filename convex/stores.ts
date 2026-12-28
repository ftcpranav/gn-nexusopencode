import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getCurrentUserId, requireStoreMember } from "./helpers";
import { seedDefaultSettings, seedStoreSampleData } from "./seed";

export const create = mutation({
  args: {
    name: v.string(),
    withSampleData: v.optional(v.boolean()),
  },
  returns: v.id("stores"),
  handler: async (ctx, args) => {
    const name = args.name.trim();
    if (!name) {
      throw new Error("Store name is required");
    }

    const userId = await getCurrentUserId(ctx);
    if (!userId) {
      throw new Error("Unauthenticated");
    }
    const storeId = await ctx.db.insert("stores", {
      name,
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

    await seedDefaultSettings(ctx, storeId);
    if (args.withSampleData) {
      await seedStoreSampleData(ctx, storeId);
    }

    return storeId;
  },
});

/**
 * Query: get a store's basic info (members only).
 */
export const getStore = query({
  args: {
    storeId: v.id("stores"),
  },
  returns: v.object({
    id: v.id("stores"),
    name: v.string(),
  }),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    const store = await ctx.db.get(args.storeId);
    if (!store) throw new Error("Store not found");
    return { id: store._id, name: store.name };
  },
});

/**
 * Mutation: rename a store (members only).
 */
export const update = mutation({
  args: {
    storeId: v.id("stores"),
    name: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    const name = args.name.trim();
    if (!name) throw new Error("Store name is required");
    const store = await ctx.db.get(args.storeId);
    if (!store) throw new Error("Store not found");
    await ctx.db.patch(args.storeId, { name });
    return null;
  },
});

/**
 * Query: get the current user's primary store (first membership).
 */
export const getCurrentStore = query({
  args: {},
  returns: v.union(
    v.object({
      id: v.id("stores"),
      name: v.string(),
      ownerId: v.id("users"),
      dateFormat: v.optional(v.string()),
      expiryWarningDays: v.optional(v.number()),
    }),
    v.null()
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
