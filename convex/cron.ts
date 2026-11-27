import { cronJobs } from "convex/server";
import { api } from "./_generated/api";

const crons = cronJobs();

// Run Square reconciliation every hour (sandbox only)
// This fetches recent Square orders and applies any missed webhooks.
crons.interval(
  "reconcileSquareOrders",
  { seconds: 3600 },
  api.square.reconcileSquareOrders,
  "" // storeId — would be set per-store in production
);

export default crons;
