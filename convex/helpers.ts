import type { GenericMutationCtx, GenericQueryCtx } from "convex/server";

type Ctx = GenericMutationCtx | GenericQueryCtx;

/**
 * Every query and mutation must call this before reading or writing data.
 * Returns the store membership record for the caller in the given store,
 * or throws if the caller is unauthenticated or not a member.
 *
 * Uses ctx.auth.getUserIdentity() (built-in Convex auth) so it works both in
 * production and in convex-test (with t.withIdentity()).
 */
export async function requireStoreMember(ctx: Ctx, storeId: string) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Unauthenticated");
  }
  // Look up our users table by the auth tokenIdentifier
  const user = await ctx.db
    .query("users")
    .withIndex("by_token_identifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .first();
  if (!user) {
    throw new Error("User not found");
  }
  const userId = user._id;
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

/** Returns the authenticated user's internal id, or null if no session. */
export async function getCurrentUserId(ctx: Ctx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const user = await ctx.db
    .query("users")
    .withIndex("by_token_identifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .first();
  return user?._id ?? null;
}
