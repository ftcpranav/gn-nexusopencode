import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Clock,
  ClipboardList,
  Package,
  Plus,
  Search,
} from "lucide-react";
import { useStore } from "../contexts/DataProvider";
import { useStoreData } from "../hooks/useStoreData";
import { PageHeader } from "../components/PageHeader";
import { InlineMessage } from "../components/InlineMessage";
import { daysToExpiry, todayIso } from "../core/date";
import type { Product } from "../core/types";

type Filter = "all" | "low" | "expiring";

interface StockRow {
  product: Product;
  stock: number;
  isLow: boolean;
  isExpiring: boolean;
}

export function Stock({ storeId: _storeId }: { storeId: string | null }) {
  const { store } = useStore();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const { data, loading, error, reload } = useStoreData(async () => {
    const [products, settings] = await Promise.all([
      store.getProducts(),
      store.getSettings(),
    ]);
    const warningDays = settings?.expiryWarningDays ?? 3;
    const today = todayIso();

    const rows: StockRow[] = await Promise.all(
      products.map(async (product) => {
        const batches = await store.getBatches(product.id);
        const stock = batches.reduce((sum, b) => sum + b.quantity, 0);
        const isExpiring = batches.some((b) => {
          if (b.quantity <= 0) return false;
          const dte = daysToExpiry(b.expiryDate, today);
          return dte >= 0 && dte <= warningDays;
        });
        return {
          product,
          stock,
          isLow: stock <= product.lowStockBuffer,
          isExpiring,
        };
      })
    );
    rows.sort((a, b) => a.product.name.localeCompare(b.product.name));
    return rows;
  }, []);

  const rows = data ?? [];
  const lowCount = rows.filter((r) => r.isLow).length;
  const expiringCount = rows.filter((r) => r.isExpiring).length;

  const term = search.trim().toLowerCase();
  const filtered = rows.filter(({ product, isLow, isExpiring }) => {
    if (term) {
      const haystack = `${product.name} ${product.sku ?? ""} ${product.category ?? ""}`.toLowerCase();
      if (!haystack.includes(term)) return false;
    }
    if (filter === "low") return isLow;
    if (filter === "expiring") return isExpiring;
    return true;
  });

  const chips: Array<{ value: Filter; label: string }> = [
    { value: "all", label: `All (${rows.length})` },
    { value: "low", label: `Low stock (${lowCount})` },
    { value: "expiring", label: `Expiring soon (${expiringCount})` },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Stock" subtitle="Manage your inventory and batches">
        <Link to="/stock/stocktake" className="btn-outline">
          <ClipboardList size={18} className="mr-2" /> Stocktake
        </Link>
        <Link to="/stock/new" className="btn-primary">
          <Plus size={18} className="mr-2" /> Add item
        </Link>
      </PageHeader>

      <div className="relative">
        <Search
          className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-on-surface-variant pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          placeholder="Search products…"
          aria-label="Search products"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input pl-10"
        />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter stock">
        {chips.map((chip) => (
          <button
            key={chip.value}
            type="button"
            onClick={() => setFilter(chip.value)}
            aria-pressed={filter === chip.value}
            className={`min-h-[44px] px-4 rounded-full text-base font-medium border whitespace-nowrap transition-colors ${
              filter === chip.value
                ? "bg-primary text-on-primary border-primary"
                : "bg-surface border-outline text-on-surface-variant hover:bg-surface-bright"
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {loading && !data && (
        <div className="card text-center py-8">
          <p className="text-base text-on-surface-variant">Loading stock…</p>
        </div>
      )}

      {error && (
        <InlineMessage tone="error">
          <p>Could not load stock: {error}</p>
          <button type="button" onClick={() => void reload()} className="btn-outline mt-3">
            Try again
          </button>
        </InlineMessage>
      )}

      {data && rows.length === 0 && (
        <div className="card text-center py-10 space-y-3">
          <Package size={32} className="mx-auto text-on-surface-variant" />
          <h2 className="text-xl font-semibold text-on-background">No items yet</h2>
          <p className="text-base text-on-surface-variant">
            Add your first product to start tracking stock and batches.
          </p>
          <Link to="/stock/new" className="btn-primary inline-flex">
            <Plus size={18} className="mr-2" /> Add your first item
          </Link>
        </div>
      )}

      {data && rows.length > 0 && filtered.length === 0 && (
        <div className="card text-center py-8 space-y-3">
          <p className="text-base text-on-surface-variant">
            No items match your search or filter.
          </p>
          <button
            type="button"
            className="btn-outline"
            onClick={() => {
              setSearch("");
              setFilter("all");
            }}
          >
            Clear filters
          </button>
        </div>
      )}

      {filtered.length > 0 && (
        <div className="space-y-2">
          {filtered.map(({ product, stock, isLow, isExpiring }) => (
            <button
              key={product.id}
              type="button"
              onClick={() => navigate(`/stock/${product.id}`)}
              className="w-full card flex items-center justify-between gap-3 p-4 text-left hover:bg-surface-bright transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-lg bg-surface-bright flex items-center justify-center flex-shrink-0">
                  <Package size={20} className="text-on-surface-variant" />
                </div>
                <div className="min-w-0">
                  <div className="text-base font-medium text-on-background truncate">
                    {product.name}
                  </div>
                  <div className="text-sm text-on-surface-variant truncate">
                    {[product.sku, product.category, product.unit]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {isLow && (
                      <span className="inline-flex items-center gap-1 text-sm font-medium px-2 py-0.5 rounded-full bg-error/10 text-error border border-error/30">
                        <AlertTriangle size={14} /> Low stock
                      </span>
                    )}
                    {isExpiring && (
                      <span className="inline-flex items-center gap-1 text-sm font-medium px-2 py-0.5 rounded-full bg-amber-400/10 text-amber-400 border border-amber-400/30">
                        <Clock size={14} /> Expiring soon
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                <div className="text-lg font-semibold text-on-background">{stock}</div>
                <div className="text-sm text-on-surface-variant">
                  {product.unit} · par {product.lowStockBuffer}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
