import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

interface ComingSoonContextValue {
  /** Show a small "Coming soon" tooltip for the clicked control. */
  notify: (label: string) => void;
}

const ComingSoonContext = createContext<ComingSoonContextValue | null>(null);

export function ComingSoonProvider({ children }: { children: ReactNode }) {
  const [tip, setTip] = useState<{ label: string; top: number; left: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTarget = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const rememberTarget = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      lastTarget.current =
        (target?.closest("button, a, [role='button']") as HTMLElement | null) ?? null;
    };
    document.addEventListener("click", rememberTarget, true);
    return () => document.removeEventListener("click", rememberTarget, true);
  }, []);

  const notify = useCallback((label: string) => {
    if (timer.current) clearTimeout(timer.current);
    const active = document.activeElement as HTMLElement | null;
    const el = lastTarget.current ?? (active && active !== document.body ? active : null);
    lastTarget.current = null;
    const rect = el?.getBoundingClientRect();
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const left = rect
      ? Math.min(Math.max(rect.left + rect.width / 2, 105), vw - 105)
      : Math.round(vw / 2);
    setTip({
      label,
      top: rect ? Math.max(56, rect.top - 8) : 80,
      left,
    });
    timer.current = setTimeout(() => setTip(null), 1800);
  }, []);

  return (
    <ComingSoonContext.Provider value={{ notify }}>
      {children}
      {tip && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed z-[100] -translate-x-1/2 -translate-y-full rounded-lg border border-outline-variant/40 bg-surface-container-highest px-3 py-1.5 font-label-sm text-label-sm text-on-surface shadow-stitch"
          style={{ top: tip.top, left: tip.left }}
        >
          <span className="text-primary">Coming soon</span>
          <span className="text-on-surface-variant"> · {tip.label}</span>
        </div>
      )}
    </ComingSoonContext.Provider>
  );
}

export function useComingSoon(): ComingSoonContextValue {
  const ctx = useContext(ComingSoonContext);
  if (!ctx) return { notify: () => undefined };
  return ctx;
}
