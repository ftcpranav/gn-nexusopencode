import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Plus, Truck, Mail, Copy, Send } from "lucide-react";

export function Orders({ storeId }: { storeId: string | null }) {
  const [tab, setTab] = useState<"draft" | "sent" | "received">("draft");
  const [createDraftOpen, setCreateDraftOpen] = useState(false);
  const [newSupplier, setNewSupplier] = useState("");

  const draftOrders = useQuery(api.orders.listOrders, {
    storeId: storeId || "",
    status: "draft",
  });
  const sentOrders = useQuery(api.orders.listOrders, {
    storeId: storeId || "",
    status: "sent",
  });
  const receivedOrders = useQuery(api.orders.listOrders, {
    storeId: storeId || "",
    status: "received",
  });

  const createDraftOrder = useMutation(api.orders.createDraftOrder);
  const approveAndSendOrder = useMutation(api.orders.approveAndSendOrder);

  const orders = tab === "draft" ? draftOrders : tab === "sent" ? sentOrders : receivedOrders;

  const handleCreateDraft = async () => {
    if (!newSupplier.trim()) return;
    // For now, just close - supplier selection would come from a dropdown
    setCreateDraftOpen(false);
  };

  const handleSend = async (orderId: string) => {
    await approveAndSendOrder({ storeId: storeId || "", orderId });
  };

  const renderOrderCard = (order: any) => {
    const isDraft = order.status === "draft";
    const isSent = order.status === "sent";

    return (
      <div key={order.id} className="card p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <span className="text-xs font-medium text-on-surface-variant uppercase tracking-wider mb-1">
              Order {order.number}
            </span>
            <span className={`text-xs font-medium rounded-full px-2 py-0.5 ${
              isDraft
                ? "bg-surface-bright text-on-surface"
                : isSent
                  ? "bg-primary/10 text-primary"
                  : "bg-surface-bright text-on-surface"
            }`}>
              {isDraft ? "Draft" : isSent ? "Sent" : "Received"}
            </span>
          </div>
          <span className="text-xs text-on-surface-variant">
            {order.supplierId ? "Supplier" : "—"}
          </span>
        </div>

        <div className="space-y-2 mb-4">
          <div className="text-xs text-on-surface-variant">
            Items: {order.total} • Expected: {order.expectedDate || "—"}
          </div>
        </div>

        <div className="flex gap-2">
          {isDraft && (
            <button
              onClick={() => handleSend(order.id)}
              className="btn-primary flex-1 text-xs"
            >
              <Send size={14} className="mr-1" /> Approve & send
            </button>
          )}
          {isSent && (
            <button
              onClick={() => {}}
              className="btn-outline flex-1 text-xs"
            >
              <Truck size={14} className="mr-1" /> Check in delivery
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold">Orders</h1>
          <p className="text-sm text-on-surface-variant">
            Manage purchase orders with suppliers
          </p>
        </div>
        <button
          onClick={() => setCreateDraftOpen(true)}
          className="btn-primary flex items-center gap-2"
        >
          <Plus size={16} /> New order
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-outline pb-2">
        {["draft", "sent", "received"].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t as any)}
            className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === t
                ? "border-primary text-primary"
                : "border-transparent text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {/* Orders list */}
      <div className="space-y-2">
        {(orders || []).length === 0 ? (
          <div className="card text-center py-8">
            <p className="text-on-surface-variant">
              {tab === "draft"
                ? "No draft orders. Create one to start ordering."
                : tab === "sent"
                  ? "No sent orders yet."
                  : "No received orders."}
            </p>
            {tab === "draft" && (
              <button
                onClick={() => setCreateDraftOpen(true)}
                className="mt-4 btn-primary"
              >
                Create draft order
              </button>
            )}
          </div>
        ) : (
          (orders || []).map(renderOrderCard)
        )}
      </div>

      {/* Create draft order dialog */}
      {createDraftOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-surface-container rounded-xl border border-outline w-full max-w-md p-5">
            <h2 className="text-lg font-semibold text-on-background mb-3">
              New draft order
            </h2>
            <div className="space-y-3">
              <div>
                <label className="label">Supplier</label>
                <input
                  type="text"
                  value={newSupplier}
                  onChange={(e) => setNewSupplier(e.target.value)}
                  placeholder="Select a supplier"
                  className="input"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <button
                onClick={() => setCreateDraftOpen(false)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateDraft}
                className="btn-primary disabled:opacity-50"
                disabled={!newSupplier.trim()}
              >
                Create draft
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
