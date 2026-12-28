/**
 * Loads data from the active DataStore and refreshes whenever the store emits
 * a change event (demo mode or same-tab live mutations).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { DependencyList } from "react";
import { useStore } from "../contexts/DataProvider";

export function useStoreData<T>(loader: () => Promise<T>, deps: DependencyList) {
  const { store } = useStore();
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const requestRef = useRef(0);

  const reload = useCallback(async () => {
    const requestId = ++requestRef.current;
    try {
      const result = await loaderRef.current();
      if (requestId !== requestRef.current) return;
      setData(result);
      setError(null);
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, ...deps]);

  useEffect(() => {
    return store.subscribe(() => {
      void reload();
    });
  }, [store, reload]);

  return { data, loading, error, reload, setData };
}
