import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Truck } from "lucide-react";
import { useStore } from "../contexts/DataProvider";
import { useStoreData } from "../hooks/useStoreData";
import { PageHeader } from "../components/PageHeader";
import { InlineMessage } from "../components/InlineMessage";
import { QuantityStepper } from "../components/QuantityStepper";
import { addDays, todayIso } from "../core/date";
import {
  formatMoney,
  formatMoneyInput,
  parseMoneyInput,
} from "../lib/format";
import type { ReceiveResult } from "../core/types";

interface LineState {
  receivedQty: number;
  expiryDate: string;
  cost: string; // dollars input
}

export function ReceiveDelivery() {
  const { id } = useParams<{ id: string }>();
  const { store } = useStore();

  const { data, loading, error, reload } = useStoreData(async () => {
    if (!id) return null;
    const [order, lines, products, suppliers] = await Promise.all([
      store.getOrder(id),
      store.getOrderLines(id),
      store.getProducts(),
      store.getSuppliers(),
    ]);
    return { order, lines, products, suppliers };
  }, [id]);

  const [lineStates, setLineStates] = useState<Record<string, LineState>>({});
  const [initialized, setInitialized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<ReceiveResult | null>(null);

  useEffect(() => {
    if (!data || initialized) return;
    const next: Record<string, LineState> = {};
    const productMap = new Map(data.products.map((p) => [p.id, p]));
    for (const line of data.lines) {
      const product = productMap.get(line.productId);
      const costCents = line.unitCost > 0 ? line.unitCost : product?.cost ?? 0;
      next[line.id] = {
        receivedQty: line.qty,
        expiryDate: addDays(todayIso(), 7),
        cost: formatMoneyInput(costCents),
      };
    }
    setLineStates(next);
    setInitialized(true);
  }, [data, initialized]);

  if (loading && !data) {
    return (
      <div className="card text-center py-8">
        <p className="text-base text-on-surface-variant">Loading delivery…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <PageHeader title="Check in delivery" back={{ to: "/orders", label: "Orders" }} />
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
  const products = data?.products ?? [];
  const suppliers = data?.suppliers ?? [];
  const productById = new Map(products.map((p) => [p.id, p]));
  const productName = (productId: string) => productById.get(productId)?.name ?? "Unknown item";
  const unitFor = (productId: string) => productById.get(productId)?.unit ?? "unit";
  const supplierName =
    suppliers.find((s) => s.id === order.supplierId)?.name ?? "Supplier";

  // Success / result view
  if (result) {
    return (
      <div className="space-y-5 max-w-4xl">
        <PageHeader
          title="Delivery checked in"
          subtitle={`Order ${order.number} · ${supplierName}`}
          back={{ to: `/orders/${order.id}`, label: "Order" }}
        />

        <InlineMessage tone="success">
          Stock has been updated for the received items.
        </InlineMessage>

        {result.shortages.length > 0 ? (
          <div className="card p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <AlertTriangle size={20} className="text-amber-400" />
              <h2 className="text-lg font-semibold text-on-background">
                Short shipment recorded
              </h2>
            </div>
            <ul className="space-y-2">
              {result.shortages.map((shortage, index) => (
                <li
                  key={`${shortage.productId}-${index}`}
                  className="flex items-center justify-between gap-3 text-base"
                >
                  <span className="text-on-background">{productName(shortage.productId)}</span>
                  <span className="text-amber-400 font-medium">
                    Short by {shortage.shortBy} {unitFor(shortage.productId)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-sm text-on-surface-variant">
              The shortages are saved on the order so you can follow up with the supplier.
            </p>
          </div>
        ) : (
          <div className="card p-4 sm:p-5 flex items-center gap-3">
            <CheckCircle2 size={22} className="text-emerald-400 flex-shrink-0" />
            <p className="text-base text-on-background">
              All items were received in full.
            </p>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <Link to={`/orders/${order.id}`} className="btn-outline w-full sm:w-auto text-center">
            View order
          </Link>
          <Link to="/orders" className="btn-primary w-full sm:w-auto text-center">
            Back to orders
          </Link>
        </div>
      </div>
    );
  }

  // Guard: only sent orders can be received
  if (order.status !== "sent") {
    return (
      <div className="space-y-4 max-w-4xl">
        <PageHeader
          title="Check in delivery"
          subtitle={`Order ${order.number} · ${supplierName}`}
          back={{ to: `/orders/${order.id}`, label: "Order" }}
        />
        {order.status === "draft" ? (
          <InlineMessage tone="info">
            <p>This order hasn&apos;t been sent yet. Review and send it before checking in a delivery.</p>
            <Link to={`/orders/${order.id}`} className="btn-outline mt-3 inline-flex">
              Review order
            </Link>
          </InlineMessage>
        ) : order.status === "received" ? (
          <InlineMessage tone="info">
            <p>This delivery has already been checked in.</p>
            <Link to={`/orders/${order.id}`} className="btn-outline mt-3 inline-flex">
              View order
            </Link>
          </InlineMessage>
        ) : (
          <InlineMessage tone="error">This order was cancelled and cannot be received.</InlineMessage>
        )}
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="space-y-4 max-w-4xl">
        <PageHeader
          title="Check in delivery"
          subtitle={`Order ${order.number} · ${supplierName}`}
          back={{ to: `/orders/${order.id}`, label: "Order" }}
        />
        <InlineMessage tone="error">This order has no items to receive.</InlineMessage>
      </div>
    );
  }

  const stateFor = (lineId: string): LineState =>
    lineStates[lineId] ?? {
      receivedQty: 0,
      expiryDate: addDays(todayIso(), 7),
      cost: "0.00",
    };

  const updateLine = (lineId: string, patch: Partial<LineState>) => {
    setLineStates((prev) => {
      const base: LineState = prev[lineId] ?? {
        receivedQty: 0,
        expiryDate: addDays(todayIso(), 7),
        cost: "0.00",
      };
      return { ...prev, [lineId]: { ...base, ...patch } };
    });
  };

  const totalReceived = lines.reduce((sum, line) => sum + stateFor(line.id).receivedQty, 0);
  const shortCount = lines.filter(
    (line) => stateFor(line.id).receivedQty < line.qty
  ).length;

  const handleSubmit = async () => {
    setSubmitError(null);
    const payload = [];
    for (const line of lines) {
      const state = stateFor(line.id);
      const name = productName(line.productId);
      if (!Number.isFinite(state.receivedQty) || state.receivedQty < 0) {
        setSubmitError(`Enter a valid received quantity for ${name}.`);
        return;
      }
      const costPerUnit = parseMoneyInput(state.cost);
      if (costPerUnit === null) {
        setSubmitError(`Enter a valid cost per unit for ${name}.`);
        return;
      }
      if (state.receivedQty > 0 && !state.expiryDate) {
        setSubmitError(`Enter an expiry date for ${name}.`);
        return;
      }
      payload.push({
        orderLineId: line.id,
        productId: line.productId,
        receivedQty: state.receivedQty,
        expiryDate: state.expiryDate || addDays(todayIso(), 7),
        costPerUnit,
      });
    }

    setBusy(true);
    try {
      const response = await store.receiveDelivery(order.id, payload);
      setResult(response);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Could not check in delivery."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader
        title="Check in delivery"
        subtitle={`Order ${order.number} · ${supplierName}`}
        back={{ to: `/orders/${order.id}`, label: "Order" }}
      />

      <InlineMessage tone="info">
        Enter the quantities that arrived. Anything below the ordered quantity is recorded as a
        shortage.
      </InlineMessage>

      {submitError && <InlineMessage tone="error">{submitError}</InlineMessage>}

      <div className="space-y-3">
        {lines.map((line) => {
          const state = stateFor(line.id);
          const unit = unitFor(line.productId);
          const received = state.receivedQty;
          const isMatched = received === line.qty;
          const isShort = received < line.qty;
          const isExtra = received > line.qty;

          return (
            <div key={line.id} className="card p-4 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-on-background">
                    {productName(line.productId)}
                  </h2>
                  <p className="text-sm text-on-surface-variant mt-0.5">
                    Ordered {line.qty} {unit} · {formatMoney(line.unitCost)} per {unit}
                  </p>
                </div>
                {isMatched && (
                  <span className="inline-flex items-center gap-1 text-sm font-medium px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex-shrink-0">
                    <CheckCircle2 size={14} /> Matched
                  </span>
                )}
                {isShort && (
                  <span className="inline-flex items-center gap-1 text-sm font-medium px-2.5 py-1 rounded-full bg-amber-400/10 text-amber-400 border border-amber-400/30 flex-shrink-0">
                    <AlertTriangle size={14} /> Short by {line.qty - received}
                  </span>
                )}
                {isExtra && (
                  <span className="inline-flex items-center gap-1 text-sm font-medium px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/40 flex-shrink-0">
                    Extra +{received - line.qty}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <span className="label">Received ({unit})</span>
                  <QuantityStepper
                    value={received}
                    onChange={(value) => updateLine(line.id, { receivedQty: value })}
                    min={0}
                    step={1}
                    disabled={busy}
                    ariaLabel={`${productName(line.productId)} received quantity`}
                  />
                </div>
                <div>
                  <label htmlFor={`expiry-${line.id}`} className="label">
                    Expiry date {received > 0 && <span className="text-error">*</span>}
                  </label>
                  <input
                    id={`expiry-${line.id}`}
                    type="date"
                    className="input"
                    value={state.expiryDate}
                    onChange={(e) => updateLine(line.id, { expiryDate: e.target.value })}
                    disabled={busy || received === 0}
                  />
                </div>
                <div>
                  <label htmlFor={`cost-${line.id}`} className="label">
                    Cost per {unit} ($)
                  </label>
                  <input
                    id={`cost-${line.id}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    className="input"
                    value={state.cost}
                    onChange={(e) => updateLine(line.id, { cost: e.target.value })}
                    disabled={busy || received === 0}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-sm text-on-surface-variant">
            {totalReceived} of {lines.reduce((sum, l) => sum + l.qty, 0)} units received
            {shortCount > 0
              ? ` · ${shortCount} line${shortCount === 1 ? "" : "s"} short`
              : " · all lines matched"}
          </p>
          <p className="text-base font-medium text-on-background mt-0.5">
            {supplierName}
          </p>
        </div>
        <button
          type="button"
          className="btn-primary w-full sm:w-auto"
          onClick={() => void handleSubmit()}
          disabled={busy}
        >
          <Truck size={18} className="mr-2" />
          {busy ? "Adding to stock…" : "Add to stock"}
        </button>
      </div>
    </div>
  );
}
