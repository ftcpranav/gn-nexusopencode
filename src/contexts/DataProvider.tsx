/**
 * DataProvider — React context that picks DemoStore or ConvexStore
 * based on the saved "mode" setting. Defaults to demo mode.
 *
 * UI components use useStore() and never know which store is underneath.
 */

import { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import type { ReactNode } from "react";
import type { DataStore } from "../data/types";
import { demoStore } from "../data/demo-store";
import { ConvexStore } from "../data/convex-store";
import { convex, isConvexConfigured } from "../convex/client";

type Mode = "demo" | "live";

const MODE_KEY = "gn-nexus-mode";

interface DataContextValue {
  store: DataStore;
  mode: Mode;
  isLiveConfigured: boolean;
  /** True once the live store has a storeId (always true in demo mode). */
  isLiveStoreReady: boolean;
  setMode: (mode: Mode) => void;
  /** Called by the live-mode shell once the signed-in user's store is known. */
  configureLiveStore: (storeId: string | null) => void;
}

const DataContext = createContext<DataContextValue | null>(null);

function buildLiveStore(storeId: string): DataStore {
  return new ConvexStore(
    {
      query: async (func: any, args?: any) => {
        if (!convex) throw new Error("Convex not configured");
        return convex.query(func, args);
      },
      mutation: async (func: any, args?: any) => {
        if (!convex) throw new Error("Convex not configured");
        return convex.mutation(func, args);
      },
    },
    storeId
  );
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<Mode>(() => {
    if (typeof window === "undefined") return "demo";
    try {
      const saved = localStorage.getItem(MODE_KEY);
      if (saved === "demo") return "demo";
      if (saved === "live" && isConvexConfigured) return "live";
    } catch {
      // localStorage blocked
    }
    return "demo";
  });

  const [liveStoreId, setLiveStoreId] = useState<string | null>(null);
  const isLiveConfigured = isConvexConfigured;

  // Build the live store synchronously when we have a store id, so children
  // never render against the demo store while in live mode.
  const liveStore = useMemo<DataStore | null>(() => {
    if (mode !== "live" || !isLiveConfigured || !liveStoreId) return null;
    return buildLiveStore(liveStoreId);
  }, [mode, isLiveConfigured, liveStoreId]);

  const store = liveStore ?? demoStore;
  const isLiveStoreReady =
    mode !== "live" || !isLiveConfigured || liveStore !== null;

  const setMode = useCallback((next: Mode) => {
    if (next === "live" && !isLiveConfigured) {
      return;
    }
    setModeState(next);
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch {
      // localStorage blocked
    }
  }, [isLiveConfigured]);

  const configureLiveStore = useCallback((storeId: string | null) => {
    setLiveStoreId(storeId);
  }, []);

  useEffect(() => {
    const unsub = store.subscribe(() => {
      // Store events propagate; UI re-renders via subscriptions to individual queries
    });
    return unsub;
  }, [store, mode]);

  const value: DataContextValue = {
    store,
    mode,
    isLiveConfigured,
    isLiveStoreReady,
    setMode,
    configureLiveStore,
  };

  return (
    <DataContext.Provider value={value}>
      {children}
    </DataContext.Provider>
  );
}

export function useStore(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) {
    throw new Error("useStore must be used within a DataProvider");
  }
  return ctx;
}
