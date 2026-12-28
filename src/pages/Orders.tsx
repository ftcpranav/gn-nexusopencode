import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Send, ShoppingCart, Truck } from "lucide-react";
import { useStore } from "../contexts/DataProvider";
import { useStoreData } from "../hooks/useStoreData";
import { PageHeader } from "../components/PageHeader";
import { InlineMessage } from "../components/InlineMessage";
import { formatMoney, formatDateBySetting } from "../lib/format";
import type { Order } from "../core/types";

type Tab = "draft" | "sent" | "received";

const STATUS_LABEL: Record<Order["status"], string> = {
  draft: "Draft",
  sent: "Awaiting delivery",
  received: "Received",
  cancelled: "Cancelled",
};

const STATUS_CLASS: Record<Order["status"], string> = {
  draft: "bg-surface-bright text-on-surface border-outline",
  sent: "bg-primary/10 text-primary border-primary/40",
  received: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
  cancelled: "bg-error/10 text-error border-error/30",
};

export function Orders({ storeId: _storeId }: { storeId: string | null }) {
  const { store } = useStore();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("draft");
  const [createOpen, setCreateOpen] = useState(false);
  const [newSupplier, setNewSupplier] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const { data, loading, error, reload } = useStoreData(async () => {
    const [orders, suppliers, settings] = await Promise.all([
      store.getOrders(),
      store.getSuppliers(),
      store.getSettings(),
    ]);
    return { orders, suppliers, settings };
  }, []);

  const orders = data?.orders ?? [];
  const suppliers = data?.suppliers ?? [];
  const settings = data?.settings ?? null;

  const byTab = (status: Tab) => orders.filter((o) => o.status === status);
  const draftOrders = byTab("draft");
  const sentOrders = byTab("sent");
  const receivedOrders = byTab("received");
  const openValue =
    [...draftOrders, ...sentOrders].reduce((sum, o) => sum + o.total, 0);

  const supplierName = (supplierId: string) =>
    suppliers.find((s) => s.id === supplierId)?.name ?? "Supplier";

  const openCreate = () => {
    setNewSupplier("");
    setCreateError(null);
    setCreateOpen(true);
  };

  const handleCreateDraft = async () => {
    if (!newSupplier) return;
    setCreating(true);
    setCreateError(null);
    try {
      const orderId = await store.createDraftOrder(newSupplier);
      setCreateOpen(false);
      navigate(`/orders/${orderId}`);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Could not create draft order.");
    } finally {
      setCreating(false);
    }
  };

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "draft", label: `Drafts (${draftOrders.length})` },
    { id: "sent", label: `Awaiting delivery (${sentOrders.length})` },
    { id: "received", label: `Received (${receivedOrders.length})` },
  ];

  const currentOrders = tab === "draft" ? draftOrders : tab === "sent" ? sentOrders : receivedOrders;

  return (
    <div className="space-y-5">
      <PageHeader title="Orders" subtitle="Manage purchase orders and deliveries">
        <button type="button" onClick={openCreate} className="btn-primary">
          <Plus size={18} className="mr-2" /> New order
        </button>
      </PageHeader>

      {loading && !data && (
        <div className="card text-center py-8">
          <p className="text-base text-on-surface-variant">Loading orders…</p>
        </div>
      )}

      {error && (
        <InlineMessage tone="error">
          <p>Could not load orders: {error}</p>
          <button type="button" className="btn-outline mt-3" onClick={() => void reload()}>
            Try again
          </button>
        </InlineMessage>
      )}

      {data && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="card p-4">
              <p className="text-sm text-on-surface-variant">Draft orders</p>
              <p className="text-2xl font-semibold text-on-background mt-1">
                {draftOrders.length}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-sm text-on-surface-variant">Awaiting delivery</p>
              <p className="text-2xl font-semibold text-on-background mt-1">
                {sentOrders.length}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-sm text-on-surface-variant">Open order value</p>
              <p className="text-2xl font-semibold text-on-background mt-1">
                {formatMoney(openValue)}
              </p>
            </div>
          </div>

          <div
            className="flex gap-2 overflow-x-auto pb-1"
            role="group"
            aria-label="Filter orders"
          >
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                aria-pressed={tab === t.id}
                className={`min-h-[44px] px-4 rounded-full text-base font-medium border whitespace-nowrap transition-colors ${
                  tab === t.id
                    ? "bg-primary text-on-primary border-primary"
                    : "bg-surface border-outline text-on-surface-variant hover:bg-surface-bright"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {currentOrders.length === 0 ? (
            <div className="card text-center py-10 space-y-3">
              <ShoppingCart size={32} className="mx-auto text-on-surface-variant" />
              <h2 className="text-xl font-semibold text-on-background">
                {tab === "draft"
                  ? "No draft orders"
                  : tab === "sent"
                    ? "No orders awaiting delivery"
                    : "No received orders yet"}
              </h2>
              <p className="text-base text-on-surface-variant">
                {tab === "draft"
                  ? "Create a draft order to plan your next supplier purchase."
                  : tab === "sent"
                    ? "Sent orders waiting for delivery will appear here."
                    : "Checked-in deliveries will appear here once received."}
              </p>
              {tab === "draft" && (
                <button type="button" onClick={openCreate} className="btn-primary inline-flex">
                  <Plus size={18} className="mr-2" /> Create draft order
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {currentOrders.map((order) => (
                <div key={order.id} className="card p-4">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-semibold text-on-background">
                          {order.number}
                        </span>
                        <span
                          className={`text-sm font-medium px-2.5 py-0.5 rounded-full border ${STATUS_CLASS[order.status]}`}
                        >
                          {STATUS_LABEL[order.status]}
                        </span>
                      </div>
                      <p className="text-base text-on-surface-variant mt-1">
                        {supplierName(order.supplierId)}
                      </p>
                      <p className="text-sm text-on-surface-variant mt-1">
                        {formatMoney(order.total)}
                        {order.expectedDate
                          ? ` · Expected ${formatDateBySetting(order.expectedDate, settings?.dateFormat)}`
                          : " · Expected date set when sent"}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 sm:justify-end">
                      <Link to={`/orders/${order.id}`} className="btn-outline flex-1 sm:flex-none">
                        {order.status === "draft" ? (
                          <>
                            <Send size={18} className="mr-2" /> Review order
                          </>
                        ) : (
                          "View order"
                        )}
                      </Link>
                      {order.status === "sent" && (
                        <Link
                          to={`/orders/${order.id}/receive`}
                          className="btn-primary flex-1 sm:flex-none"
                        >
                          <Truck size={18} className="mr-2" /> Check in delivery
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {createOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-order-title"
        >
          <div className="bg-surface-container rounded-xl border border-outline w-full max-w-md p-5 space-y-4">
            <h2 id="new-order-title" className="text-xl font-semibold text-on-background">
              New order
            </h2>

            {createError && <InlineMessage tone="error">{createError}</InlineMessage>}

            {suppliers.length === 0 ? (
              <>
                <p className="text-base text-on-surface-variant">
                  You need a supplier before you can create an order.
                </p>
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => setCreateOpen(false)}
                  >
                    Cancel
                  </button>
                  <Link
                    to="/settings/suppliers/new"
                    className="btn-primary"
                    onClick={() => setCreateOpen(false)}
                  >
                    Add supplier
                  </Link>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label htmlFor="order-supplier" className="label">
                    Supplier
                  </label>
                  <select
                    id="order-supplier"
                    value={newSupplier}
                    onChange={(e) => setNewSupplier(e.target.value)}
                    className="input"
                  >
                    <option value="">Select a supplier</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                  <button
                    type="button"
                    className="btn-outline w-full sm:w-auto"
                    onClick={() => setCreateOpen(false)}
                    disabled={creating}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn-primary w-full sm:w-auto"
                    onClick={() => void handleCreateDraft()}
                    disabled={!newSupplier || creating}
                  >
                    {creating ? "Creating…" : "Create draft order"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
