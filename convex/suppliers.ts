import { query } from "./_generated/server";
import { v } from "convex/values";
import { requireStoreMember } from "./helpers";

/**
 * Query: list suppliers for a store.
 */
export const listByStore = query({
  args: {
    storeId: v.string(),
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
