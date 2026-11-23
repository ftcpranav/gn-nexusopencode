import { getAuthUserId } from "@convex-dev/auth/server";
import type { GenericMutationCtx, GenericQueryCtx } from "convex/server";

type Ctx = GenericMutationCtx | GenericQueryCtx;

/**
 * Every query and mutation must call this before reading or writing data.
 * Returns the store membership record for the caller in the given store,
 * or throws if the caller is unauthenticated or not a member.
 */
export async function requireStoreMember(ctx: Ctx, storeId: string) {
  const userId = await getAuthUserId(ctx);
  if (!userId) {
    throw new Error("Unauthenticated");
  }
  const member = await ctx.db
    .query("storeMembers")
    .withIndex("by_store_and_user", (q) =>
      q.eq("storeId", storeId).eq("userId", userId)
    )
    .first();
  if (!member) {
    throw new Error("Not a member of this store");
  }
  return member;
}

/** Returns the authenticated user id, or null if no session. */
export async function getCurrentUserId(ctx: Ctx) {
  return getAuthUserId(ctx);
}
