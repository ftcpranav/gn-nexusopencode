import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Plus, Truck, AlertCircle, Clock, DollarSign } from "lucide-react";

export function Dashboard({ storeId }: { storeId: string | null }) {
  // Get reorder suggestions count
  const suggestions = useQuery(api.orders.suggestOrders, { storeId: storeId || "" });
  const needsReorder = suggestions?.length ?? 0;

  // For expiring soon, we'd need a query - for now show 0
  const expiringSoon = 0;

  const actions = [
    {
      label: "Record sale",
      icon: <DollarSign size={18} />,
      onClick: () => {},
      to: "/stock",
    },
    {
      label: "Receive delivery",
      icon: <Truck size={18} />,
      onClick: () => {},
      to: "/stock",
    },
    {
      label: "Log waste",
      icon: <AlertCircle size={18} />,
      onClick: () => {},
      to: "/waste",
    },
    {
      label: "Stocktake",
      icon: <Clock size={18} />,
      onClick: () => {},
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
          <div
            key={i}
            className="card cursor-pointer hover:bg-surface-bright transition-colors border-transparent hover:border-primary/50 group"
            onClick={() => {
              if (action.to) window.location.href = action.to;
            }}
          >
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center mb-3 text-primary group-hover:bg-primary group-hover:text-on-primary transition-colors">
              {action.icon}
            </div>
            <h3 className="text-sm font-medium text-on-background mb-1">
              {action.label}
            </h3>
            <p className="text-xs text-on-surface-variant">
              Tap to open
            </p>
          </div>
        ))}
      </div>

      {/* Scan delivery button */}
      <div className="card">
        <div className="flex items-center gap-3">
          <button
            className="flex items-center gap-2 px-4 py-2.5 bg-surface-bright text-on-surface border border-outline rounded-lg hover:bg-surface-container-high transition-colors text-sm font-medium"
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
