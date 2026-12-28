import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Pencil, Plus, Trash2, Truck, Send } from "lucide-react";
import { useStore } from "../contexts/DataProvider";
import { useStoreData } from "../hooks/useStoreData";
import { PageHeader } from "../components/PageHeader";
import { InlineMessage } from "../components/InlineMessage";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { formatDeliveryDays } from "../core/supplier-days";
import {
  formatMoney,
  formatMoneyInput,
  formatDateBySetting,
  parseMoneyInput,
  parseNonNegativeNumber,
} from "../lib/format";
import type { Order, OrderLine } from "../core/types";

type Message = { tone: "success" | "error" | "info"; text: string } | null;

const STATUS_LABEL: Record<Order["status"], string> = {
  draft: "Draft",
  sent: "Awaiting delivery",
  received: "Received",
  cancelled: "Cancelled",
};

export function OrderDetail() {
  const { id } = useParams<{ id: string }>();
  const { store } = useStore();

  const { data, loading, error, reload } = useStoreData(async () => {
    if (!id) return null;
    const [order, lines, products, suppliers, settings] = await Promise.all([
      store.getOrder(id),
      store.getOrderLines(id),
      store.getProducts(),
      store.getSuppliers(),
      store.getSettings(),
    ]);
    return { order, lines, products, suppliers, settings };
  }, [id]);

  const [stage, setStage] = useState<"edit" | "review">("edit");
  const [justSent, setJustSent] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);

  const [adding, setAdding] = useState(false);
  const [newProductId, setNewProductId] = useState("");
  const [newQty, setNewQty] = useState("1");
  const [newCost, setNewCost] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState("");
  const [editCost, setEditCost] = useState("");

  const [removeTarget, setRemoveTarget] = useState<OrderLine | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  if (loading && !data) {
    return (
      <div className="card text-center py-8">
        <p className="text-base text-on-surface-variant">Loading order…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <PageHeader title="Order" back={{ to: "/orders", label: "Orders" }} />
        <InlineMessage tone="error">
          <p>Could not load order: {error}</p>
          <button type="button" className="btn-outline mt-3" onClick={() => void reload()}>
            Try again
          </button>
        </InlineMessage>
      </div>
    );
  }

  const order = data?.order ?? null;
  if (!order) {
    return (
      <div className="space-y-4">
        <PageHeader title="Order not found" back={{ to: "/orders", label: "Orders" }} />
        <InlineMessage tone="error">This order no longer exists.</InlineMessage>
      </div>
    );
  }

  const lines = data?.lines ?? [];
  const products = (data?.products ?? []).slice().sort((a, b) => a.name.localeCompare(b.name));
  const suppliers = data?.suppliers ?? [];
  const settings = data?.settings ?? null;
  const supplier = suppliers.find((s) => s.id === order.supplierId) ?? null;
  const supplierName = supplier?.name ?? "Supplier";
  const productById = new Map((data?.products ?? []).map((p) => [p.id, p]));
  const productName = (productId: string) => productById.get(productId)?.name ?? "Unknown item";
  const unitFor = (productId: string) => productById.get(productId)?.unit ?? "unit";

  const isDraft = order.status === "draft" && !justSent;
  const isSent = order.status === "sent" || justSent;
  const isReceived = order.status === "received";
  const belowMinimum = supplier ? supplier.minOrder > order.total : false;

  const openAddForm = () => {
    setAdding(true);
    setEditingId(null);
    setMessage(null);
    if (!newProductId && products.length > 0) {
      handleSelectProduct(products[0].id);
    }
  };

  function handleSelectProduct(productId: string) {
    setNewProductId(productId);
    const product = productById.get(productId);
    if (product) setNewCost(formatMoneyInput(product.cost));
  }

  const handleAddLine = async () => {
    setMessage(null);
    if (!newProductId) {
      setMessage({ tone: "error", text: "Choose a product to add." });
      return;
    }
    const qty = parseNonNegativeNumber(newQty);
    if (qty === null || qty <= 0) {
      setMessage({ tone: "error", text: "Quantity must be greater than 0." });
      return;
    }
    const unitCost = parseMoneyInput(newCost);
    if (unitCost === null) {
      setMessage({ tone: "error", text: "Enter a valid unit cost (e.g. 2.50)." });
      return;
    }
    setBusy(true);
    try {
      await store.addOrderLine(order.id, newProductId, qty, unitCost);
      setAdding(false);
      setNewProductId("");
      setNewQty("1");
      setNewCost("");
      setMessage({ tone: "success", text: "Item added to order." });
    } catch (err) {
      setMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not add item.",
      });
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (line: OrderLine) => {
    setEditingId(line.id);
    setAdding(false);
    setEditQty(String(line.qty));
    setEditCost(formatMoneyInput(line.unitCost));
    setMessage(null);
  };

  const handleSaveEdit = async (line: OrderLine) => {
    setMessage(null);
    const qty = parseNonNegativeNumber(editQty);
    if (qty === null || qty <= 0) {
      setMessage({ tone: "error", text: "Quantity must be greater than 0." });
      return;
    }
    const unitCost = parseMoneyInput(editCost);
    if (unitCost === null) {
      setMessage({ tone: "error", text: "Enter a valid unit cost (e.g. 2.50)." });
      return;
    }
    setBusy(true);
    try {
      await store.updateOrderLine(line.id, { qty, unitCost });
      setEditingId(null);
      setMessage({ tone: "success", text: "Line updated." });
    } catch (err) {
      setMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not update line.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveLine = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    setRemoveError(null);
    try {
      await store.removeOrderLine(removeTarget.id);
      setRemoveTarget(null);
      setMessage({ tone: "success", text: "Item removed from order." });
    } catch (err) {
      setRemoveError(err instanceof Error ? err.message : "Could not remove item.");
    } finally {
      setRemoving(false);
    }
  };

  const handleSend = async () => {
    setMessage(null);
    setBusy(true);
    try {
      await store.sendOrder(order.id);
      setJustSent(true);
      setStage("edit");
      setMessage({ tone: "success", text: "Order sent to supplier." });
    } catch (err) {
      setMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not send order.",
      });
    } finally {
      setBusy(false);
    }
  };

  const renderLineQty = (line: OrderLine) => (
    <span className="text-sm text-on-surface-variant">
      {line.qty} × {formatMoney(line.unitCost)} / {unitFor(line.productId)}
    </span>
  );

  const subtitle = `${supplierName} · ${STATUS_LABEL[justSent ? "sent" : order.status]}`;

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader
        title={`Order ${order.number}`}
        subtitle={subtitle}
        back={{ to: "/orders", label: "Orders" }}
      />

      {message && <InlineMessage tone={message.tone}>{message.text}</InlineMessage>}

      {order.status === "cancelled" && (
        <div className="card p-4 sm:p-5 space-y-3">
          <h2 className="text-lg font-semibold text-on-background">Order cancelled</h2>
          <p className="text-base text-on-surface-variant">
            This order was cancelled and can no longer be edited or received.
          </p>
          <Link to="/orders" className="btn-outline inline-flex">
            Back to orders
          </Link>
        </div>
      )}

      {/* ---------------- DRAFT: EDIT ---------------- */}
      {isDraft && stage === "edit" && (
        <>
          <div className="card p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-on-background">{supplierName}</h2>
                {supplier && (
                  <p className="text-sm text-on-surface-variant mt-1">
                    {formatDeliveryDays(supplier.deliveryDays)} · Cutoff {supplier.orderCutoff} ·{" "}
                    {supplier.leadTimeDays} day lead time
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-sm text-on-surface-variant">Order total</p>
                <p className="text-2xl font-semibold text-on-background">
                  {formatMoney(order.total)}
                </p>
              </div>
            </div>
            {belowMinimum && supplier && (
              <InlineMessage tone="info">
                Below {supplier.name}&apos;s minimum order of {formatMoney(supplier.minOrder)}. You
                can still send this order.
              </InlineMessage>
            )}
          </div>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-on-background">
                Items{" "}
                {lines.length > 0 && (
                  <span className="text-on-surface-variant font-normal">({lines.length})</span>
                )}
              </h2>
              {!adding && lines.length > 0 && (
                <button type="button" className="btn-outline" onClick={openAddForm}>
                  <Plus size={18} className="mr-2" /> Add item
                </button>
              )}
            </div>

            {lines.length === 0 && !adding && (
              <div className="card text-center py-8 space-y-3">
                <p className="text-base text-on-surface-variant">
                  No items on this order yet.
                </p>
                <button
                  type="button"
                  className="btn-outline inline-flex"
                  onClick={openAddForm}
                  disabled={products.length === 0}
                >
                  <Plus size={18} className="mr-2" /> Add first item
                </button>
                {products.length === 0 && (
                  <p className="text-sm text-on-surface-variant">
                    Add products in Stock before creating an order.{" "}
                    <Link to="/stock/new" className="text-primary underline">
                      Add a product
                    </Link>
                  </p>
                )}
              </div>
            )}

            {lines.length > 0 && (
              <div className="space-y-2">
                {lines.map((line) => {
                  const isEditing = editingId === line.id;
                  return (
                    <div key={line.id} className="card p-4">
                      {isEditing ? (
                        <div className="space-y-3">
                          <p className="text-base font-medium text-on-background">
                            {productName(line.productId)}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label
                                htmlFor={`edit-qty-${line.id}`}
                                className="label"
                              >
                                Quantity ({unitFor(line.productId)})
                              </label>
                              <input
                                id={`edit-qty-${line.id}`}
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
                              <label
                                htmlFor={`edit-cost-${line.id}`}
                                className="label"
                              >
                                Unit cost ($)
                              </label>
                              <input
                                id={`edit-cost-${line.id}`}
                                type="number"
                                inputMode="decimal"
                                min={0}
                                step="0.01"
                                className="input"
                                value={editCost}
                                onChange={(e) => setEditCost(e.target.value)}
                              />
                            </div>
                          </div>
                          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                            <button
                              type="button"
                              className="btn-outline"
                              onClick={() => setEditingId(null)}
                              disabled={busy}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              className="btn-primary"
                              onClick={() => void handleSaveEdit(line)}
                              disabled={busy}
                            >
                              {busy ? "Saving…" : "Save line"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-base font-medium text-on-background truncate">
                              {productName(line.productId)}
                            </p>
                            {renderLineQty(line)}
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <div className="text-right mr-1">
                              <p className="text-base font-semibold text-on-background">
                                {formatMoney(line.qty * line.unitCost)}
                              </p>
                            </div>
                            <button
                              type="button"
                              className="btn-ghost px-3"
                              onClick={() => startEdit(line)}
                              aria-label={`Edit ${productName(line.productId)}`}
                            >
                              <Pencil size={18} />
                            </button>
                            <button
                              type="button"
                              className="btn-ghost px-3 text-error"
                              onClick={() => {
                                setRemoveError(null);
                                setRemoveTarget(line);
                              }}
                              aria-label={`Remove ${productName(line.productId)}`}
                            >
                              <Trash2 size={18} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {adding && (
              <div className="card p-4 space-y-4">
                <h3 className="text-base font-semibold text-on-background">Add item</h3>
                <div>
                  <label htmlFor="add-line-product" className="label">
                    Product
                  </label>
                  <select
                    id="add-line-product"
                    className="input"
                    value={newProductId}
                    onChange={(e) => handleSelectProduct(e.target.value)}
                  >
                    <option value="">Select a product</option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name} ({product.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="add-line-qty" className="label">
                      Quantity{" "}
                      {newProductId && (
                        <span className="font-normal">({unitFor(newProductId)})</span>
                      )}
                    </label>
                    <input
                      id="add-line-qty"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      className="input"
                      value={newQty}
                      onChange={(e) => setNewQty(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="add-line-cost" className="label">
                      Unit cost ($)
                    </label>
                    <input
                      id="add-line-cost"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.01"
                      className="input"
                      value={newCost}
                      onChange={(e) => setNewCost(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => setAdding(false)}
                    disabled={busy}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => void handleAddLine()}
                    disabled={busy}
                  >
                    {busy ? "Adding…" : "Add line"}
                  </button>
                </div>
              </div>
            )}
          </section>

          <div className="card p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-sm text-on-surface-variant">Order total</p>
              <p className="text-2xl font-semibold text-on-background">
                {formatMoney(order.total)}
              </p>
            </div>
            <button
              type="button"
              className="btn-primary w-full sm:w-auto"
              onClick={() => {
                setMessage(null);
                setStage("review");
              }}
              disabled={lines.length === 0}
            >
              <Send size={18} className="mr-2" /> Review &amp; send
            </button>
          </div>
        </>
      )}

      {/* ---------------- DRAFT: REVIEW & SEND ---------------- */}
      {isDraft && stage === "review" && (
        <>
          <div className="card p-4 sm:p-5 space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-on-background">Review order</h2>
              <p className="text-base text-on-surface-variant mt-1">
                Check the items and quantities before sending to {supplierName}.
              </p>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-base">
              <div className="flex justify-between gap-4">
                <dt className="text-on-surface-variant">Supplier</dt>
                <dd className="text-on-background text-right">{supplierName}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-on-surface-variant">Delivery days</dt>
                <dd className="text-on-background text-right">
                  {supplier ? formatDeliveryDays(supplier.deliveryDays) : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-on-surface-variant">Order cutoff</dt>
                <dd className="text-on-background text-right">
                  {supplier?.orderCutoff ?? "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-on-surface-variant">Lead time</dt>
                <dd className="text-on-background text-right">
                  {supplier ? `${supplier.leadTimeDays} day${supplier.leadTimeDays === 1 ? "" : "s"}` : "—"}
                </dd>
              </div>
            </dl>

            <div className="border-t border-outline pt-3 space-y-2">
              {lines.map((line) => (
                <div key={line.id} className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-base text-on-background">{productName(line.productId)}</p>
                    {renderLineQty(line)}
                  </div>
                  <p className="text-base font-medium text-on-background flex-shrink-0">
                    {formatMoney(line.qty * line.unitCost)}
                  </p>
                </div>
              ))}
            </div>

            <div className="border-t border-outline pt-3 flex items-center justify-between gap-4">
              <span className="text-base font-medium text-on-background">Total</span>
              <span className="text-xl font-semibold text-on-background">
                {formatMoney(order.total)}
              </span>
            </div>

            {belowMinimum && supplier && (
              <InlineMessage tone="info">
                Below {supplier.name}&apos;s minimum order of {formatMoney(supplier.minOrder)}. You
                can still send this order.
              </InlineMessage>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              className="btn-outline w-full sm:w-auto"
              onClick={() => setStage("edit")}
              disabled={busy}
            >
              Back to edit
            </button>
            <button
              type="button"
              className="btn-primary w-full sm:w-auto"
              onClick={() => void handleSend()}
              disabled={busy}
            >
              <Send size={18} className="mr-2" />
              {busy ? "Sending…" : "Send order"}
            </button>
          </div>
        </>
      )}

      {/* ---------------- SENT: AWAITING DELIVERY ---------------- */}
      {isSent && (
        <>
          <div className="card p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-on-background">{supplierName}</h2>
                <p className="text-sm text-on-surface-variant mt-1">
                  {supplier ? formatDeliveryDays(supplier.deliveryDays) : ""}
                  {order.expectedDate
                    ? ` · Expected ${formatDateBySetting(order.expectedDate, settings?.dateFormat)}`
                    : " · Expected date set when sent"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm text-on-surface-variant">Order total</p>
                <p className="text-2xl font-semibold text-on-background">
                  {formatMoney(order.total)}
                </p>
              </div>
            </div>

            <div className="border-t border-outline pt-3 space-y-2">
              {lines.map((line) => (
                <div key={line.id} className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-base text-on-background">{productName(line.productId)}</p>
                    {renderLineQty(line)}
                  </div>
                  <p className="text-base font-medium text-on-background flex-shrink-0">
                    {formatMoney(line.qty * line.unitCost)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Link to="/orders" className="btn-outline w-full sm:w-auto text-center">
              Back to orders
            </Link>
            <Link
              to={`/orders/${order.id}/receive`}
              className="btn-primary w-full sm:w-auto"
            >
              <Truck size={18} className="mr-2" /> Check in delivery
            </Link>
          </div>
        </>
      )}

      {/* ---------------- RECEIVED ---------------- */}
      {isReceived && (
        <div className="card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-on-background">{supplierName}</h2>
              <p className="text-sm text-on-surface-variant mt-1">
                {order.expectedDate
                  ? `Expected ${formatDateBySetting(order.expectedDate, settings?.dateFormat)}`
                  : "Delivery checked in"}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm text-on-surface-variant">Order total</p>
              <p className="text-2xl font-semibold text-on-background">
                {formatMoney(order.total)}
              </p>
            </div>
          </div>

          <div className="border-t border-outline pt-3 space-y-3">
            {lines.map((line) => {
              const shortBy = Math.max(0, line.qty - line.receivedQty);
              return (
                <div key={line.id} className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-base text-on-background">{productName(line.productId)}</p>
                    <p className="text-sm text-on-surface-variant">
                      Ordered {line.qty} · Received {line.receivedQty} {unitFor(line.productId)}
                    </p>
                    {shortBy > 0 && (
                      <span className="inline-flex mt-1 items-center text-sm font-medium px-2 py-0.5 rounded-full bg-amber-400/10 text-amber-400 border border-amber-400/30">
                        Short by {shortBy}
                      </span>
                    )}
                  </div>
                  <p className="text-base font-medium text-on-background flex-shrink-0">
                    {formatMoney(line.qty * line.unitCost)}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="pt-1">
            <Link to="/orders" className="btn-outline inline-flex">
              Back to orders
            </Link>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={removeTarget !== null}
        title="Remove item?"
        message={
          removeTarget
            ? `Remove ${productName(removeTarget.productId)} from this order?`
            : ""
        }
        confirmLabel="Remove item"
        busy={removing}
        error={removeError}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => void handleRemoveLine()}
      />
    </div>
  );
}
