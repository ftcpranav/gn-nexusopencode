import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  Bell,
  Monitor,
  Package,
  RotateCcw,
  Store as StoreIcon,
  Truck,
  AlertCircle,
} from "lucide-react";
import { useStore } from "../contexts/DataProvider";
import { useStoreData } from "../hooks/useStoreData";
import { PageHeader } from "../components/PageHeader";
import { InlineMessage } from "../components/InlineMessage";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { formatMoney, parseNonNegativeInt } from "../lib/format";

type Tab = "store" | "notifications" | "mode";
type Message = { tone: "success" | "error"; text: string } | null;

const DATE_FORMATS = ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"];

export function Settings({ storeId: _storeId }: { storeId: string | null }) {
  const [activeTab, setActiveTab] = useState<Tab>("store");
  const { mode, setMode, isLiveConfigured, store } = useStore();

  const { data, loading, error, reload } = useStoreData(async () => {
    const [storeName, settings] = await Promise.all([
      store.getStoreName(),
      store.getSettings(),
    ]);
    return { storeName, settings };
  }, []);

  // Store details form
  const [name, setName] = useState("");
  const [dateFormat, setDateFormat] = useState("DD/MM/YYYY");
  const [expiryWarningDays, setExpiryWarningDays] = useState("3");
  const [initialized, setInitialized] = useState(false);
  const [savingStore, setSavingStore] = useState(false);
  const [storeMessage, setStoreMessage] = useState<Message>(null);

  // Notification toggles
  const [notifyLowStock, setNotifyLowStock] = useState(true);
  const [notifyExpiry, setNotifyExpiry] = useState(true);
  const [notifyWaste, setNotifyWaste] = useState(true);
  const [savingNotifications, setSavingNotifications] = useState(false);
  const [notifyMessage, setNotifyMessage] = useState<Message>(null);

  // Demo tools
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [demoMessage, setDemoMessage] = useState<Message>(null);

  useEffect(() => {
    if (!data || initialized) return;
    setName(data.storeName);
    const settings = data.settings;
    if (settings) {
      setDateFormat(settings.dateFormat);
      setExpiryWarningDays(String(settings.expiryWarningDays));
      setNotifyLowStock(settings.notifyLowStock);
      setNotifyExpiry(settings.notifyExpiry);
      setNotifyWaste(settings.notifyWaste);
    }
    setInitialized(true);
  }, [data, initialized]);

  const handleSaveStore = async (event: FormEvent) => {
    event.preventDefault();
    setStoreMessage(null);
    const trimmed = name.trim();
    if (!trimmed) {
      setStoreMessage({ tone: "error", text: "Store name is required." });
      return;
    }
    const warningDays = parseNonNegativeInt(expiryWarningDays);
    if (warningDays === null || warningDays > 90) {
      setStoreMessage({
        tone: "error",
        text: "Expiry warning must be a whole number between 0 and 90 days.",
      });
      return;
    }
    setSavingStore(true);
    try {
      if (data && trimmed !== data.storeName) {
        await store.updateStoreName(trimmed);
      }
      await store.updateSettings({ dateFormat, expiryWarningDays: warningDays });
      setStoreMessage({ tone: "success", text: "Store details saved." });
    } catch (err) {
      setStoreMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not save store details.",
      });
    } finally {
      setSavingStore(false);
    }
  };

  const handleSaveNotifications = async (event: FormEvent) => {
    event.preventDefault();
    setNotifyMessage(null);
    setSavingNotifications(true);
    try {
      await store.updateSettings({ notifyLowStock, notifyExpiry, notifyWaste });
      setNotifyMessage({ tone: "success", text: "Notification preferences saved." });
    } catch (err) {
      setNotifyMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not save preferences.",
      });
    } finally {
      setSavingNotifications(false);
    }
  };

  const handleResetDemo = async () => {
    if (mode !== "demo") {
      setResetError("Reset demo data is only available in demo mode.");
      return;
    }
    setResetting(true);
    setResetError(null);
    try {
      await store.reset();
      window.location.reload();
    } catch (err) {
      setResetError(err instanceof Error ? err.message : "Demo data could not be reset.");
      setResetting(false);
    }
  };

  const handleSimulateSale = async () => {
    if (mode !== "demo") {
      setDemoMessage({ tone: "error", text: "Simulate sale is only available in demo mode." });
      return;
    }
    setSimulating(true);
    setDemoMessage(null);
    try {
      const products = await store.getProducts();
      for (const p of products) {
        const batches = await store.getBatches(p.id);
        const batchWithStock = batches.find((b) => b.quantity > 0);
        if (!batchWithStock) continue;
        const qty = Math.min(1, batchWithStock.quantity);
        if (qty <= 0) continue;
        await store.recordSale(p.id, qty, p.price);
        setDemoMessage({
          tone: "success",
          text: `Simulated sale of ${qty} × ${p.name} at ${formatMoney(p.price)} per unit.`,
        });
        return;
      }
      setDemoMessage({ tone: "error", text: "No stock available to simulate a sale." });
    } catch (err) {
      setDemoMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to simulate sale.",
      });
    } finally {
      setSimulating(false);
    }
  };

  const tabClass = (active: boolean) =>
    `flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg text-base font-medium whitespace-nowrap transition-colors ${
      active
        ? "bg-primary text-on-primary"
        : "text-on-surface-variant hover:bg-surface-bright hover:text-on-background"
    }`;

  const toggleRow = (
    id: string,
    title: string,
    description: string,
    checked: boolean,
    onChange: (value: boolean) => void
  ) => (
    <label
      htmlFor={id}
      className="flex items-center justify-between gap-4 p-3 rounded-lg bg-surface-bright border border-outline cursor-pointer min-h-[44px]"
    >
      <span>
        <span className="block text-base text-on-background">{title}</span>
        <span className="block text-sm text-on-surface-variant">{description}</span>
      </span>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-5 h-5 rounded bg-surface border-outline accent-primary flex-shrink-0"
      />
    </label>
  );

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader title="Settings" subtitle="Manage your store and preferences" />

      <div
        className="flex gap-1 overflow-x-auto pb-2 border-b border-outline"
        role="tablist"
        aria-label="Settings sections"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "store"}
          onClick={() => setActiveTab("store")}
          className={tabClass(activeTab === "store")}
        >
          <StoreIcon size={18} /> Store details
        </button>
        <Link to="/settings/suppliers" className={tabClass(false)}>
          <Truck size={18} /> Suppliers
        </Link>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "notifications"}
          onClick={() => setActiveTab("notifications")}
          className={tabClass(activeTab === "notifications")}
        >
          <Bell size={18} /> Notifications
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "mode"}
          onClick={() => setActiveTab("mode")}
          className={tabClass(activeTab === "mode")}
        >
          <Monitor size={18} /> Mode
        </button>
      </div>

      {loading && !data && (
        <div className="card text-center py-8">
          <p className="text-base text-on-surface-variant">Loading settings…</p>
        </div>
      )}

      {error && (
        <InlineMessage tone="error">
          <p>Could not load settings: {error}</p>
          <button type="button" className="btn-outline mt-3" onClick={() => void reload()}>
            Try again
          </button>
        </InlineMessage>
      )}

      {data && activeTab === "store" && (
        <form onSubmit={handleSaveStore} className="space-y-4" noValidate>
          {storeMessage && (
            <InlineMessage tone={storeMessage.tone}>{storeMessage.text}</InlineMessage>
          )}

          <div className="card p-4 sm:p-5 space-y-4">
            <h2 className="text-lg font-semibold text-on-background">Store details</h2>

            <div>
              <label htmlFor="settings-store-name" className="label">
                Store name <span className="text-error">*</span>
              </label>
              <input
                id="settings-store-name"
                type="text"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="settings-date-format" className="label">
                  Date format
                </label>
                <select
                  id="settings-date-format"
                  className="input"
                  value={dateFormat}
                  onChange={(e) => setDateFormat(e.target.value)}
                >
                  {DATE_FORMATS.map((format) => (
                    <option key={format} value={format}>
                      {format}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="settings-expiry-days" className="label">
                  Expiry warning (days)
                </label>
                <input
                  id="settings-expiry-days"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={90}
                  step={1}
                  className="input"
                  value={expiryWarningDays}
                  onChange={(e) => setExpiryWarningDays(e.target.value)}
                />
                <p className="text-sm text-on-surface-variant mt-1">
                  Flag batches expiring within this many days.
                </p>
              </div>
            </div>
          </div>

          <div className="card p-4 sm:p-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-medium text-on-background">Suppliers</h2>
              <p className="text-sm text-on-surface-variant mt-0.5">
                Manage contacts, delivery days and cutoffs.
              </p>
            </div>
            <Link to="/settings/suppliers" className="btn-outline">
              Manage
            </Link>
          </div>

          <div className="flex justify-end">
            <button type="submit" className="btn-primary w-full sm:w-auto" disabled={savingStore}>
              {savingStore ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
      )}

      {data && activeTab === "notifications" && (
        <form onSubmit={handleSaveNotifications} className="space-y-4" noValidate>
          {notifyMessage && (
            <InlineMessage tone={notifyMessage.tone}>{notifyMessage.text}</InlineMessage>
          )}

          <div className="card p-4 sm:p-5 space-y-4">
            <h2 className="text-lg font-semibold text-on-background">Notification preferences</h2>
            <div className="space-y-3">
              {toggleRow(
                "notify-low-stock",
                "Low stock alerts",
                "Notify when stock is at or below its buffer",
                notifyLowStock,
                setNotifyLowStock
              )}
              {toggleRow(
                "notify-expiry",
                "Expiry warnings",
                "Notify before batches expire",
                notifyExpiry,
                setNotifyExpiry
              )}
              {toggleRow(
                "notify-waste",
                "Waste alerts",
                "Notify when waste is logged",
                notifyWaste,
                setNotifyWaste
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="btn-primary w-full sm:w-auto"
              disabled={savingNotifications}
            >
              {savingNotifications ? "Saving…" : "Save preferences"}
            </button>
          </div>
        </form>
      )}

      {activeTab === "mode" && (
        <div className="space-y-4">
          <div className="card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-medium text-on-surface-variant">Current mode</h2>
                <p className="text-xl font-semibold text-on-background mt-1 capitalize">
                  {mode} mode
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-sm font-medium ${
                  mode === "demo"
                    ? "bg-surface-bright text-on-surface"
                    : "bg-primary/10 text-primary"
                }`}
              >
                {mode === "demo" ? "Demo data" : "Live"}
              </span>
            </div>
          </div>

          {demoMessage && (
            <InlineMessage tone={demoMessage.tone}>{demoMessage.text}</InlineMessage>
          )}

          <div className="card p-4 sm:p-5">
            <h2 className="text-lg font-semibold text-on-background">Demo mode</h2>
            <p className="text-base text-on-surface-variant mt-1 mb-4">
              Instant access with pre-loaded sample data. No account needed.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => setMode("demo")}
                disabled={mode === "demo"}
                className="btn-outline sm:flex-1"
              >
                {mode === "demo" ? "Demo mode active" : "Switch to demo"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetError(null);
                  setConfirmReset(true);
                }}
                className="btn-outline sm:flex-1"
              >
                <RotateCcw size={18} className="mr-2" /> Reset demo data
              </button>
            </div>
            <button
              type="button"
              className="btn-outline w-full mt-3"
              onClick={() => void handleSimulateSale()}
              disabled={simulating}
            >
              <Package size={18} className="mr-2" />
              {simulating ? "Simulating…" : "Simulate a sale"}
            </button>
          </div>

          <div className="card p-4 sm:p-5">
            <h2 className="text-lg font-semibold text-on-background">Live mode</h2>
            {isLiveConfigured ? (
              <>
                <p className="text-base text-on-surface-variant mt-1 mb-4">
                  Your own store with Convex backend, multi-user support, and Square integration.
                </p>
                <button
                  type="button"
                  onClick={() => setMode("live")}
                  disabled={mode === "live"}
                  className="btn-outline w-full"
                >
                  {mode === "live" ? "Live mode active" : "Switch to live mode"}
                </button>
              </>
            ) : (
              <div className="space-y-3 mt-1">
                <p className="text-base text-on-surface-variant">
                  Live mode requires a Convex project. Configure{" "}
                  <code className="bg-surface-bright px-1.5 py-0.5 rounded text-sm">
                    VITE_CONVEX_URL
                  </code>{" "}
                  in{" "}
                  <code className="bg-surface-bright px-1.5 py-0.5 rounded text-sm">
                    .env.local
                  </code>{" "}
                  to enable.
                </p>
                <button type="button" className="btn-outline w-full" disabled>
                  Configure Convex first
                </button>
              </div>
            )}
          </div>

          <div className="card p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <AlertCircle size={20} className="text-warning mt-0.5 flex-shrink-0" />
              <div>
                <h3 className="text-base font-medium text-on-background">Data separation</h3>
                <p className="text-sm text-on-surface-variant mt-1">
                  Demo and Live modes use completely separate data stores. Changes in one mode never
                  affect the other.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmReset}
        title="Reset demo data?"
        message="This restores the sample Maria's Bakery data and discards your demo changes."
        confirmLabel="Reset demo data"
        busy={resetting}
        error={resetError}
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => void handleResetDemo()}
      />
    </div>
  );
}
