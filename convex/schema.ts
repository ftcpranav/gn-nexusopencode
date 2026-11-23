import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Users table used by Convex Auth
  users: defineTable({
    tokenIdentifier: v.string(),
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    imageId: v.optional(v.id("_storage")),
  }).index("by_token_identifier", ["tokenIdentifier"]),

  // Stores (shops / businesses)
  stores: defineTable({
    name: v.string(),
    slug: v.optional(v.string()),
    ownerId: v.id("users"),
    dateFormat: v.optional(v.string()),
    expiryWarningDays: v.optional(v.number()),
    createdAt: v.number(),
  }).index("by_owner", ["ownerId"]),

  // Membership: which users belong to which store, and their role
  storeMembers: defineTable({
    storeId: v.id("stores"),
    userId: v.id("users"),
    role: v.union(v.literal("owner"), v.literal("staff")),
  })
    .index("by_store", ["storeId"])
    .index("by_user", ["userId"])
    .index("by_store_and_user", ["storeId", "userId"]),

  // Invite codes: owner generates, staff joins with it
  invites: defineTable({
    storeId: v.id("stores"),
    code: v.string(),
    role: v.union(v.literal("owner"), v.literal("staff")),
    createdBy: v.id("users"),
    expiresAt: v.number(),
    usedBy: v.optional(v.id("users")),
  })
    .index("by_store", ["storeId"])
    .index("by_code", ["code"]),

  // Suppliers
  suppliers: defineTable({
    storeId: v.id("stores"),
    name: v.string(),
    contactMethod: v.union(v.literal("email"), v.literal("message")),
    contact: v.string(),
    deliveryDays: v.array(v.string()), // e.g. ["mon", "wed", "fri"]
    orderCutoff: v.string(), // "HH:MM" local time
    leadTimeDays: v.number(),
    minOrder: v.number(), // currency minimum
  }).index("by_store", ["storeId"]),

  // Products
  products: defineTable({
    storeId: v.id("stores"),
    supplierId: v.optional(v.id("suppliers")),
    name: v.string(),
    barcode: v.optional(v.string()),
    sku: v.optional(v.string()),
    unit: v.string(), // "each", "kg", "box", etc.
    packSize: v.number(), // units per pack
    cost: v.number(), // cost per unit
    price: v.number(), // selling price per unit
    lowStockBuffer: v.number(), // reorder when stock <= buffer
    category: v.optional(v.string()),
  }).index("by_store", ["storeId"]),

  // Batches (FEFO stock)
  batches: defineTable({
    storeId: v.id("stores"),
    productId: v.id("products"),
    quantity: v.number(), // remaining units
    expiryDate: v.string(), // ISO date string
    receivedAt: v.number(),
    costPerUnit: v.number(),
    source: v.optional(v.string()), // "delivery" | "adjustment" | "stocktake"
  })
    .index("by_store", ["storeId"])
    .index("by_product", ["productId"])
    .index("by_product_and_expiry", ["productId", "expiryDate"]),

  // Orders (per store, per supplier)
  orders: defineTable({
    storeId: v.id("stores"),
    supplierId: v.id("suppliers"),
    number: v.string(), // e.g. "#4082"
    status: v.union(
      v.literal("draft"),
      v.literal("sent"),
      v.literal("received"),
      v.literal("cancelled")
    ),
    expectedDate: v.optional(v.string()),
    total: v.number(),
    createdAt: v.number(),
  })
    .index("by_store", ["storeId"])
    .index("by_store_and_status", ["storeId", "status"])
    .index("by_supplier", ["supplierId"]),

  // Order lines
  orderLines: defineTable({
    orderId: v.id("orders"),
    productId: v.id("products"),
    qty: v.number(),
    unitCost: v.number(),
    receivedQty: v.number(),
  }).index("by_order", ["orderId"]),

  // Sales (recorded via FEFO deduction)
  sales: defineTable({
    storeId: v.id("stores"),
    productId: v.id("products"),
    qty: v.number(),
    price: v.number(),
    soldAt: v.number(),
    source: v.union(v.literal("manual"), v.literal("square")),
    externalId: v.optional(v.string()),
  })
    .index("by_store", ["storeId"])
    .index("by_product", ["productId"])
    .index("by_external_id", ["externalId"]),

  // Waste / spoilage log
  wasteLogs: defineTable({
    storeId: v.id("stores"),
    productId: v.id("products"),
    batchId: v.optional(v.id("batches")),
    qty: v.number(),
    reason: v.string(),
    dollarValue: v.number(),
    createdAt: v.number(),
  }).index("by_store", ["storeId"]),

  // Stocktakes
  stocktakes: defineTable({
    storeId: v.id("stores"),
    status: v.union(v.literal("open"), v.literal("confirmed")),
    createdAt: v.number(),
    confirmedAt: v.optional(v.number()),
  }).index("by_store", ["storeId"]),

  // Stocktake lines
  stocktakeLines: defineTable({
    stocktakeId: v.id("stocktakes"),
    productId: v.id("products"),
    countedQty: v.number(),
    systemQty: v.number(),
    difference: v.number(),
  }).index("by_stocktake", ["stocktakeId"]),

  // Integrations (Square, Xero, etc.)
  integrations: defineTable({
    storeId: v.id("stores"),
    type: v.string(), // "square", "xero"
    tokens: v.optional(v.string()), // encrypted JSON
    status: v.union(v.literal("connected"), v.literal("disconnected")),
    lastSyncedAt: v.optional(v.number()),
  }).index("by_store", ["storeId"]),

  // Processed events (idempotency)
  processedEvents: defineTable({
    storeId: v.id("stores"),
    externalId: v.string(),
    processedAt: v.number(),
  })
    .index("by_store", ["storeId"])
    .index("by_store_and_external", ["storeId", "externalId"]),

  // Settings
  settings: defineTable({
    storeId: v.id("stores"),
    expiryWarningDays: v.number(),
    dateFormat: v.string(),
    notifyLowStock: v.boolean(),
    notifyExpiry: v.boolean(),
    notifyWaste: v.boolean(),
  }).index("by_store", ["storeId"]),
});
