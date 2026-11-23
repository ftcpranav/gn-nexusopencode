import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { getCurrentUserId } from "./helpers";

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
