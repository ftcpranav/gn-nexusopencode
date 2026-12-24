import { useState, useEffect, useCallback } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { useStore } from "../contexts/DataProvider";
import type { Product, WasteLog as WasteLogType } from "../core/types";

const reasonChips = ["Spoilage", "Damage", "Expired", "Theft", "Other"];

export function WasteLog({ storeId: _storeId }: { storeId: string | null }) {
  const { store } = useStore();
  const [reason, setReason] = useState("");
  const [qty, setQty] = useState("");
  const [productId, setProductId] = useState("");
  const [wasteLogs, setWasteLogs] = useState<WasteLogType[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const load = useCallback(async () => {
    try {
      const [logs, list] = await Promise.all([
        store.getWasteLogs(),
        store.getProducts(),
      ]);
      setWasteLogs(logs);
      setProducts(list);
    } catch {
      // Store not ready
    }
  }, [store]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReasonChip = (r: string) => {
    setReason(r);
  };

  const handleLogWaste = async () => {
    if (!productId || !qty || !reason) return;
    const product = products.find((p) => p.id === productId);
    const qtyNum = parseFloat(qty);
    if (!product || qtyNum <= 0) return;
    try {
      const batches = await store.getBatches(productId);
      const batch = batches
        .filter((b) => b.quantity > 0)
        .sort(
          (a, b) =>
            new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
        )[0];
      await store.logWaste(
        productId,
        batch?.id ?? null,
        Math.min(qtyNum, batch?.quantity ?? qtyNum),
        reason,
        product.cost * qtyNum
      );
      setQty("");
      setReason("");
      setProductId("");
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not log waste");
    }
  };

  const total = wasteLogs.reduce((sum, w) => sum + (w.dollarValue || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold">Waste &amp; spoilage</h1>
          <p className="text-sm text-on-surface-variant">
            Log wasted or spoiled stock
          </p>
        </div>
        <button
          className="btn-primary flex items-center gap-2"
          onClick={() => {
            setReason("Spoilage");
            setProductId(products[0]?.id ?? "");
          }}
        >
          <Plus size={16} /> Quick add
        </button>
      </div>

      {/* Total */}
      <div className="card">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-on-surface-variant">Total waste value</p>
            <p className="text-2xl font-semibold text-on-background">
              ${(total / 100).toFixed(2)}
            </p>
          </div>
          <button
            className="btn-ghost text-xs"
            onClick={() => void load()}
          >
            <RefreshCw size={16} className="mr-1 inline" /> Refresh
          </button>
        </div>
      </div>

      {/* Quick add form */}
      <div className="card p-4">
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {reasonChips.map((r) => (
              <button
                key={r}
                onClick={() => handleReasonChip(r)}
                className={`px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${
                  reason === r
                    ? "bg-primary border-primary text-on-primary"
                    : "border-outline text-on-surface-variant bg-surface hover:bg-surface-bright"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Product</label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="input"
              >
                <option value="">Select product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Qty</label>
              <input
                type="number"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="input"
              />
            </div>
          </div>

          <div>
            <label className="label">Reason</label>
            <p className="text-xs text-on-surface-variant">
              Select a reason chip above
            </p>
          </div>

          <button
            onClick={handleLogWaste}
            disabled={!productId || !qty || !reason}
            className="w-full py-2.5 btn-primary disabled:opacity-50 text-sm font-medium"
          >
            Log waste
          </button>
        </div>
      </div>

      {/* Recent list */}
      <div>
        <h2 className="text-sm font-medium text-on-surface-variant mb-3">
          Recent entries
        </h2>
        <div className="space-y-2">
          {wasteLogs.length === 0 ? (
            <div className="card text-center py-6">
              <p className="text-on-surface-variant">No waste entries yet</p>
            </div>
          ) : (
            wasteLogs.map((w) => (
              <div key={w.id} className="card p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm text-on-background">{w.reason}</div>
                    <div className="text-xs text-on-surface-variant">
                      {new Date(w.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-medium text-on-background">
                      -{w.qty}
                    </div>
                    <div className="text-xs text-on-surface-variant">
                      ${(w.dollarValue / 100).toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
