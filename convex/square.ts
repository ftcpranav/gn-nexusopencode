/**
 * Square integration (sandbox only, behind feature flag).
 *
 * This module handles Square OAuth, webhook processing, catalog mapping,
 * and reconciliation. It is gated behind a feature flag so it can be enabled
 * per-store once Square sandbox credentials are configured.
 *
 * NO secrets are sent to the client. Tokens are stored server-side only
 * in the `integrations` table.
 */

import {
  action,
  httpAction,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { requireStoreMember } from "./helpers";

/** Read a Convex environment variable without requiring Node globals. */
function env(name: string): string | undefined {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process;
  return proc?.env?.[name];
}

/**
 * Feature flag: is Square integration enabled for this store?
 */
export const isSquareEnabled = query({
  args: {
    storeId: v.id("stores"),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);
    const integration = await ctx.db
      .query("integrations")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .filter((q) => q.eq(q.field("type"), "square"))
      .first();
    return integration ? (integration as any).status === "connected" : false;
  },
});

/**
 * Get the Square OAuth authorization URL.
 * The store owner clicks this to connect their Square account.
 */
export const getSquareConnectUrl = query({
  args: {
    storeId: v.id("stores"),
  },
  returns: v.object({
    url: v.string(),
  }),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    const applicationId = env("SQUARE_APPLICATION_ID");
    if (!applicationId) {
      throw new Error("Square not configured: missing SQUARE_APPLICATION_ID");
    }

    const scope =
      "MERCHANT_PROFILE_READ PAYMENTS_READ ORDERS_READ CATALOG_READ CUSTOMERS_READ";
    const state = `${args.storeId}:${Date.now()}`;
    const siteUrl = env("CONVEX_SITE_URL") ?? "";
    const redirectUri = `${siteUrl}/api/square/callback`;

    const url =
      `https://connect.squareupsandbox.com/oauth2/authorize` +
      `?client_id=${encodeURIComponent(applicationId)}` +
      `&scope=${encodeURIComponent(scope)}` +
      `&state=${encodeURIComponent(state)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}`;

    return { url };
  },
});

// ---------- Internal helpers (actions/HTTP can't touch ctx.db directly) ----------

export const isMember = internalQuery({
  args: { storeId: v.id("stores") },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    try {
      await requireStoreMember(ctx, args.storeId);
      return true;
    } catch {
      return false;
    }
  },
});

export const getIntegration = internalQuery({
  args: { storeId: v.id("stores") },
  returns: v.union(
    v.object({
      tokens: v.optional(v.string()),
      status: v.string(),
    }),
    v.null()
  ),
  handler: async (ctx, args) => {
    const integration = await ctx.db
      .query("integrations")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .filter((q) => q.eq(q.field("type"), "square"))
      .first();
    if (!integration) return null;
    return {
      tokens: (integration as any).tokens,
      status: (integration as any).status,
    };
  },
});

export const listConnectedStores = internalQuery({
  args: {},
  returns: v.array(v.id("stores")),
  handler: async (ctx) => {
    const integrations = await ctx.db
      .query("integrations")
      .filter((q) => q.eq(q.field("type"), "square"))
      .collect();
    return integrations
      .filter((i: any) => i.status === "connected")
      .map((i: any) => i.storeId as Id<"stores">);
  },
});

export const saveIntegration = internalMutation({
  args: {
    storeId: v.id("stores"),
    tokens: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("integrations")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .filter((q) => q.eq(q.field("type"), "square"))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        tokens: args.tokens,
        status: "connected",
        lastSyncedAt: Date.now(),
      });
    } else {
      await ctx.db.insert("integrations", {
        storeId: args.storeId,
        type: "square",
        tokens: args.tokens,
        status: "connected",
        lastSyncedAt: Date.now(),
      });
    }
    return null;
  },
});

export const listProducts = internalQuery({
  args: { storeId: v.id("stores") },
  returns: v.array(
    v.object({
      id: v.id("products"),
      name: v.string(),
      sku: v.optional(v.string()),
      barcode: v.optional(v.string()),
      price: v.number(),
    })
  ),
  handler: async (ctx, args) => {
    const products = await ctx.db
      .query("products")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .collect();
    return products.map((p: any) => ({
      id: p._id as Id<"products">,
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      price: p.price,
    }));
  },
});

export const findStoreByMerchantId = internalQuery({
  args: { merchantId: v.string() },
  returns: v.union(v.id("stores"), v.null()),
  handler: async (ctx, args) => {
    const integrations = await ctx.db
      .query("integrations")
      .filter((q) => q.eq(q.field("type"), "square"))
      .collect();
    for (const inc of integrations) {
      if (!inc.tokens) continue;
      try {
        const tokens = JSON.parse(inc.tokens);
        if (tokens.merchantId === args.merchantId) {
          return inc.storeId as Id<"stores">;
        }
      } catch {
        // ignore malformed token blobs
      }
    }
    return null;
  },
});

/**
 * Process a Square payment event idempotently.
 * Matches a product by SKU/barcode, deducts stock FEFO, and records the sale.
 * Returns true when a sale was recorded.
 */
export const processSquareEvent = internalMutation({
  args: {
    storeId: v.id("stores"),
    externalId: v.string(),
    eventType: v.string(),
    sku: v.optional(v.string()),
    qty: v.optional(v.number()),
    amount: v.optional(v.number()),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const alreadyProcessed = await ctx.db
      .query("processedEvents")
      .withIndex("by_store_and_external", (q) =>
        q.eq("storeId", args.storeId).eq("externalId", args.externalId)
      )
      .first();
    if (alreadyProcessed) return false;

    await ctx.db.insert("processedEvents", {
      storeId: args.storeId,
      externalId: args.externalId,
      processedAt: Date.now(),
    });

    if (
      args.eventType !== "payment.created" &&
      args.eventType !== "order.payment_updated"
    ) {
      return false;
    }

    const qty = args.qty ?? 1;
    if (!args.sku || qty <= 0) return false;

    const products = await ctx.db
      .query("products")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .collect();
    const product = products.find(
      (p: any) => p.sku === args.sku || p.barcode === args.sku
    );
    if (!product) return false;

    const batches = await ctx.db
      .query("batches")
      .withIndex("by_product_and_expiry", (q) =>
        q.eq("productId", product._id)
      )
      .order("asc")
      .filter((q) => q.gt(q.field("quantity"), 0))
      .collect();

    let remaining = qty;
    const deductions: Array<{ batchId: Id<"batches">; qty: number }> = [];
    for (const batch of batches) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, batch.quantity);
      deductions.push({ batchId: batch._id, qty: take });
      remaining -= take;
    }
    if (remaining > 0) return false;

    const price =
      args.amount && args.amount > 0
        ? Math.round(args.amount / qty)
        : (product as any).price ?? 0;

    await ctx.db.insert("sales", {
      storeId: args.storeId,
      productId: product._id,
      qty,
      price,
      soldAt: Date.now(),
      source: "square",
      externalId: args.externalId,
    });

    for (const d of deductions) {
      const batch = await ctx.db.get(d.batchId);
      if (!batch) continue;
      await ctx.db.patch(d.batchId, {
        quantity: (batch.quantity as number) - d.qty,
      });
    }

    return true;
  },
});

/**
 * OAuth callback: exchange authorization code for access token.
 * This is called by the app after Square redirects back.
 */
export const squareOAuthCallback = action({
  args: {
    code: v.string(),
    storeId: v.id("stores"),
  },
  returns: v.object({
    connected: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const member = await ctx.runQuery(internal.square.isMember, {
      storeId: args.storeId,
    });
    if (!member) throw new Error("Not a member of this store");

    const applicationId = env("SQUARE_APPLICATION_ID");
    const applicationSecret = env("SQUARE_APPLICATION_SECRET");
    if (!applicationId || !applicationSecret) {
      throw new Error("Square not configured");
    }

    // Exchange code for token (server-side only)
    const tokenResponse = await fetch(
      "https://connect.squareupsandbox.com/oauth2/token",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: applicationId,
          client_secret: applicationSecret,
          code: args.code,
          grant_type: "authorization_code",
        }),
      }
    );

    if (!tokenResponse.ok) {
      throw new Error("Failed to exchange OAuth code");
    }

    const tokenData: any = await tokenResponse.json();

    await ctx.runMutation(internal.square.saveIntegration, {
      storeId: args.storeId,
      tokens: JSON.stringify({
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresAt: tokenData.expires_at,
        merchantId: tokenData.merchant_id,
      }),
    });

    return { connected: true };
  },
});

/**
 * HTTP action: Square webhook endpoint.
 * Validates Square signature, processes payment events.
 *
 * Square signs the exact notification URL + body. The notification URL is
 * a config value (CONVEX_SITE_URL + /api/square/webhook).
 */
export const squareWebhook = httpAction(async (ctx, request) => {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const signature = request.headers.get("x-square-hmacsha256-signature");
  const body = await request.text();

  // Validate signature
  const webhookSignatureKey = env("SQUARE_WEBHOOK_SIGNATURE_KEY");
  if (!webhookSignatureKey) {
    return new Response("Square not configured", { status: 500 });
  }

  const notificationUrl = `${env("CONVEX_SITE_URL") ?? ""}/api/square/webhook`;
  const expectedSignature = await computeSquareSignature(
    notificationUrl,
    body,
    webhookSignatureKey
  );

  if (!timingSafeEqual(signature || "", expectedSignature)) {
    return new Response("Invalid signature", { status: 401 });
  }

  // Parse the webhook event
  let event: any;
  try {
    event = JSON.parse(body);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const payment = event.data?.object?.payment ?? event.payment;
  const eventId = event.event_id || event.id || payment?.id;
  if (!eventId) {
    return new Response("Missing event id", { status: 400 });
  }

  const storeId = await ctx.runQuery(internal.square.findStoreByMerchantId, {
    merchantId: event.merchant_id || payment?.merchant_id || "",
  });
  if (!storeId) {
    return new Response("Store not found", { status: 404 });
  }

  const eventType = event.type || "";
  const qty = payment?.line_items?.[0]?.quantity
    ? Number(payment.line_items[0].quantity)
    : 1;

  await ctx.runMutation(internal.square.processSquareEvent, {
    storeId,
    externalId: eventId,
    eventType,
    sku: payment?.line_items?.[0]?.sku,
    qty: Number.isFinite(qty) ? qty : 1,
    amount: payment?.amount_money?.amount,
  });

  return new Response("OK", { status: 200 });
});

/**
 * Compute Square webhook signature (HMAC-SHA256).
 */
async function computeSquareSignature(
  notificationUrl: string,
  body: string,
  key: string
): Promise<string> {
  const data = notificationUrl + body;
  const keyBuffer = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    keyBuffer,
    new TextEncoder().encode(data)
  );
  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}

/**
 * Constant-time string comparison to prevent timing attacks.
 */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

/**
 * Map Square catalog items to products by SKU or barcode.
 * Returns matched and unmatched items for review.
 */
export const mapSquareCatalog = action({
  args: {
    storeId: v.id("stores"),
  },
  returns: v.object({
    matched: v.array(
      v.object({
        squareId: v.string(),
        productId: v.id("products"),
        name: v.string(),
      })
    ),
    unmatched: v.array(
      v.object({
        squareId: v.string(),
        name: v.string(),
        sku: v.optional(v.string()),
      })
    ),
  }),
  handler: async (ctx, args) => {
    const member = await ctx.runQuery(internal.square.isMember, {
      storeId: args.storeId,
    });
    if (!member) throw new Error("Not a member of this store");

    const integration = await ctx.runQuery(internal.square.getIntegration, {
      storeId: args.storeId,
    });
    if (!integration) {
      return { matched: [], unmatched: [] };
    }

    let accessToken: string | undefined;
    try {
      accessToken = JSON.parse(integration.tokens || "{}").accessToken;
    } catch {
      accessToken = undefined;
    }
    if (!accessToken) {
      return { matched: [], unmatched: [] };
    }

    // Fetch Square catalog
    const catalogResponse = await fetch(
      "https://connect.squareupsandbox.com/v2/catalog/list",
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Square-Version": "2024-01-18",
        },
      }
    );

    if (!catalogResponse.ok) {
      return { matched: [], unmatched: [] };
    }

    const catalogData: any = await catalogResponse.json();
    const objects: any[] = catalogData.objects || [];

    const products = await ctx.runQuery(internal.square.listProducts, {
      storeId: args.storeId,
    });

    const matched: Array<{
      squareId: string;
      productId: Id<"products">;
      name: string;
    }> = [];
    const unmatched: Array<{
      squareId: string;
      name: string;
      sku?: string;
    }> = [];

    for (const obj of objects) {
      if (obj.type !== "ITEM") continue;
      const itemData = obj.item_data || {};
      const sku = itemData.sku || "";
      const name = itemData.name || "Unknown";

      // Try to match by SKU or barcode
      const match = products.find(
        (p: any) => p.sku === sku || p.barcode === sku
      );

      if (match) {
        matched.push({ squareId: obj.id, productId: match.id, name });
      } else {
        unmatched.push({
          squareId: obj.id,
          name,
          sku: sku || undefined,
        });
      }
    }

    return { matched, unmatched };
  },
});

/**
 * Shared reconciliation routine for one store (membership checked by caller).
 */
async function reconcileStore(ctx: any, storeId: Id<"stores">) {
  const integration = await ctx.runQuery(internal.square.getIntegration, {
    storeId,
  });
  if (!integration) return 0;

  let accessToken: string | undefined;
  let merchantId: string | undefined;
  try {
    const tokens = JSON.parse(integration.tokens || "{}");
    accessToken = tokens.accessToken;
    merchantId = tokens.merchantId;
  } catch {
    return 0;
  }
  if (!accessToken) return 0;

  // Fetch recent orders from Square
  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const ordersResponse = await fetch(
    "https://connect.squareupsandbox.com/v2/orders/search",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "Square-Version": "2024-01-18",
      },
      body: JSON.stringify({
        location_id: merchantId,
        query: {
          filter: {
            date_time_filter: {
              created_at: {
                start_at: oneDayAgo.toISOString(),
                end_at: now.toISOString(),
              },
            },
          },
        },
        limit: 100,
      }),
    }
  );

  if (!ordersResponse.ok) {
    return 0;
  }

  const ordersData: any = await ordersResponse.json();
  const orders: any[] = ordersData.orders || [];

  let applied = 0;
  for (const order of orders) {
    const externalId = order.id;
    if (!externalId) continue;
    const line = order.line_items?.[0];
    const qty = line?.quantity ? parseInt(line.quantity, 10) : 1;
    const didApply = await ctx.runMutation(internal.square.processSquareEvent, {
      storeId,
      externalId,
      eventType: "order.payment_updated",
      sku: line?.sku ?? line?.catalog_object_id,
      qty: Number.isFinite(qty) ? qty : 1,
      amount: order.total_money?.amount,
    });
    if (didApply) applied++;
  }
  return applied;
}

/**
 * Reconciliation job: fetches recent Square orders and applies any that were
 * missed (e.g. webhook was down).
 */
export const reconcileSquareOrders = action({
  args: {
    storeId: v.id("stores"),
  },
  returns: v.object({
    applied: v.number(),
  }),
  handler: async (ctx, args) => {
    const member = await ctx.runQuery(internal.square.isMember, {
      storeId: args.storeId,
    });
    if (!member) throw new Error("Not a member of this store");
    const applied = await reconcileStore(ctx, args.storeId);
    return { applied };
  },
});

/**
 * Scheduled reconciliation across every connected store.
 */
export const reconcileAllSquareOrders = action({
  args: {},
  returns: v.object({
    applied: v.number(),
  }),
  handler: async (ctx) => {
    const storeIds = await ctx.runQuery(internal.square.listConnectedStores, {});
    let applied = 0;
    for (const storeId of storeIds) {
      applied += await reconcileStore(ctx, storeId);
    }
    return { applied };
  },
});
