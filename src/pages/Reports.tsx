import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import {
  BarChart3,
  TrendingDown,
  AlertTriangle,
  DollarSign,
  Download,
} from "lucide-react";

export function Reports({ storeId }: { storeId: string | null }) {
  const wasteLogs = useQuery(api.stock.listWasteLogs, {
    storeId: storeId || "",
  });

  const weeklyTotal = (wasteLogs || []).reduce(
    (sum: number, w: any) => sum + (w.dollarValue || 0),
    0
  );

  const stats = [
    {
      label: "Weekly waste",
      value: `$${weeklyTotal.toFixed(2)}`,
      icon: <DollarSign size={18} />,
      trend: <TrendingDown size={18} className="text-error" />,
      trendLabel: "12% vs last week",
    },
    {
      label: "Top wasted item",
      value: "Sourdough Loaf",
      icon: <AlertTriangle size={18} />,
      trendLabel: "3.5 kg this week",
    },
    {
      label: "Best seller",
      value: "Baguette",
      icon: <BarChart3 size={18} />,
      trendLabel: "48 sold this week",
    },
    {
      label: "Stockouts",
      value: "0",
      icon: <AlertTriangle size={18} />,
      trendLabel: "No stockouts this week",
    },
    {
      label: "Expiry watch",
      value: "3 items",
      icon: <AlertTriangle size={18} className="text-warning" />,
      trendLabel: "Expiring within 3 days",
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold">Reports</h1>
        <p className="text-sm text-on-surface-variant">
          Business insights for your shop
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {stats.map((stat, i) => (
          <div key={i} className="card">
            <div className="flex items-center justify-between mb-2">
              <div className="w-8 h-8 rounded-lg bg-surface-bright flex items-center justify-center">
                {stat.icon}
              </div>
              {stat.trendLabel && (
                <div className="flex items-center gap-1">
                  {stat.trend}
                  <span className="text-xs text-on-surface-variant">
                    {stat.trendLabel}
                  </span>
                </div>
              )}
            </div>
            <p className="text-xs text-on-surface-variant mb-1">
              {stat.label}
            </p>
            <p className="text-lg font-semibold text-on-background">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Waste trend chart placeholder */}
      <div className="card">
        <h2 className="text-sm font-medium text-on-surface-variant mb-3">
          Waste trend (weekly)
        </h2>
        <div className="h-48 bg-surface-bright rounded-lg flex items-center justify-center">
          <p className="text-on-surface-variant">
            Chart coming soon — waste $ over time
          </p>
        </div>
      </div>

      {/* Top wasted items */}
      <div className="card">
        <h2 className="text-sm font-medium text-on-surface-variant mb-3">
          Top wasted items
        </h2>
        <div className="space-y-2">
          {(wasteLogs || []).slice(0, 5).map((w: any) => (
            <div key={w._id} className="flex items-center justify-between p-2">
              <div className="text-sm text-on-surface-variant">
                {w.reason}
              </div>
              <div className="text-right">
                <span className="text-sm text-on-background">
                  {w.qty} {w.unit || "units"}
                </span>
                <span className="text-xs text-on-surface-variant block">
                  ${w.dollarValue.toFixed(2)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* CSV export */}
      <div className="card">
        <div className="p-4">
          <h2 className="text-sm font-medium text-on-surface-variant mb-3">
            Export data
          </h2>
          <button
            className="btn-outline w-full flex items-center justify-center gap-2 text-sm"
            onClick={() => {}}
          >
            <Download size={16} /> Export CSV
          </button>
        </div>
      </div>
    </div>
  );
}
