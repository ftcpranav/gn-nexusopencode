import { useEffect, useState } from "react";
import {
  BarChart3,
  TrendingDown,
  AlertTriangle,
  DollarSign,
  Download,
} from "lucide-react";
import { useStore } from "../contexts/DataProvider";
import type { Product, Sale, WasteLog as WasteLogType } from "../core/types";
import { daysToExpiry, todayIso } from "../core/date";

export function Reports({ storeId: _storeId }: { storeId: string | null }) {
  const { store } = useStore();
  const [wasteLogs, setWasteLogs] = useState<WasteLogType[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [stockouts, setStockouts] = useState(0);
  const [expiringCount, setExpiringCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [logs, list, allSales, settings] = await Promise.all([
          store.getWasteLogs(),
          store.getProducts(),
          store.getSales(),
          store.getSettings(),
        ]);
        const warningDays = settings?.expiryWarningDays ?? 3;
        const today = todayIso();
        let outOfStock = 0;
        let expiring = 0;
        for (const p of list) {
          const batches = await store.getBatches(p.id);
          const stock = batches.reduce((sum, b) => sum + b.quantity, 0);
          if (stock <= 0) outOfStock++;
          if (
            batches.some((b) => {
              if (b.quantity <= 0) return false;
              const dte = daysToExpiry(b.expiryDate, today);
              return dte >= 0 && dte <= warningDays;
            })
          ) {
            expiring++;
          }
        }
        if (!cancelled) {
          setWasteLogs(logs);
          setProducts(list);
          setSales(allSales);
          setStockouts(outOfStock);
          setExpiringCount(expiring);
        }
      } catch {
        // Store not ready
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [store]);

  const productName = (productId: string) =>
    products.find((p) => p.id === productId)?.name ?? "Unknown";

  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const weeklyWaste = wasteLogs
    .filter((w) => w.createdAt >= weekAgo)
    .reduce((sum, w) => sum + (w.dollarValue || 0), 0);

  // Top wasted item by total quantity
  const wasteByProduct = new Map<string, number>();
  for (const w of wasteLogs) {
    wasteByProduct.set(w.productId, (wasteByProduct.get(w.productId) ?? 0) + w.qty);
  }
  let topWastedId: string | null = null;
  let topWastedQty = 0;
  for (const [pid, qty] of wasteByProduct.entries()) {
    if (qty > topWastedQty) {
      topWastedQty = qty;
      topWastedId = pid;
    }
  }

  // Best seller this week by units sold
  const salesByProduct = new Map<string, number>();
  for (const s of sales) {
    if (s.soldAt < weekAgo) continue;
    salesByProduct.set(s.productId, (salesByProduct.get(s.productId) ?? 0) + s.qty);
  }
  let bestSellerId: string | null = null;
  let bestSellerQty = 0;
  for (const [pid, qty] of salesByProduct.entries()) {
    if (qty > bestSellerQty) {
      bestSellerQty = qty;
      bestSellerId = pid;
    }
  }

  const stats = [
    {
      label: "Weekly waste",
      value: `$${(weeklyWaste / 100).toFixed(2)}`,
      icon: <DollarSign size={18} />,
      trend: <TrendingDown size={18} className="text-error" />,
      trendLabel: "Last 7 days",
    },
    {
      label: "Top wasted item",
      value: topWastedId ? productName(topWastedId) : "—",
      icon: <AlertTriangle size={18} />,
      trendLabel: topWastedId ? `${topWastedQty} units total` : "No waste logged",
    },
    {
      label: "Best seller",
      value: bestSellerId ? productName(bestSellerId) : "—",
      icon: <BarChart3 size={18} />,
      trendLabel: bestSellerId ? `${bestSellerQty} sold this week` : "No sales this week",
    },
    {
      label: "Stockouts",
      value: String(stockouts),
      icon: <AlertTriangle size={18} />,
      trendLabel: stockouts === 0 ? "No stockouts" : "Products at zero stock",
    },
    {
      label: "Expiry watch",
      value: `${expiringCount} item${expiringCount === 1 ? "" : "s"}`,
      icon: <AlertTriangle size={18} className="text-warning" />,
      trendLabel: "Expiring within warning threshold",
    },
  ];

  const exportCsv = () => {
    const header = "date,product,reason,qty,dollarValue";
    const rows = wasteLogs.map(
      (w) =>
        `${new Date(w.createdAt).toISOString()},${productName(w.productId)},${w.reason},${w.qty},${(
          w.dollarValue / 100
        ).toFixed(2)}`
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "waste-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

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
            <p className="text-xs text-on-surface-variant mb-1">{stat.label}</p>
            <p className="text-lg font-semibold text-on-background">{stat.value}</p>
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
          {wasteLogs.slice(0, 5).map((w) => (
            <div key={w.id} className="flex items-center justify-between p-2">
              <div className="text-sm text-on-surface-variant">
                {productName(w.productId)} — {w.reason}
              </div>
              <div className="text-right">
                <span className="text-sm text-on-background">{w.qty} units</span>
                <span className="text-xs text-on-surface-variant block">
                  ${(w.dollarValue / 100).toFixed(2)}
                </span>
              </div>
            </div>
          ))}
          {wasteLogs.length === 0 && (
            <p className="text-sm text-on-surface-variant">No waste logged yet</p>
          )}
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
            onClick={exportCsv}
          >
            <Download size={16} /> Export CSV
          </button>
        </div>
      </div>
    </div>
  );
}
