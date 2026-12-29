import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useStore } from "../contexts/DataProvider";
import { useStoreData } from "../hooks/useStoreData";
import { useComingSoon } from "../components/ComingSoon";
import { formatMoney, formatDateBySetting } from "../lib/format";
import { formatDeliveryDays } from "../core/supplier-days";
import type { Order, OrderLine, Product, Settings, Supplier } from "../core/types";

type Tab = "draft" | "sent" | "received";

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const NO_PLURAL = new Set(["kg", "g", "l", "ml", "dozen", "each"]);

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function parseCutoff(time: string): { h: number; m: number } {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return { h: 17, m: 0 };
  return {
    h: Math.min(23, parseInt(match[1], 10)),
    m: Math.min(59, parseInt(match[2], 10)),
  };
}

function formatTime12h(time: string): string {
  const { h, m } = parseCutoff(time);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** Estimated delivery date using the supplier's lead time and delivery days. */
function estimateDeliveryDate(supplier: Supplier, now = new Date()): Date | null {
  if (supplier.deliveryDays.length === 0) return null;
  const base = startOfDay(now);
  base.setDate(base.getDate() + Math.max(0, supplier.leadTimeDays));
  for (let i = 0; i < 14; i++) {
    const candidate = new Date(base);
    candidate.setDate(base.getDate() + i);
    if (supplier.deliveryDays.includes(DAY_KEYS[candidate.getDay()])) return candidate;
  }
  return null;
}

/** Next order cutoff: the day before a scheduled delivery day, at the supplier's cutoff time. */
function nextCutoff(supplier: Supplier, now = new Date()): Date | null {
  if (supplier.deliveryDays.length === 0) return null;
  const { h, m } = parseCutoff(supplier.orderCutoff);
  const base = startOfDay(now);
  for (let i = 0; i < 15; i++) {
    const delivery = new Date(base);
    delivery.setDate(base.getDate() + i);
    if (!supplier.deliveryDays.includes(DAY_KEYS[delivery.getDay()])) continue;
    const cutoff = new Date(delivery);
    cutoff.setDate(delivery.getDate() - 1);
    cutoff.setHours(h, m, 0, 0);
    if (cutoff.getTime() > now.getTime()) return cutoff;
  }
  return null;
}

function dayLabel(date: Date, now: Date): string {
  const diff = Math.round(
    (startOfDay(date).getTime() - startOfDay(now).getTime()) / 86400000
  );
  if (diff === 0) return "Today";
  return SHORT_WEEKDAYS[date.getDay()];
}

function formatDuration(ms: number): string {
  const totalMinutes = Math.max(1, Math.round(ms / 60000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function isoFromDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function formatMoneyCompact(cents: number): string {
  const dollars = cents / 100;
  return `$${dollars.toLocaleString("en-US", {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function unitLabel(unit: string | undefined, qty: number): string {
  if (!unit) return "unit";
  if (qty === 1 || NO_PLURAL.has(unit) || unit.endsWith("s")) return unit;
  return `${unit}s`;
}

function supplierIcon(name: string, categories: Set<string>): string {
  const lower = name.toLowerCase();
  if (/dairy|milk|cream|butter|co-op/.test(lower) || categories.has("Dairy")) return "local_cafe";
  if (
    /flour|grain|mill|bakery|bake/.test(lower) ||
    categories.has("Baking") ||
    categories.has("Bread") ||
    categories.has("Pastry")
  ) {
    return "grain";
  }
  if (/produce|fresh|fruit|veg|farm/.test(lower) || categories.has("Produce")) return "eco";
  return "storefront";
}

function initials(name: string): string {
  const words = name.replace(/&/g, " ").split(/\s+/).filter(Boolean);
  const value = words
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  return value || "S";
}

function statusBadge(order: Order, index: number, hasLines: boolean) {
  if (order.status === "draft") {
    const ready = index === 0 && hasLines;
    return ready ? (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-950/80 px-2 py-0.5 font-label-sm text-label-sm text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        Ready to send
      </span>
    ) : (
      <span className="rounded-full bg-surface-container px-2 py-0.5 font-label-sm text-label-sm text-secondary">
        Draft
      </span>
    );
  }
  if (order.status === "sent") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-container/25 px-2 py-0.5 font-label-sm text-label-sm text-primary">
        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
        Awaiting delivery
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-950/80 px-2 py-0.5 font-label-sm text-label-sm text-emerald-300">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
      Received
    </span>
  );
}

export function Orders({ storeId: _storeId }: { storeId: string | null }) {
  const { store } = useStore();
  const navigate = useNavigate();
  const { notify } = useComingSoon();
  const [tab, setTab] = useState<Tab>("draft");
  const [createOpen, setCreateOpen] = useState(false);
  const [newSupplier, setNewSupplier] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const { data, loading, error, reload } = useStoreData(async () => {
    const [orders, suppliers, settings, products] = await Promise.all([
      store.getOrders(),
      store.getSuppliers(),
      store.getSettings(),
      store.getProducts(),
    ]);
    const lineEntries = await Promise.all(
      orders.map(async (order) => [order.id, await store.getOrderLines(order.id)] as const)
    );
    const linesByOrder: Record<string, OrderLine[]> = {};
    for (const [orderId, lines] of lineEntries) linesByOrder[orderId] = lines;
    return { orders, suppliers, settings, products, linesByOrder };
  }, []);

  const orders = data?.orders ?? [];
  const suppliers = data?.suppliers ?? [];
  const settings: Settings | null = data?.settings ?? null;
  const products = data?.products ?? [];
  const linesByOrder = data?.linesByOrder ?? {};

  const now = new Date();
  const supplierById = new Map(suppliers.map((s) => [s.id, s]));
  const productById = new Map(products.map((p) => [p.id, p]));

  const supplierName = (supplierId: string) =>
    supplierById.get(supplierId)?.name ?? "Supplier";

  const cutoffTime = (order: Order): number => {
    const supplier = supplierById.get(order.supplierId);
    const cutoff = supplier ? nextCutoff(supplier, now) : null;
    return cutoff ? cutoff.getTime() : Number.MAX_SAFE_INTEGER;
  };

  const draftOrders = orders
    .filter((o) => o.status === "draft")
    .sort((a, b) => cutoffTime(a) - cutoffTime(b) || b.createdAt - a.createdAt);
  const sentOrders = orders
    .filter((o) => o.status === "sent")
    .sort((a, b) =>
      (a.expectedDate ?? "9999-12-31").localeCompare(b.expectedDate ?? "9999-12-31") ||
      b.createdAt - a.createdAt
    );
  const receivedOrders = orders
    .filter((o) => o.status === "received")
    .sort((a, b) => b.createdAt - a.createdAt);

  const pendingDraftTotal = draftOrders.reduce((sum, o) => sum + o.total, 0);

  const nextSent = sentOrders.find((o) => o.expectedDate) ?? null;
  const nextDeliveryDate = nextSent?.expectedDate
    ? new Date(`${nextSent.expectedDate}T00:00:00`)
    : null;
  const nextDeliveryLabel = nextSent?.expectedDate
    ? `${SHORT_WEEKDAYS[nextDeliveryDate!.getDay()]} ${nextDeliveryDate!.getDate()} ${
        SHORT_MONTHS[nextDeliveryDate!.getMonth()]
      }`
    : "Not scheduled";
  const nextDeliverySupplier = nextSent
    ? supplierName(nextSent.supplierId)
    : draftOrders[0]
      ? supplierName(draftOrders[0].supplierId)
      : "—";

  const weekAgo = now.getTime() - 7 * 86400000;
  const weeklySpend = receivedOrders
    .filter((o) => o.createdAt >= weekAgo)
    .reduce((sum, o) => sum + o.total, 0);
  const weeklyBudget = settings?.weeklyBudget ?? null;
  const spendPct =
    weeklyBudget && weeklyBudget > 0
      ? Math.min(100, (weeklySpend / weeklyBudget) * 100)
      : 0;

  const cutoffCandidates = draftOrders
    .map((order) => {
      const supplier = supplierById.get(order.supplierId);
      const cutoff = supplier ? nextCutoff(supplier, now) : null;
      return supplier && cutoff ? { order, supplier, cutoff } : null;
    })
    .filter((entry): entry is { order: Order; supplier: Supplier; cutoff: Date } => entry !== null)
    .sort((a, b) => a.cutoff.getTime() - b.cutoff.getTime());
  const urgentCutoff = cutoffCandidates[0] ?? null;

  const upcoming = [
    ...sentOrders.map((order) => {
      const supplier = supplierById.get(order.supplierId) ?? null;
      const date = order.expectedDate
        ? new Date(`${order.expectedDate}T00:00:00`)
        : null;
      return { order, supplier, date, draft: false };
    }),
    ...draftOrders.map((order) => {
      const supplier = supplierById.get(order.supplierId) ?? null;
      const date = supplier ? estimateDeliveryDate(supplier, now) : null;
      return { order, supplier, date, draft: true };
    }),
  ]
    .filter((entry) => entry.date !== null)
    .sort(
      (a, b) =>
        a.date!.getTime() - b.date!.getTime() || a.order.createdAt - b.order.createdAt
    )
    .slice(0, 2);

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

  const tabs: Array<{ id: Tab; label: string; count: number }> = [
    { id: "draft", label: "Drafts", count: draftOrders.length },
    { id: "sent", label: "Sent", count: sentOrders.length },
    { id: "received", label: "Received", count: receivedOrders.length },
  ];

  const currentOrders =
    tab === "draft" ? draftOrders : tab === "sent" ? sentOrders : receivedOrders;

  const emptyCopy: Record<Tab, { title: string; body: string }> = {
    draft: {
      title: "No draft orders",
      body: "Create a draft order to start planning your next supplier purchase.",
    },
    sent: {
      title: "No orders awaiting delivery",
      body: "Orders you send to suppliers will appear here until the delivery is checked in.",
    },
    received: {
      title: "No received orders yet",
      body: "Checked-in deliveries will be listed here once they arrive.",
    },
  };

  const actionButton =
    "h-9 px-3 rounded-lg hover:bg-surface-container text-on-surface-variant hover:text-on-surface font-label-sm text-label-sm font-medium inline-flex items-center gap-1.5 transition-colors";
  const primaryButton =
    "h-10 px-5 rounded-lg bg-primary-container hover:bg-blue-600 text-white font-label-md text-label-md font-medium inline-flex items-center gap-2 transition-colors active:scale-[0.98] shrink-0";
  const secondaryButton =
    "h-10 px-5 rounded-lg bg-surface-container hover:bg-surface-bright text-on-surface font-label-md text-label-md font-medium inline-flex items-center gap-2 transition-colors active:scale-[0.98] shrink-0 border border-surface-container/60";

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 sm:p-6 lg:p-space-xl">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1">
          <h1 className="font-display-lg text-[28px] font-bold leading-tight tracking-tight text-on-surface">
            Orders &amp; Purchasing
          </h1>
          <p className="font-label-md text-label-md text-on-surface-variant">
            Review supplier replenishment drafts, cutoff windows, and scheduled arrivals.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => notify("Export POs")}
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-surface-container/60 bg-surface-container px-4 font-label-md text-label-md font-medium text-on-surface transition-colors hover:bg-surface-bright active:scale-[0.98]"
          >
            <span className="material-symbols-outlined text-[18px] text-on-surface-variant">
              file_download
            </span>
            <span>Export POs</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#2563eb] px-5 font-label-md text-label-md font-medium text-white shadow-sm transition-colors hover:bg-blue-600 active:scale-[0.98]"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>New Order</span>
          </button>
        </div>
      </div>

      {loading && !data && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-surface-container/60 bg-surface-container-low p-8 text-center">
          <span className="material-symbols-outlined animate-spin text-[28px] text-primary">
            progress_activity
          </span>
          <p className="font-label-md text-label-md text-on-surface-variant">Loading orders…</p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-xl border border-error/40 bg-error/10 p-4 text-error"
        >
          <div className="flex items-start gap-2">
            <span className="material-symbols-outlined text-[20px]">error</span>
            <p className="font-label-md text-label-md">Could not load orders: {error}</p>
          </div>
          <button
            type="button"
            className="inline-flex h-9 items-center rounded-lg border border-error/40 px-3 font-label-sm text-label-sm text-error transition-colors hover:bg-error/10"
            onClick={() => void reload()}
          >
            Try again
          </button>
        </div>
      )}

      {data && (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="flex items-center justify-between rounded-xl border border-surface-container/60 bg-surface-container-low p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-container/20 text-primary">
                  <span className="material-symbols-outlined text-[20px]">edit_note</span>
                </div>
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm text-on-surface-variant">
                    Pending Drafts
                  </span>
                  <span className="font-headline-sm text-[20px] font-bold text-on-surface">
                    {formatMoney(pendingDraftTotal)}
                  </span>
                </div>
              </div>
              <span className="rounded-full bg-surface-container px-2 py-1 font-label-sm text-label-sm font-semibold text-primary">
                {draftOrders.length} {draftOrders.length === 1 ? "order" : "orders"}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-surface-container/60 bg-surface-container-low p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-950/60 text-emerald-300">
                  <span className="material-symbols-outlined text-[20px]">local_shipping</span>
                </div>
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm text-on-surface-variant">
                    Next Scheduled Delivery
                  </span>
                  <span className="text-[16px] font-semibold text-on-surface">
                    {nextDeliveryLabel}
                  </span>
                </div>
              </div>
              <span className="font-label-sm text-label-sm text-on-surface-variant">
                {nextDeliverySupplier}
              </span>
            </div>

            <div className="flex flex-col justify-between gap-2 rounded-xl border border-surface-container/60 bg-surface-container-low p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-on-surface-variant">
                    account_balance_wallet
                  </span>
                  <span className="font-label-sm text-label-sm text-on-surface-variant">
                    Weekly Spend
                  </span>
                </div>
                {weeklyBudget && weeklyBudget > 0 ? (
                  <span className="font-label-sm text-label-sm font-medium text-on-surface">
                    <span className="font-semibold text-primary">
                      {formatMoneyCompact(weeklySpend)}
                    </span>{" "}
                    / {formatMoneyCompact(weeklyBudget)}
                  </span>
                ) : (
                  <span className="font-label-sm text-label-sm font-medium text-on-surface-variant">
                    {formatMoneyCompact(weeklySpend)} · No budget set
                  </span>
                )}
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${spendPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Main grid */}
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* Orders column */}
            <div className="flex flex-col gap-5 lg:col-span-8">
              <div className="flex items-center justify-between border-b border-surface-container/60">
                <div
                  className="flex items-center gap-4 overflow-x-auto sm:gap-6"
                  role="tablist"
                  aria-label="Filter orders"
                >
                  {tabs.map((t) => {
                    const active = tab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setTab(t.id)}
                        className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-1 pb-3 font-label-md text-label-md transition-colors ${
                          active
                            ? "border-primary font-semibold text-on-surface"
                            : "border-transparent font-medium text-on-surface-variant hover:text-on-surface"
                        }`}
                      >
                        <span>{t.label}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-label-sm text-label-sm ${
                            active
                              ? "bg-surface-container-high text-primary"
                              : "bg-surface-container-low text-on-surface-variant"
                          }`}
                        >
                          {t.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="hidden items-center gap-2 pb-2 font-label-sm text-label-sm text-on-surface-variant sm:flex">
                  <span className="material-symbols-outlined text-[16px]">filter_list</span>
                  <span>Sorted by urgency</span>
                </div>
              </div>

              {currentOrders.length === 0 ? (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-surface-container/60 bg-surface-container-low p-8 text-center">
                  <span className="material-symbols-outlined text-[32px] text-outline">
                    {tab === "draft" ? "edit_note" : tab === "sent" ? "local_shipping" : "inventory_2"}
                  </span>
                  <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
                    {emptyCopy[tab].title}
                  </h2>
                  <p className="max-w-md font-label-md text-label-md text-on-surface-variant">
                    {emptyCopy[tab].body}
                  </p>
                  {tab === "draft" && (
                    <button
                      type="button"
                      onClick={openCreate}
                      className="mt-1 inline-flex h-10 items-center gap-2 rounded-lg bg-primary-container px-5 font-label-md text-label-md font-medium text-white transition-colors hover:bg-blue-600 active:scale-[0.98]"
                    >
                      <span className="material-symbols-outlined text-[18px]">add</span>
                      <span>New Order</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {currentOrders.map((order, index) => {
                    const lines = linesByOrder[order.id] ?? [];
                    const supplier = supplierById.get(order.supplierId) ?? null;
                    const supplierLabel = supplier?.name ?? "Supplier";
                    const cutoff = supplier ? nextCutoff(supplier, now) : null;
                    const categories = new Set(
                      products
                        .filter((p) => p.supplierId === order.supplierId && p.category)
                        .map((p) => p.category as string)
                    );
                    const icon = supplierIcon(supplierLabel, categories);
                    const isDraft = order.status === "draft";
                    const isSent = order.status === "sent";
                    const ready = isDraft && index === 0 && lines.length > 0;

                    let scheduleText = "";
                    if (isDraft) {
                      const estimate = supplier ? estimateDeliveryDate(supplier, now) : null;
                      const deliveryInfo =
                        supplier && supplier.deliveryDays.length > 0
                          ? ` · Delivery days ${formatDeliveryDays(supplier.deliveryDays)}`
                          : "";
                      scheduleText = `Est. ${
                        estimate ? WEEKDAYS[estimate.getDay()] : "date pending"
                      } · ${lines.length} ${lines.length === 1 ? "item" : "items"}${deliveryInfo}`;
                    } else if (isSent) {
                      scheduleText = `${
                        order.expectedDate
                          ? `Expected ${formatDateBySetting(
                              order.expectedDate,
                              settings?.dateFormat
                            )}`
                          : "Expected date pending"
                      } · ${lines.length} ${lines.length === 1 ? "item" : "items"} · Awaiting delivery`;
                    } else {
                      scheduleText = `Placed ${formatDateBySetting(
                        isoFromDate(new Date(order.createdAt)),
                        settings?.dateFormat
                      )} · ${lines.length} ${lines.length === 1 ? "item" : "items"} · Received`;
                    }

                    return (
                      <div
                        key={order.id}
                        className="flex flex-col gap-4 rounded-xl border border-surface-container/60 bg-surface-container-low p-4 transition-colors hover:border-outline-variant/60 sm:p-5"
                      >
                        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                          <div className="flex min-w-0 items-start gap-3.5">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-surface-container text-primary">
                              <span className="material-symbols-outlined text-[24px]">{icon}</span>
                            </div>
                            <div className="flex min-w-0 flex-col gap-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
                                  {supplierLabel}
                                </h2>
                                <span className="font-label-sm text-label-sm text-on-surface-variant">
                                  {order.number}
                                </span>
                                {statusBadge(order, index, lines.length > 0)}
                                {isDraft && cutoff && (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-800/40 bg-amber-950/60 px-2 py-0.5 font-label-sm text-label-sm text-amber-300">
                                    <span className="material-symbols-outlined text-[14px]">
                                      schedule
                                    </span>
                                    Cutoff: {dayLabel(cutoff, now)}{" "}
                                    {formatTime12h(supplier?.orderCutoff ?? "17:00")}
                                  </span>
                                )}
                              </div>
                              <p className="flex items-start gap-1.5 font-label-sm text-label-sm text-on-surface-variant sm:items-center">
                                <span className="material-symbols-outlined text-[16px] text-outline">
                                  calendar_today
                                </span>
                                <span>{scheduleText}</span>
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-baseline justify-between gap-1 sm:flex-col sm:items-end sm:justify-start">
                            <span className="font-label-sm text-label-sm text-on-surface-variant">
                              Estimated Total
                            </span>
                            <div className="font-headline-lg text-headline-lg font-bold tracking-tight text-on-surface">
                              {formatMoney(order.total)}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col items-start gap-2 rounded-lg border border-surface-container/40 bg-surface-container/50 p-3 font-label-sm text-label-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                          <div className="flex w-full min-w-0 items-start gap-2 text-on-surface-variant sm:w-auto sm:items-center">
                            <span className="material-symbols-outlined shrink-0 text-[16px] text-primary">
                              checklist
                            </span>
                            <span className="min-w-0 sm:truncate">
                              {lines.length === 0 ? (
                                "No items on this order yet"
                              ) : (
                                <>
                                  {lines.slice(0, 3).map((line, lineIndex) => {
                                    const product: Product | undefined = productById.get(
                                      line.productId
                                    );
                                    return (
                                      <span key={line.id}>
                                        {lineIndex > 0 && " · "}
                                        <strong className="font-medium text-on-surface">
                                          {product?.name ?? "Unknown item"}
                                        </strong>{" "}
                                        ({line.qty} {unitLabel(product?.unit, line.qty)})
                                      </span>
                                    );
                                  })}
                                  {lines.length > 3 && ` · +${lines.length - 3} more`}
                                </>
                              )}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => navigate(`/orders/${order.id}`)}
                            className="shrink-0 cursor-pointer self-end whitespace-nowrap font-medium text-primary hover:underline sm:self-auto"
                          >
                            + View line breakdown
                          </button>
                        </div>

                        <div className="flex flex-col gap-3 border-t border-surface-container/40 pt-1 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex w-full items-center gap-2 sm:w-auto">
                            {isDraft ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => navigate(`/orders/${order.id}`)}
                                  className={actionButton}
                                >
                                  <span className="material-symbols-outlined text-[16px]">edit</span>
                                  <span>Edit items</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => notify("Duplicate order")}
                                  className={actionButton}
                                >
                                  <span className="material-symbols-outlined text-[16px]">
                                    content_copy
                                  </span>
                                  <span>Duplicate</span>
                                </button>
                              </>
                            ) : isSent ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => navigate(`/orders/${order.id}`)}
                                  className={actionButton}
                                >
                                  <span className="material-symbols-outlined text-[16px]">
                                    receipt_long
                                  </span>
                                  <span>View order</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => notify("Duplicate order")}
                                  className={actionButton}
                                >
                                  <span className="material-symbols-outlined text-[16px]">
                                    content_copy
                                  </span>
                                  <span>Duplicate</span>
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => notify("Duplicate order")}
                                className={actionButton}
                              >
                                <span className="material-symbols-outlined text-[16px]">
                                  content_copy
                                </span>
                                <span>Duplicate</span>
                              </button>
                            )}
                          </div>

                          {isDraft && (
                            <button
                              type="button"
                              onClick={() => navigate(`/orders/${order.id}`)}
                              className={`${ready ? primaryButton : secondaryButton} w-full justify-center sm:w-auto`}
                            >
                              <span>Review &amp; Send</span>
                              <span className="material-symbols-outlined text-[18px]">
                                arrow_forward
                              </span>
                            </button>
                          )}
                          {isSent && (
                            <button
                              type="button"
                              onClick={() => navigate(`/orders/${order.id}/receive`)}
                              className={`${primaryButton} w-full justify-center sm:w-auto`}
                            >
                              <span>Check in delivery</span>
                              <span className="material-symbols-outlined text-[18px]">
                                arrow_forward
                              </span>
                            </button>
                          )}
                          {!isDraft && !isSent && (
                            <button
                              type="button"
                              onClick={() => navigate(`/orders/${order.id}`)}
                              className={`${secondaryButton} w-full justify-center sm:w-auto`}
                            >
                              <span>View order</span>
                              <span className="material-symbols-outlined text-[18px]">
                                arrow_forward
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => notify("Order archive")}
                  className="inline-flex items-center gap-1.5 font-label-md text-label-md text-on-surface-variant transition-colors hover:text-primary"
                >
                  <span>See all past orders ({receivedOrders.length} archive)</span>
                  <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                </button>
              </div>
            </div>

            {/* Right rail */}
            <div className="flex flex-col gap-5 lg:col-span-4">
              {urgentCutoff && (
                <div className="flex items-start gap-3 rounded-xl border border-amber-900/40 bg-surface-container-low bg-linear-to-r from-surface-container-low to-amber-950/10 p-4">
                  <span className="material-symbols-outlined mt-0.5 shrink-0 text-[20px] text-amber-400">
                    warning
                  </span>
                  <div className="flex flex-col gap-1">
                    <span className="font-label-md text-label-md font-semibold text-on-surface">
                      Order Cutoff Approaching
                    </span>
                    <p className="font-label-sm text-label-sm leading-relaxed text-on-surface-variant">
                      {urgentCutoff.supplier.name} order {urgentCutoff.order.number} must be placed
                      within{" "}
                      <strong className="font-medium text-amber-300">
                        {formatDuration(urgentCutoff.cutoff.getTime() - now.getTime())}
                      </strong>{" "}
                      for{" "}
                      {WEEKDAYS[
                        new Date(urgentCutoff.cutoff.getTime() + 86400000).getDay()
                      ]}{" "}
                      delivery.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-4 rounded-xl border border-surface-container/60 bg-surface-container-low p-5">
                <div className="flex items-center justify-between border-b border-surface-container/40 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[20px] text-primary">
                      event_available
                    </span>
                    <h3 className="font-label-lg text-label-lg font-semibold text-on-surface">
                      Upcoming Deliveries
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => notify("Delivery calendar")}
                    className="font-label-sm text-label-sm text-primary hover:underline"
                  >
                    Calendar
                  </button>
                </div>

                {upcoming.length === 0 ? (
                  <p className="rounded-lg bg-surface-container p-3 font-label-sm text-label-sm text-on-surface-variant">
                    No upcoming deliveries scheduled.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {upcoming.map((entry) => {
                      const date = entry.date!;
                      const itemCount = (linesByOrder[entry.order.id] ?? []).length;
                      return (
                        <div
                          key={`${entry.draft ? "draft" : "sent"}-${entry.order.id}`}
                          className="flex items-center justify-between gap-3 rounded-lg bg-surface-container p-3"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-md bg-surface-container-high">
                              <span className="text-[10px] font-bold uppercase text-primary">
                                {SHORT_WEEKDAYS[date.getDay()]}
                              </span>
                              <span className="text-[13px] font-bold leading-none text-on-surface">
                                {date.getDate()}
                              </span>
                            </div>
                            <div className="flex min-w-0 flex-col">
                              <span className="truncate font-label-md text-label-md font-medium text-on-surface">
                                {entry.supplier?.name ?? supplierName(entry.order.supplierId)}
                              </span>
                              <span className="font-label-sm text-label-sm text-on-surface-variant">
                                {entry.supplier
                                  ? `${formatTime12h(entry.supplier.orderCutoff)} · `
                                  : ""}
                                {itemCount} {itemCount === 1 ? "item" : "items"}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold ${
                              entry.draft
                                ? "bg-surface-container-high text-secondary"
                                : "bg-emerald-950/80 text-emerald-300"
                            }`}
                          >
                            {entry.draft ? "Pending Send" : "Confirmed"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-4 rounded-xl border border-surface-container/60 bg-surface-container-low p-5">
                <div className="flex items-center justify-between border-b border-surface-container/40 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[20px] text-primary">contacts</span>
                    <h3 className="font-label-lg text-label-lg font-semibold text-on-surface">
                      Supplier Contacts
                    </h3>
                  </div>
                  <span className="font-label-sm text-label-sm text-on-surface-variant">Active</span>
                </div>

                {suppliers.length === 0 ? (
                  <p className="rounded-lg bg-surface-container p-3 font-label-sm text-label-sm text-on-surface-variant">
                    No suppliers yet.{" "}
                    <Link to="/settings/suppliers/new" className="text-primary hover:underline">
                      Add a supplier
                    </Link>
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {suppliers.map((supplier) => {
                      const isEmail = supplier.contactMethod === "email";
                      return (
                        <div
                          key={supplier.id}
                          className="flex items-center justify-between gap-3"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-container-high text-[12px] font-semibold text-primary">
                              {initials(supplier.name)}
                            </div>
                            <div className="flex min-w-0 flex-col">
                              <span className="truncate font-label-md text-label-md font-medium text-on-surface">
                                {supplier.name}
                              </span>
                              <span
                                className="truncate font-label-sm text-label-sm text-on-surface-variant"
                                title={supplier.contact}
                              >
                                {supplier.contact}
                              </span>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              title={`Call ${supplier.name}`}
                              aria-label={`Call ${supplier.name}`}
                              onClick={() => notify(`Call ${supplier.name}`)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-container text-on-surface-variant transition-colors hover:bg-surface-bright hover:text-primary"
                            >
                              <span className="material-symbols-outlined text-[16px]">call</span>
                            </button>
                            <button
                              type="button"
                              title={`${isEmail ? "Email" : "Message"} ${supplier.name}`}
                              aria-label={`${isEmail ? "Email" : "Message"} ${supplier.name}`}
                              onClick={() =>
                                notify(`${isEmail ? "Email" : "Message"} ${supplier.name}`)
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-container text-on-surface-variant transition-colors hover:bg-surface-bright hover:text-primary"
                            >
                              <span className="material-symbols-outlined text-[16px]">
                                {isEmail ? "mail" : "chat"}
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-order-title"
        >
          <div className="w-full max-w-md space-y-4 rounded-xl border border-outline-variant/30 bg-surface-container p-5 shadow-stitch">
            <h2
              id="new-order-title"
              className="font-headline-md text-headline-md font-semibold text-on-surface"
            >
              New order
            </h2>

            {createError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-error/40 bg-error/10 px-3 py-2 font-label-sm text-label-sm text-error"
              >
                <span className="material-symbols-outlined text-[18px]">error</span>
                <span>{createError}</span>
              </div>
            )}

            {suppliers.length === 0 ? (
              <>
                <p className="font-body-md text-body-md text-on-surface-variant">
                  You need a supplier before you can create an order.
                </p>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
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
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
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
