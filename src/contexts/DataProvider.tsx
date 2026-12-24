/**
 * DataProvider — React context that picks DemoStore or ConvexStore
 * based on the saved "mode" setting. Defaults to demo mode.
 *
 * UI components use useStore() and never know which store is underneath.
 */

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import type { DataStore, StoreEvent } from "../data/types";
import { demoStore } from "../data/demo-store";
import { ConvexStore } from "../data/convex-store";
import { convex, isConvexConfigured } from "../convex/client";

type Mode = "demo" | "live";

const MODE_KEY = "gn-nexus-mode";

interface DataContextValue {
  store: DataStore;
  mode: Mode;
  isLiveConfigured: boolean;
  setMode: (mode: Mode) => void;
}

const DataContext = createContext<DataContextValue | null>(null);

function buildLiveStore(): DataStore {
  return new ConvexStore({
    query: async (func: any, args?: any) => {
      if (!convex) throw new Error("Convex not configured");
      return convex.query(func, args);
    },
    mutation: async (func: any, args?: any) => {
      if (!convex) throw new Error("Convex not configured");
      return convex.mutation(func, args);
    },
  });
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<Mode>(() => {
    if (typeof window === "undefined") return "demo";
    try {
      const saved = localStorage.getItem(MODE_KEY);
      if (saved === "demo" || saved === "live") return saved;
    } catch {
      // localStorage blocked
    }
    return "demo";
  });

  const [store, setStore] = useState<DataStore>(demoStore);
  const isLiveConfigured = isConvexConfigured;

  // Initialize store based on mode
  useEffect(() => {
    if (mode === "demo") {
      setStore(demoStore);
    } else {
      if (!isLiveConfigured) {
        setStore(demoStore);
        setModeState("demo");
      } else {
        setStore(buildLiveStore());
      }
    }
  }, [mode, isLiveConfigured]);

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

  useEffect(() => {
    const unsub = store.subscribe((event: StoreEvent) => {
      // Store events propagate; UI re-renders via subscriptions to individual queries
    });
    return unsub;
  }, [store, mode]);

  const value: DataContextValue = {
    store,
    mode,
    isLiveConfigured,
    setMode,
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
