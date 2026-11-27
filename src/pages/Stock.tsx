import { useState, useEffect } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Search, Plus, Trash2, Edit3, QrCode, AlertTriangle, Clock } from "lucide-react";

export function Stock({ storeId }: { storeId: string | null }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "low" | "expiring">("all");
  const [selectedProduct, setSelectedProduct] = useState<any>(null);

  const products = useQuery(api.products.listByStore, { storeId: storeId || "" });
  const stockByProduct = useQuery(api.stock.getStockByProduct, {
    storeId: storeId || "",
    productId: "",
  });
  const logWaste = useMutation(api.stock.logWaste);

  const filteredProducts = (products || []).filter((p: any) => {
    const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (filter === "all") return true;
    if (filter === "low") return true; // Would check against lowStockBuffer
    if (filter === "expiring") return true; // Would check batch expiry
    return true;
  });

  if (!storeId) {
    return <div className="text-center py-20">No store selected</div>;
  }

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
            onClick={() => setFilter(chip.value as any)}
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
          filteredProducts.map((product: any) => (
            <div
              key={product._id}
              className="card flex items-center justify-between p-3 cursor-pointer hover:bg-surface-bright transition-colors border-transparent hover:border-primary/50 group"
              onClick={() => setSelectedProduct(product)}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-surface-bright flex items-center justify-center">
                  <Package size={20} className="text-on-surface-variant" />
                </div>
                <div>
                  <div className="text-sm font-medium text-on-background group-hover:text-primary transition-colors">
                    {product.name}
                  </div>
                  <div className="text-xs text-on-surface-variant">
                    {product.sku} • {product.unit}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4 text-right">
                <div className="text-right">
                  <span className="text-sm font-medium text-on-background">0</span>
                  <span className="text-xs text-on-surface-variant block">
                    {product.unit}
                  </span>
                </div>
                {product.lowStockBuffer && (
                  <AlertTriangle
                    size={14}
                    className="text-error"
                    title="Low stock"
                  />
                )}
              </div>
            </div>
          ))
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
              {selectedProduct.sku} • {selectedProduct.unit}
            </p>

            <div className="space-y-3 mb-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-on-surface-variant">Current stock</span>
                <span className="text-sm font-medium text-on-background">0</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-on-surface-variant">Low stock buffer</span>
                <span className="text-sm text-on-surface-variant">{selectedProduct.lowStockBuffer}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <button
                onClick={() => {}}
                className="btn-outline flex items-center justify-center gap-2 text-sm"
              >
                <Trash2 size={16} /> Log waste
              </button>
              <button
                onClick={() => {}}
                className="btn-outline flex items-center justify-center gap-2 text-sm"
              >
                <Edit3 size={16} /> Adjust stock
              </button>
            </div>

            <button
              onClick={() => {}}
              className="btn-ghost flex items-center justify-center gap-2 w-full text-sm"
            >
              <QrCode size={16} /> Print QR label
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
