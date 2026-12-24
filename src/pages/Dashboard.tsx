import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Truck, AlertCircle, Clock, DollarSign } from "lucide-react";
import { useStore } from "../contexts/DataProvider";
import { daysToExpiry, todayIso } from "../core/date";

export function Dashboard({ storeId: _storeId }: { storeId: string | null }) {
  const { store } = useStore();
  const navigate = useNavigate();
  const [needsReorder, setNeedsReorder] = useState(0);
  const [expiringSoon, setExpiringSoon] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [suggestions, products, settings] = await Promise.all([
          store.suggestOrders(),
          store.getProducts(),
          store.getSettings(),
        ]);
        const warningDays = settings?.expiryWarningDays ?? 3;
        const today = todayIso();
        let expiring = 0;
        for (const p of products) {
          const batches = await store.getBatches(p.id);
          const hasExpiring = batches.some((b) => {
            if (b.quantity <= 0) return false;
            const dte = daysToExpiry(b.expiryDate, today);
            return dte >= 0 && dte <= warningDays;
          });
          if (hasExpiring) expiring++;
        }
        if (!cancelled) {
          setNeedsReorder(suggestions.length);
          setExpiringSoon(expiring);
        }
      } catch {
        // Keep zeroes if the store is not ready (e.g. live store still loading)
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [store]);

  const actions = [
    {
      label: "Record sale",
      icon: <DollarSign size={18} />,
      to: "/stock",
    },
    {
      label: "Receive delivery",
      icon: <Truck size={18} />,
      to: "/orders",
    },
    {
      label: "Log waste",
      icon: <AlertCircle size={18} />,
      to: "/waste",
    },
    {
      label: "Stocktake",
      icon: <Clock size={18} />,
      to: "/stock",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold">Dashboard</h1>
        <p className="text-sm text-on-surface-variant">
          Welcome back. Here's what needs your attention today.
        </p>
      </div>

      {/* Key numbers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="card">
          <h2 className="text-sm font-medium text-on-surface-variant mb-1">
            Needs reorder
          </h2>
          <p className="text-2xl font-semibold text-on-primary">{needsReorder}</p>
          {needsReorder > 0 && (
            <p className="text-xs text-on-surface-variant mt-1">
              Products below low-stock buffer
            </p>
          )}
        </div>
        <div className="card">
          <h2 className="text-sm font-medium text-on-surface-variant mb-1">
            Expiring soon
          </h2>
          <p className="text-2xl font-semibold text-on-surface">{expiringSoon}</p>
          <p className="text-xs text-on-surface-variant mt-1">
            Items within warning threshold
          </p>
        </div>
      </div>

      {/* Action cards */}
      <h2 className="text-sm font-medium text-on-surface-variant mb-3">
        Quick actions
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {actions.map((action, i) => (
          <button
            key={i}
            className="card text-left cursor-pointer hover:bg-surface-bright transition-colors border-transparent hover:border-primary/50 group"
            onClick={() => navigate(action.to)}
          >
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center mb-3 text-primary group-hover:bg-primary group-hover:text-on-primary transition-colors">
              {action.icon}
            </div>
            <h3 className="text-sm font-medium text-on-background mb-1">
              {action.label}
            </h3>
            <p className="text-xs text-on-surface-variant">Tap to open</p>
          </button>
        ))}
      </div>

      {/* Scan delivery button */}
      <div className="card">
        <div className="flex items-center gap-3">
          <button
            className="flex items-center gap-2 px-4 py-2.5 bg-surface-bright text-on-surface border border-outline rounded-lg hover:bg-surface-container-high transition-colors text-sm font-medium"
            onClick={() => navigate("/orders")}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            Scan delivery
          </button>
          <span className="ml-auto text-xs text-on-surface-variant">
            Scan a barcode to start receiving
          </span>
        </div>
      </div>
    </div>
  );
}
