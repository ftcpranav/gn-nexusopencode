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

import { action, mutation, query, httpAction } from "./_generated/server";
import { v } from "convex/values";
import { requireStoreMember } from "./helpers";

/**
 * Feature flag: is Square integration enabled for this store?
 */
export const isSquareEnabled = query({
  args: {
    storeId: v.string(),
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
    storeId: v.string(),
  },
  returns: v.object({
    url: v.string(),
  }),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    const applicationId = process.env.SQUARE_APPLICATION_ID;
    if (!applicationId) {
      throw new Error("Square not configured: missing SQUARE_APPLICATION_ID");
    }

    const scope =
      "MERCHANT_PROFILE_READ PAYMENTS_READ ORDERS_READ CATALOG_READ CUSTOMERS_READ";
    const state = `${args.storeId}:${Date.now()}`;
    const redirectUri = `${process.env.CONVEX_SITE_URL}/api/square/callback`;

    const url =
      `https://connect.squareupsandbox.com/oauth2/authorize` +
      `?client_id=${encodeURIComponent(applicationId)}` +
      `&scope=${encodeURIComponent(scope)}` +
      `&state=${encodeURIComponent(state)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}`;

    return { url };
  },
});

/**
 * OAuth callback: exchange authorization code for access token.
 * This is called by Square after the store owner authorizes.
 */
export const squareOAuthCallback = mutation({
  args: {
    code: v.string(),
    storeId: v.string(),
  },
  returns: v.object({
    connected: v.boolean(),
  }),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    const applicationId = process.env.SQUARE_APPLICATION_ID;
    const applicationSecret = process.env.SQUARE_APPLICATION_SECRET;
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

    const tokenData = await tokenResponse.json();

    // Store tokens server-side only (encrypted in production)
    await ctx.db.insert("integrations", {
      storeId: args.storeId,
      type: "square",
      tokens: JSON.stringify({
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresAt: tokenData.expires_at,
        merchantId: tokenData.merchant_id,
      }),
      status: "connected",
      lastSyncedAt: Date.now(),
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
  const webhookSignatureKey = process.env.SQUARE_WEBHOOK_SIGNATURE_KEY;
  if (!webhookSignatureKey) {
    return new Response("Square not configured", { status: 500 });
  }

  const notificationUrl = `${process.env.CONVEX_SITE_URL}/api/square/webhook`;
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

  const externalId = event.id || event.event_id;
  const storeId = await findStoreBySquareMerchantId(
    ctx,
    event.merchant_id || ""
  );

  if (!storeId) {
    return new Response("Store not found", { status: 404 });
  }

  // Idempotency: skip already-processed events
  const alreadyProcessed = await ctx.db
    .query("processedEvents")
    .withIndex("by_store_and_external", (q) =>
      q.eq("storeId", storeId).eq("externalId", externalId)
    )
    .first();
  if (alreadyProcessed) {
    return new Response("Already processed", { status: 200 });
  }

  // Mark as processed
  await ctx.db.insert("processedEvents", {
    storeId,
    externalId,
    processedAt: Date.now(),
  });

  // Handle event types
  const eventType = event.type || "";
  if (
    eventType === "payment.created" ||
    eventType === "order.payment_updated"
  ) {
    // A payment was completed — deduct stock via FEFO
    await applySquarePayment(ctx, storeId, event);
  } else if (eventType === "refund.created") {
    // A refund was issued — add stock back
    await applySquareRefund(ctx, storeId, event);
  }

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
 * Find store ID by Square merchant ID.
 */
async function findStoreBySquareMerchantId(
  ctx: any,
  merchantId: string
): Promise<string | null> {
  const integration = await ctx.db
    .query("integrations")
    .withIndex("by_store", (q) => q.eq("type", "square"))
    .collect();
  for (const inc of integration) {
    const tokens = JSON.parse((inc as any).tokens || "{}");
    if (tokens.merchantId === merchantId) {
      return inc.storeId;
    }
  }
  return null;
}

/**
 * Apply a Square payment: deduct stock via FEFO for each order line.
 */
async function applySquarePayment(ctx: any, storeId: string, event: any) {
  // Extract order details from the Square payment event
  const order = event.payment?.order_id;
  if (!order) return;

  // Map Square catalog items to products by SKU/barcode
  // For now, this is a placeholder that records the sale
  await ctx.db.insert("sales", {
    storeId,
    productId: "", // Will be resolved via mapping
    qty: 1,
    price: event.payment?.amount_money?.amount || 0,
    soldAt: Date.now(),
    source: "square",
    externalId: event.id,
  });
}

/**
 * Apply a Square refund: add stock back to the right batches.
 */
async function applySquareRefund(ctx: any, storeId: string, event: any) {
  // Add stock back via FEFO reversal
  // Placeholder for refund handling
}

/**
 * Map Square catalog items to products by SKU or barcode.
 * Returns matched and unmatched items for review.
 */
export const mapSquareCatalog = query({
  args: {
    storeId: v.string(),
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
    await requireStoreMember(ctx, args.storeId);

    // Get the Square integration tokens
    const integration = await ctx.db
      .query("integrations")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .filter((q) => q.eq(q.field("type"), "square"))
      .first();

    if (!integration) {
      return { matched: [], unmatched: [] };
    }

    const tokens = JSON.parse((integration as any).tokens || "{}");
    const accessToken = tokens.accessToken;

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

    const catalogData = await catalogResponse.json();
    const objects = catalogData.objects || [];

    // Get all products for this store
    const products = await ctx.db
      .query("products")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .collect();

    const matched: Array<{
      squareId: string;
      productId: string;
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
        matched.push({ squareId: obj.id, productId: match._id, name });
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
 * Reconciliation job: fetches recent Square orders and applies any that were
 * missed (e.g. webhook was down). Runs on a Convex cron schedule.
 */
export const reconcileSquareOrders = action({
  args: {
    storeId: v.string(),
  },
  returns: v.object({
    applied: v.number(),
  }),
  handler: async (ctx, args) => {
    await requireStoreMember(ctx, args.storeId);

    const integration = await ctx.db
      .query("integrations")
      .withIndex("by_store", (q) => q.eq("storeId", args.storeId))
      .filter((q) => q.eq(q.field("type"), "square"))
      .first();

    if (!integration) {
      return { applied: 0 };
    }

    const tokens = JSON.parse((integration as any).tokens || "{}");
    const accessToken = tokens.accessToken;

    // Fetch recent orders from Square
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    let applied = 0;

    // Simplified: fetch orders from the last day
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
          location_id: tokens.merchantId,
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
      return { applied: 0 };
    }

    const ordersData = await ordersResponse.json();
    const orders = ordersData.orders || [];

    for (const order of orders) {
      const externalId = order.id;
      // Check if already processed
      const alreadyProcessed = await ctx.db
        .query("processedEvents")
        .withIndex("by_store_and_external", (q) =>
          q.eq("storeId", args.storeId).eq("externalId", externalId)
        )
        .first();
      if (alreadyProcessed) continue;

      // Mark processed
      await ctx.db.insert("processedEvents", {
        storeId: args.storeId,
        externalId,
        processedAt: Date.now(),
      });

      // Apply payment (deduct stock)
      await applySquarePayment(ctx, args.storeId, {
        id: externalId,
        payment: order,
      });
      applied++;
    }

    return { applied };
  },
});
