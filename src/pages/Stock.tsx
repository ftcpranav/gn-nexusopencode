import { useState, useEffect, useCallback } from "react";
import { Search, Plus, Trash2, QrCode, AlertTriangle, DollarSign } from "lucide-react";
import { useStore } from "../contexts/DataProvider";
import type { Product } from "../core/types";
import { daysToExpiry, todayIso } from "../core/date";

export function Stock({ storeId: _storeId }: { storeId: string | null }) {
  const { store } = useStore();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "low" | "expiring">("all");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [stockByProduct, setStockByProduct] = useState<Record<string, number>>({});
  const [expiringIds, setExpiringIds] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const list = await store.getProducts();
      const settings = await store.getSettings();
      const warningDays = settings?.expiryWarningDays ?? 3;
      const today = todayIso();
      const stockMap: Record<string, number> = {};
      const expiring = new Set<string>();
      for (const p of list) {
        const batches = await store.getBatches(p.id);
        stockMap[p.id] = batches.reduce((sum, b) => sum + b.quantity, 0);
        if (
          batches.some((b) => {
            if (b.quantity <= 0) return false;
            const dte = daysToExpiry(b.expiryDate, today);
            return dte >= 0 && dte <= warningDays;
          })
        ) {
          expiring.add(p.id);
        }
      }
      setProducts(list);
      setStockByProduct(stockMap);
      setExpiringIds(expiring);
    } catch {
      // Store not ready
    }
  }, [store]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredProducts = products.filter((p) => {
    const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (filter === "low") return (stockByProduct[p.id] ?? 0) <= p.lowStockBuffer;
    if (filter === "expiring") return expiringIds.has(p.id);
    return true;
  });

  const handleLogWaste = async (product: Product) => {
    try {
      const batches = await store.getBatches(product.id);
      const batch = batches
        .filter((b) => b.quantity > 0)
        .sort(
          (a, b) =>
            new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
        )[0];
      if (!batch) {
        alert("No stock to log as waste");
        return;
      }
      const qty = Math.min(1, batch.quantity);
      await store.logWaste(
        product.id,
        batch.id,
        qty,
        "Spoilage",
        batch.costPerUnit * qty
      );
      await load();
    } catch {
      alert("Could not log waste");
    }
  };

  const handleSellOne = async (product: Product) => {
    try {
      await store.recordSale(product.id, 1, product.price);
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not record sale");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold">Stock</h1>
          <p className="text-sm text-on-surface-variant">
            Manage your inventory and batches
          </p>
        </div>
        <button
          className="btn-primary flex items-center gap-2"
          onClick={() => setSelectedProduct(null)}
        >
          <Plus size={16} /> Add product
        </button>
      </div>

      {/* Search */}
      <div className="card">
        <div className="relative">
          <Search className="absolute left-3 top-3 w-4 h-4 text-on-surface-variant" />
          <input
            type="text"
            placeholder="Search products…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input pl-9"
          />
        </div>
      </div>

      {/* Filter chips */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {[
          { value: "all", label: "All" },
          { value: "low", label: "Low stock" },
          { value: "expiring", label: "Expiring soon" },
        ].map((chip) => (
          <button
            key={chip.value}
            onClick={() => setFilter(chip.value as "all" | "low" | "expiring")}
            className={`px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${
              filter === chip.value
                ? "bg-primary text-on-primary border-primary"
                : "border-outline text-on-surface-variant hover:bg-surface-bright"
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Product list */}
      <div className="space-y-2">
        {filteredProducts.length === 0 ? (
          <div className="card text-center py-8">
            <p className="text-on-surface-variant">No products found</p>
          </div>
        ) : (
          filteredProducts.map((product) => {
            const stock = stockByProduct[product.id] ?? 0;
            const isLow = stock <= product.lowStockBuffer;
            return (
              <div
                key={product.id}
                className="card flex items-center justify-between p-3 cursor-pointer hover:bg-surface-bright transition-colors border-transparent hover:border-primary/50 group"
                onClick={() => setSelectedProduct(product)}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-surface-bright flex items-center justify-center">
                    <PackageIcon />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-on-background group-hover:text-primary transition-colors">
                      {product.name}
                    </div>
                    <div className="text-xs text-on-surface-variant">
                      {product.sku ?? product.name} • {product.unit}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-right">
                  <div className="text-right">
                    <span className="text-sm font-medium text-on-background">{stock}</span>
                    <span className="text-xs text-on-surface-variant block">
                      {product.unit}
                    </span>
                  </div>
                  {isLow && (
                    <AlertTriangle size={14} className="text-error" aria-label="Low stock" />
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Product detail modal */}
      {selectedProduct && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-surface-container rounded-xl border border-outline w-full max-w-md p-5 relative">
            <button
              onClick={() => setSelectedProduct(null)}
              className="absolute top-2 right-2 text-on-surface-variant hover:text-on-background"
            >
              <QrCode size={20} />
            </button>
            <h2 className="text-lg font-semibold text-on-background mb-1">
              {selectedProduct.name}
            </h2>
            <p className="text-xs text-on-surface-variant mb-4">
              {selectedProduct.sku ?? selectedProduct.name} • {selectedProduct.unit}
            </p>

            <div className="space-y-3 mb-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-on-surface-variant">Current stock</span>
                <span className="text-sm font-medium text-on-background">
                  {stockByProduct[selectedProduct.id] ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-on-surface-variant">Low stock buffer</span>
                <span className="text-sm text-on-surface-variant">
                  {selectedProduct.lowStockBuffer}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-on-surface-variant">Price / cost</span>
                <span className="text-sm text-on-surface-variant">
                  ${(selectedProduct.price / 100).toFixed(2)} / $
                  {(selectedProduct.cost / 100).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <button
                onClick={() => handleLogWaste(selectedProduct)}
                className="btn-outline flex items-center justify-center gap-2 text-sm"
              >
                <Trash2 size={16} /> Log waste
              </button>
              <button
                onClick={() => handleSellOne(selectedProduct)}
                className="btn-outline flex items-center justify-center gap-2 text-sm"
              >
                <DollarSign size={16} /> Sell 1
              </button>
            </div>

            <button
              onClick={() => setSelectedProduct(null)}
              className="btn-ghost flex items-center justify-center gap-2 w-full text-sm"
            >
              <QrCode size={16} /> Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function PackageIcon() {
  return (
    <svg
      className="w-5 h-5 text-on-surface-variant"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
      />
    </svg>
  );
}
