import { ConvexReactClient } from "convex/react";

const VITE_CONVEX_URL = import.meta.env.VITE_CONVEX_URL;

export const convexUrl = VITE_CONVEX_URL ?? null;

export const convex = VITE_CONVEX_URL
  ? new ConvexReactClient(VITE_CONVEX_URL)
  : null;

export const isConvexConfigured = !!VITE_CONVEX_URL;
