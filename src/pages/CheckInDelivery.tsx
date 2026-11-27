import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Search, Truck, AlertTriangle, Camera, Image, Calendar } from "lucide-react";

export function CheckInDelivery({ storeId }: { storeId: string | null }) {
  const [scanMode, setScanMode] = useState<"camera" | "order">("camera");
  const [barcode, setBarcode] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [receiving, setReceiving] = useState<Record<string, number>>({});

  const draftOrders = useQuery(api.orders.listOrders, {
    storeId: storeId || "",
    status: "draft",
  });
  const addOrderLine = useMutation(api.orders.addOrderLine);
  const receiveDelivery = useMutation(api.stock.receiveDelivery);

  const handleScan = async () => {
    if (!barcode.trim()) return;
    // In a real app, this would look up the product by barcode
    // For now, just add to receiving
    setReceiving({ ...receiving, [barcode]: (receiving[barcode] || 0) + 1 });
  };

  const handleAddToStock = async () => {
    if (!selectedOrder) return;
    // Build lines from receiving state
    const lines = Object.entries(receiving).map(([productId, qty]) => ({
      productId,
      receivedQty: qty as number,
      expiryDate: new Date().toISOString().split("T")[0],
      costPerUnit: 0,
    }));
    // We'd need orderLineIds mapped - for now just call receiveDelivery
    // This is simplified for the beta
  };

  const renderOrderLines = () => {
    if (!selectedOrder) return null;
    return (
      <div className="space-y-3">
        <h3 className="text-sm font-medium text-on-surface-variant">Order lines</h3>
        {selectedOrder.lines?.map((line: any, i: number) => (
          <div key={i} className="flex items-center justify-between p-3 bg-surface border border-outline rounded-lg">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-surface-bright flex items-center justify-center">
                <Search size={16} className="text-on-surface-variant" />
              </div>
              <div>
                <div className="text-sm text-on-background">{line.productName}</div>
                <div className="text-xs text-on-surface-variant">
                  Ordered: {line.qty}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-on-surface-variant">Received</span>
              <input
                type="number"
                value={receiving[line.productId] || ""}
                onChange={(e) =>
                  setReceiving({
                    ...receiving,
                    [line.productId]: parseInt(e.target.value) || 0,
                  })
                }
                className="w-16 p-1 text-xs bg-surface border border-outline rounded text-on-background"
              />
              {receiving[line.productId] &&
                receiving[line.productId] !== line.qty && (
                  <AlertTriangle size={14} className="text-error" />
                )}
            </div>
          </div>
        ))}
        <div className="mt-4">
          <label className="label block">Expiry date (DD/MM/YYYY)</label>
          <input
            type="date"
            className="input"
            defaultValue={new Date().toISOString().split("T")[0]}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold">Check in delivery</h1>
        <p className="text-sm text-on-surface-variant">
          Record received stock against an open order
        </p>
      </div>

      {/* Input mode selector */}
      <div className="flex gap-2">
        <button
          onClick={() => setScanMode("camera")}
          className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
            scanMode === "camera"
              ? "bg-primary border-primary text-on-primary"
              : "border-outline text-on-surface-variant bg-surface hover:bg-surface-bright"
          }`}
        >
          <Camera size={16} className="mr-2" /> Scan barcode
        </button>
        <button
          onClick={() => setScanMode("order")}
          className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
            scanMode === "order"
              ? "bg-primary border-primary text-on-primary"
              : "border-outline text-on-surface-variant bg-surface hover:bg-surface-bright"
          }`}
        >
          <Truck size={16} className="mr-2" /> Pick from order
        </button>
      </div>

      {scanMode === "camera" && (
        <div className="card p-4">
          <div className="space-y-3">
            <div className="relative">
              <input
                type="text"
                placeholder="Scan or type barcode"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                className="input"
              />
              <button
                onClick={handleScan}
                className="absolute right-2 top-2 btn-primary text-xs px-3"
              >
                Add
              </button>
            </div>
            <p className="text-xs text-on-surface-variant">
              Use camera to scan product barcodes, or type manually
            </p>
            {/* Disabled camera button */}
            <button
              disabled
              className="w-full py-3 border border-dashed border-outline rounded-lg text-xs text-on-surface-variant flex items-center justify-center gap-2 opacity-70 cursor-not-allowed mt-2"
            >
              <Camera size={16} /> Use camera (coming soon)
            </button>
          </div>
        </div>
      )}

      {scanMode === "order" && (
        <div className="card p-4">
          <div className="space-y-3">
            <label className="label">Select open order</label>
            <select
              value={selectedOrder?.id || ""}
              onChange={(e) => {
                const id = e.target.value;
                const order = (draftOrders || []).find((o: any) => o.id === id);
                setSelectedOrder(order || null);
              }}
              className="input"
            >
              <option value="">— Select an order —</option>
              {(draftOrders || []).map((order: any) => (
                <option key={order.id} value={order.id}>
                  {order.number}
                </option>
              ))}
            </select>
            {selectedOrder && renderOrderLines()}
          </div>
        </div>
      )}

      {/* Add to stock button */}
      <div className="card">
        <button
          onClick={handleAddToStock}
          disabled={!selectedOrder || Object.keys(receiving).length === 0}
          className="w-full py-3 btn-primary flex items-center justify-center gap-2 text-sm font-medium disabled:opacity-50"
        >
          <Truck size={16} /> Add to stock
        </button>
      </div>

      {/* Disabled packing slip photo */}
      <button
        disabled
        className="w-full py-3 btn-outline flex items-center justify-center gap-2 text-sm font-medium opacity-70 cursor-not-allowed"
      >
        <Image size={16} className="mr-2" />
        Packing slip photo — Coming soon
      </button>
    </div>
  );
}
