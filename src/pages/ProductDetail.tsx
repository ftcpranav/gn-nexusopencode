import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { DollarSign, Pencil, Plus, Trash2 } from "lucide-react";
import { useStore } from "../contexts/DataProvider";
import { useStoreData } from "../hooks/useStoreData";
import { PageHeader } from "../components/PageHeader";
import { InlineMessage } from "../components/InlineMessage";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { daysToExpiry, todayIso, addDays } from "../core/date";
import {
  formatDateBySetting,
  formatMoney,
  formatMoneyInput,
  parseMoneyInput,
  parseNonNegativeNumber,
} from "../lib/format";

type Message = { tone: "success" | "error"; text: string } | null;

export function ProductDetail() {
  const { id } = useParams<{ id: string }>();
  const { store } = useStore();
  const navigate = useNavigate();

  const { data, loading, error, reload } = useStoreData(async () => {
    if (!id) return null;
    const [product, batches, suppliers, settings] = await Promise.all([
      store.getProduct(id),
      store.getBatches(id),
      store.getSuppliers(),
      store.getSettings(),
    ]);
    return { product, batches, suppliers, settings };
  }, [id]);

  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [addQty, setAddQty] = useState("");
  const [addExpiry, setAddExpiry] = useState(addDays(todayIso(), 7));
  const [addCost, setAddCost] = useState("");

  const [editingBatchId, setEditingBatchId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState("");
  const [editExpiry, setEditExpiry] = useState("");

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  if (loading && !data) {
    return (
      <div className="card text-center py-8">
        <p className="text-base text-on-surface-variant">Loading item…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <PageHeader title="Stock" back={{ to: "/stock", label: "Stock" }} />
        <InlineMessage tone="error">
          <p>Could not load item: {error}</p>
          <button type="button" className="btn-outline mt-3" onClick={() => void reload()}>
            Try again
          </button>
        </InlineMessage>
      </div>
    );
  }

  const product = data?.product ?? null;
  if (!product) {
    return (
      <div className="space-y-4">
        <PageHeader title="Item not found" back={{ to: "/stock", label: "Stock" }} />
        <InlineMessage tone="error">
          This product may have been deleted.
        </InlineMessage>
      </div>
    );
  }

  const batches = data?.batches ?? [];
  const suppliers = data?.suppliers ?? [];
  const settings = data?.settings ?? null;
  const totalStock = batches.reduce((sum, b) => sum + b.quantity, 0);
  const supplierName =
    suppliers.find((s) => s.id === product.supplierId)?.name ?? "No supplier";
  const warningDays = settings?.expiryWarningDays ?? 3;

  const openAddForm = () => {
    setAddOpen(true);
    setAddQty("");
    setAddExpiry(addDays(todayIso(), 7));
    setAddCost(formatMoneyInput(product.cost));
    setMessage(null);
  };

  const handleSellOne = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await store.recordSale(product.id, 1, product.price);
      setMessage({ tone: "success", text: "Recorded a sale of 1 unit." });
    } catch (err) {
      setMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not record sale.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleLogWasteOne = async () => {
    const batch = batches
      .filter((b) => b.quantity >= 1)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))[0];
    if (!batch) {
      setMessage({ tone: "error", text: "No stock available to log as waste." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await store.logWaste(product.id, batch.id, 1, "Spoilage", batch.costPerUnit);
      setMessage({ tone: "success", text: "Logged 1 unit of waste from the soonest-expiring batch." });
    } catch (err) {
      setMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not log waste.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddBatch = async () => {
    const qty = parseNonNegativeNumber(addQty);
    if (qty === null || qty <= 0) {
      setMessage({ tone: "error", text: "Quantity must be greater than 0." });
      return;
    }
    if (!addExpiry) {
      setMessage({ tone: "error", text: "Expiry date is required." });
      return;
    }
    const cost = parseMoneyInput(addCost);
    if (cost === null) {
      setMessage({ tone: "error", text: "Enter a valid cost per unit." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await store.createBatch({
        productId: product.id,
        quantity: qty,
        expiryDate: addExpiry,
        receivedAt: Date.now(),
        costPerUnit: cost,
        source: "adjustment",
      });
      setAddOpen(false);
      setMessage({ tone: "success", text: `Added ${qty} ${product.unit} to stock.` });
    } catch (err) {
      setMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not add batch.",
      });
    } finally {
      setBusy(false);
    }
  };

  const startEditBatch = (batchId: string, qty: number, expiryDate: string) => {
    setEditingBatchId(batchId);
    setEditQty(String(qty));
    setEditExpiry(expiryDate);
    setMessage(null);
  };

  const handleSaveBatch = async (batchId: string) => {
    const qty = parseNonNegativeNumber(editQty);
    if (qty === null) {
      setMessage({ tone: "error", text: "Quantity must be 0 or more." });
      return;
    }
    if (!editExpiry) {
      setMessage({ tone: "error", text: "Expiry date is required." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await store.updateBatch(batchId, { quantity: qty, expiryDate: editExpiry });
      setEditingBatchId(null);
      setMessage({ tone: "success", text: "Batch updated." });
    } catch (err) {
      setMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not update batch.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await store.deleteProduct(product.id);
      navigate("/stock", { replace: true });
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete item.");
      setDeleting(false);
    }
  };

  const expiryLabel = (expiryDate: string) => {
    const dte = daysToExpiry(expiryDate, todayIso());
    if (dte < 0) return "Expired";
    if (dte === 0) return "Expires today";
    if (dte <= warningDays) return `Expires in ${dte} day${dte === 1 ? "" : "s"}`;
    return null;
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader
        title={product.name}
        subtitle={[product.sku, product.category, product.unit]
          .filter(Boolean)
          .join(" · ")}
        back={{ to: "/stock", label: "Stock" }}
      >
        <Link to={`/stock/${product.id}/edit`} className="btn-outline">
          <Pencil size={18} className="mr-2" /> Edit item
        </Link>
        <button
          type="button"
          className="btn-ghost text-error"
          onClick={() => {
            setDeleteError(null);
            setConfirmDelete(true);
          }}
        >
          <Trash2 size={18} className="mr-2" /> Delete
        </button>
      </PageHeader>

      {message && <InlineMessage tone={message.tone}>{message.text}</InlineMessage>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card">
          <p className="text-sm text-on-surface-variant">Current stock</p>
          <p className="text-2xl font-semibold text-on-background mt-1">
            {totalStock} <span className="text-base font-normal text-on-surface-variant">{product.unit}</span>
          </p>
          {totalStock <= product.lowStockBuffer && (
            <p className="text-sm text-error mt-1">At or below low stock buffer</p>
          )}
        </div>
        <div className="card">
          <p className="text-sm text-on-surface-variant">Low stock buffer</p>
          <p className="text-2xl font-semibold text-on-background mt-1">
            {product.lowStockBuffer}
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-on-surface-variant">Selling price</p>
          <p className="text-2xl font-semibold text-on-background mt-1">
            {formatMoney(product.price)}
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-on-surface-variant">Cost per unit</p>
          <p className="text-2xl font-semibold text-on-background mt-1">
            {formatMoney(product.cost)}
          </p>
        </div>
      </div>

      <div className="card p-4 sm:p-5 space-y-4">
        <h2 className="text-lg font-semibold text-on-background">Details</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-base">
          <div className="flex justify-between gap-4 sm:col-span-2">
            <dt className="text-on-surface-variant">Supplier</dt>
            <dd className="text-on-background text-right">{supplierName}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-on-surface-variant">SKU</dt>
            <dd className="text-on-background">{product.sku ?? "—"}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-on-surface-variant">Barcode</dt>
            <dd className="text-on-background">{product.barcode ?? "—"}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-on-surface-variant">Pack size</dt>
            <dd className="text-on-background">
              {product.packSize} {product.unit} per pack
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-on-surface-variant">Category</dt>
            <dd className="text-on-background">{product.category ?? "—"}</dd>
          </div>
        </dl>
        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <button
            type="button"
            className="btn-outline sm:flex-1"
            onClick={handleSellOne}
            disabled={busy || totalStock < 1}
          >
            <DollarSign size={18} className="mr-2" /> Record sale (1)
          </button>
          <button
            type="button"
            className="btn-outline sm:flex-1"
            onClick={handleLogWasteOne}
            disabled={busy || totalStock < 1}
          >
            <Trash2 size={18} className="mr-2" /> Log waste (1)
          </button>
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-on-background">
            Batches {batches.length > 0 && <span className="text-on-surface-variant font-normal">({batches.length})</span>}
          </h2>
          {!addOpen && (
            <button type="button" className="btn-primary" onClick={openAddForm}>
              <Plus size={18} className="mr-2" /> Add batch
            </button>
          )}
        </div>

        {addOpen && (
          <div className="card p-4 space-y-4">
            <h3 className="text-base font-semibold text-on-background">Add stock batch</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="batch-qty" className="label">
                  Quantity ({product.unit})
                </label>
                <input
                  id="batch-qty"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  className="input"
                  value={addQty}
                  onChange={(e) => setAddQty(e.target.value)}
                  placeholder="e.g. 10"
                />
              </div>
              <div>
                <label htmlFor="batch-expiry" className="label">
                  Expiry date
                </label>
                <input
                  id="batch-expiry"
                  type="date"
                  className="input"
                  value={addExpiry}
                  onChange={(e) => setAddExpiry(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="batch-cost" className="label">
                  Cost per unit ($)
                </label>
                <input
                  id="batch-cost"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  className="input"
                  value={addCost}
                  onChange={(e) => setAddCost(e.target.value)}
                />
              </div>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                className="btn-outline"
                onClick={() => setAddOpen(false)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleAddBatch()}
                disabled={busy}
              >
                {busy ? "Adding…" : "Add batch"}
              </button>
            </div>
          </div>
        )}

        {batches.length === 0 ? (
          <div className="card text-center py-8 space-y-2">
            <p className="text-base text-on-surface-variant">
              No batches yet. Add stock to start tracking this item.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {batches.map((batch) => {
              const isEditing = editingBatchId === batch.id;
              const warning = batch.quantity > 0 ? expiryLabel(batch.expiryDate) : null;
              return (
                <div key={batch.id} className="card p-4">
                  {isEditing ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor={`edit-qty-${batch.id}`} className="label">
                            Quantity ({product.unit})
                          </label>
                          <input
                            id={`edit-qty-${batch.id}`}
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="any"
                            className="input"
                            value={editQty}
                            onChange={(e) => setEditQty(e.target.value)}
                          />
                        </div>
                        <div>
                          <label htmlFor={`edit-expiry-${batch.id}`} className="label">
                            Expiry date
                          </label>
                          <input
                            id={`edit-expiry-${batch.id}`}
                            type="date"
                            className="input"
                            value={editExpiry}
                            onChange={(e) => setEditExpiry(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                        <button
                          type="button"
                          className="btn-outline"
                          onClick={() => setEditingBatchId(null)}
                          disabled={busy}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => void handleSaveBatch(batch.id)}
                          disabled={busy}
                        >
                          {busy ? "Saving…" : "Save batch"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-base font-medium text-on-background">
                          Expires {formatDateBySetting(batch.expiryDate, settings?.dateFormat)}
                        </div>
                        <div className="text-sm text-on-surface-variant mt-0.5">
                          {formatMoney(batch.costPerUnit)} per {product.unit} · {batch.source}
                        </div>
                        {warning && (
                          <div className={`text-sm mt-1 ${warning === "Expired" ? "text-error" : "text-amber-400"}`}>
                            {warning}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-right mr-2">
                          <div className="text-lg font-semibold text-on-background">
                            {batch.quantity}
                          </div>
                          <div className="text-sm text-on-surface-variant">{product.unit}</div>
                        </div>
                        <button
                          type="button"
                          className="btn-ghost px-3"
                          onClick={() => startEditBatch(batch.id, batch.quantity, batch.expiryDate)}
                          aria-label={`Edit batch expiring ${batch.expiryDate}`}
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${product.name}?`}
        message="This removes the product and all of its batches. This cannot be undone."
        confirmLabel="Delete item"
        busy={deleting}
        error={deleteError}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void handleDelete()}
      />
      {busy && (
        <p className="sr-only" role="status">
          Working…
        </p>
      )}
    </div>
  );
}
