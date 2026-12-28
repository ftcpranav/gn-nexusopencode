import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ClipboardList } from "lucide-react";
import { useStore } from "../contexts/DataProvider";
import { useStoreData } from "../hooks/useStoreData";
import { PageHeader } from "../components/PageHeader";
import { InlineMessage } from "../components/InlineMessage";
import { parseNonNegativeNumber, formatDateBySetting } from "../lib/format";
import type { Product } from "../core/types";

interface ReviewLine {
  productId: string;
  name: string;
  unit: string;
  systemQty: number;
  countedQty: number;
  difference: number;
}

type Message = { tone: "error" | "info" | "success"; text: string } | null;

function DifferenceBadge({ difference }: { difference: number }) {
  if (difference === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-sm font-medium px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
        <CheckCircle2 size={14} /> Matched
      </span>
    );
  }
  if (difference < 0) {
    return (
      <span className="inline-flex items-center gap-1 text-sm font-medium px-2.5 py-1 rounded-full bg-amber-400/10 text-amber-400 border border-amber-400/30">
        <AlertTriangle size={14} /> Short by {Math.abs(difference)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-sm font-medium px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/40">
      Over +{difference}
    </span>
  );
}

function liveDifference(raw: string, systemQty: number) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = parseNonNegativeNumber(trimmed);
  if (value === null) return null;
  return value - systemQty;
}

export function Stocktake() {
  const { store } = useStore();

  const { data, loading, error, reload } = useStoreData(async () => {
    const [stocktakes, products, settings] = await Promise.all([
      store.getStocktakes(),
      store.getProducts(),
      store.getSettings(),
    ]);
    const open = stocktakes.find((s) => s.status === "open") ?? null;
    const lines = open ? await store.getStocktakeLines(open.id) : [];
    const batchLists = await Promise.all(
      products.map((p) => store.getBatches(p.id))
    );
    const stockByProduct: Record<string, number> = {};
    products.forEach((product, index) => {
      stockByProduct[product.id] = batchLists[index].reduce(
        (sum, batch) => sum + batch.quantity,
        0
      );
    });
    const latestConfirmed =
      stocktakes
        .filter((s) => s.status === "confirmed")
        .sort((a, b) => (b.confirmedAt ?? 0) - (a.confirmedAt ?? 0))[0] ?? null;
    return { open, lines, products, settings, stockByProduct, latestConfirmed };
  }, []);

  const [counts, setCounts] = useState<Record<string, string>>({});
  const [countsFor, setCountsFor] = useState<string | null>(null);
  const [stage, setStage] = useState<"count" | "review">("count");
  const [reviewLines, setReviewLines] = useState<ReviewLine[]>([]);
  const [completed, setCompleted] = useState<ReviewLine[] | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);

  const openId = data?.open?.id ?? null;

  useEffect(() => {
    if (!data || !data.open) return;
    if (countsFor === data.open.id) return;
    const next: Record<string, string> = {};
    for (const line of data.lines) {
      next[line.productId] = String(line.countedQty);
    }
    setCounts(next);
    setCountsFor(data.open.id);
    setStage("count");
    setReviewLines([]);
    setCompleted(null);
    setMessage(null);
  }, [data, countsFor]);

  if (loading && !data) {
    return (
      <div className="card text-center py-8">
        <p className="text-base text-on-surface-variant">Loading stocktake…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4 max-w-4xl">
        <PageHeader title="Stocktake" back={{ to: "/stock", label: "Stock" }} />
        <InlineMessage tone="error">
          <p>Could not load stocktake: {error}</p>
          <button type="button" className="btn-outline mt-3" onClick={() => void reload()}>
            Try again
          </button>
        </InlineMessage>
      </div>
    );
  }

  const products = data?.products ?? [];
  const settings = data?.settings ?? null;
  const stockByProduct = data?.stockByProduct ?? {};
  const sortedProducts = products
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name));

  const handleStart = async () => {
    setBusy(true);
    setMessage(null);
    setCompleted(null);
    setStage("count");
    try {
      await store.openStocktake();
      await reload();
    } catch (err) {
      setMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not start stocktake.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReview = async () => {
    if (!data?.open) return;
    setMessage(null);

    const entries: Array<{ product: Product; countedQty: number }> = [];
    for (const product of sortedProducts) {
      const raw = (counts[product.id] ?? "").trim();
      if (!raw) continue;
      const countedQty = parseNonNegativeNumber(raw);
      if (countedQty === null) {
        setMessage({
          tone: "error",
          text: `Enter a valid counted quantity (0 or more) for ${product.name}.`,
        });
        return;
      }
      entries.push({ product, countedQty });
    }

    setBusy(true);
    try {
      for (const entry of entries) {
        const saved = data.lines.find((l) => l.productId === entry.product.id);
        if (!saved || saved.countedQty !== entry.countedQty) {
          await store.setStocktakeLine(data.open.id, entry.product.id, entry.countedQty);
        }
      }
      const lines: ReviewLine[] = entries.map(({ product, countedQty }) => {
        const systemQty = stockByProduct[product.id] ?? 0;
        return {
          productId: product.id,
          name: product.name,
          unit: product.unit,
          systemQty,
          countedQty,
          difference: countedQty - systemQty,
        };
      });
      await reload();
      setReviewLines(lines);
      setStage("review");
    } catch (err) {
      setMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not save counts.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!data?.open) return;
    setMessage(null);
    setBusy(true);
    try {
      await store.confirmStocktake(data.open.id);
      setCompleted(reviewLines);
      await reload();
    } catch (err) {
      setMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not confirm stocktake.",
      });
    } finally {
      setBusy(false);
    }
  };

  // ---------------- COMPLETED VIEW ----------------
  if (completed) {
    const adjusted = completed.filter((l) => l.difference !== 0);
    return (
      <div className="space-y-5 max-w-4xl">
        <PageHeader
          title="Stocktake complete"
          subtitle="Stock levels have been updated"
          back={{ to: "/stock", label: "Stock" }}
        />

        <InlineMessage tone="success">
          Stocktake confirmed. Stock levels have been adjusted to match your counts.
        </InlineMessage>

        {completed.length === 0 ? (
          <div className="card p-4 sm:p-5">
            <p className="text-base text-on-surface-variant">
              No counts were entered, so no stock adjustments were made.
            </p>
          </div>
        ) : (
          <div className="card p-4 sm:p-5 space-y-3">
            <h2 className="text-lg font-semibold text-on-background">
              {adjusted.length === 0
                ? "All counted items matched"
                : `${adjusted.length} adjustment${adjusted.length === 1 ? "" : "s"} applied`}
            </h2>
            <div className="space-y-3">
              {completed.map((line) => (
                <div
                  key={line.productId}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-base text-on-background">{line.name}</p>
                    <p className="text-sm text-on-surface-variant">
                      System {line.systemQty} · Counted {line.countedQty} {line.unit}
                    </p>
                  </div>
                  <DifferenceBadge difference={line.difference} />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button
            type="button"
            className="btn-outline w-full sm:w-auto"
            onClick={() => void handleStart()}
            disabled={busy || sortedProducts.length === 0}
          >
            {busy ? "Starting…" : "Start another stocktake"}
          </button>
          <Link to="/stock" className="btn-primary w-full sm:w-auto text-center">
            Back to stock
          </Link>
        </div>
      </div>
    );
  }

  // ---------------- NO OPEN STOCKTAKE: LANDING ----------------
  if (!openId) {
    return (
      <div className="space-y-5 max-w-4xl">
        <PageHeader
          title="Stocktake"
          subtitle="Count what's on hand and adjust stock to match"
          back={{ to: "/stock", label: "Stock" }}
        />

        {message && <InlineMessage tone={message.tone}>{message.text}</InlineMessage>}

        <div className="card p-5 sm:p-6 space-y-4">
          <div className="w-12 h-12 rounded-lg bg-surface-bright flex items-center justify-center">
            <ClipboardList size={24} className="text-on-surface-variant" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-on-background">
              Start a stocktake
            </h2>
            <p className="text-base text-on-surface-variant mt-1">
              Compare counted quantities against system stock. Confirming adjusts
              shortages from the nearest-expiry batches first and adds overages as a
              new batch.
            </p>
          </div>

          {sortedProducts.length === 0 ? (
            <div className="space-y-3">
              <p className="text-base text-on-surface-variant">
                Add products to your inventory before starting a stocktake.
              </p>
              <Link to="/stock/new" className="btn-outline inline-flex">
                Add a product
              </Link>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-sm text-on-surface-variant">
                {sortedProducts.length} product{sortedProducts.length === 1 ? "" : "s"} to count
              </p>
              <button
                type="button"
                className="btn-primary w-full sm:w-auto"
                onClick={() => void handleStart()}
                disabled={busy}
              >
                {busy ? "Starting…" : "Start stocktake"}
              </button>
            </div>
          )}
        </div>

        {data?.latestConfirmed && (
          <div className="card p-4">
            <p className="text-sm text-on-surface-variant">Last completed stocktake</p>
            <p className="text-base text-on-background mt-1">
              {data.latestConfirmed.confirmedAt
                ? formatDateBySetting(
                    new Date(data.latestConfirmed.confirmedAt).toISOString().split("T")[0],
                    settings?.dateFormat
                  )
                : "—"}
            </p>
          </div>
        )}
      </div>
    );
  }

  // ---------------- OPEN STOCKTAKE ----------------
  const enteredCount = sortedProducts.filter(
    (p) => (counts[p.id] ?? "").trim() !== ""
  ).length;

  if (stage === "review") {
    const adjustedCount = reviewLines.filter((l) => l.difference !== 0).length;
    const uncounted = sortedProducts.length - reviewLines.length;

    return (
      <div className="space-y-5 max-w-4xl">
        <PageHeader
          title="Review stocktake"
          subtitle="Check the adjustments before confirming"
          back={{ to: "/stock", label: "Stock" }}
        />

        {message && <InlineMessage tone={message.tone}>{message.text}</InlineMessage>}

        <div className="card p-4 sm:p-5 space-y-4">
          {reviewLines.length === 0 ? (
            <p className="text-base text-on-surface-variant">
              No counts were entered. Confirming will simply close this stocktake
              without changing stock.
            </p>
          ) : (
            <div className="space-y-3">
              {reviewLines.map((line) => (
                <div
                  key={line.productId}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-base font-medium text-on-background">{line.name}</p>
                    <p className="text-sm text-on-surface-variant">
                      System {line.systemQty} · Counted {line.countedQty} {line.unit}
                    </p>
                  </div>
                  <DifferenceBadge difference={line.difference} />
                </div>
              ))}
            </div>
          )}

          {uncounted > 0 && (
            <p className="text-sm text-on-surface-variant border-t border-outline pt-3">
              {uncounted} product{uncounted === 1 ? "" : "s"} left blank will stay
              unchanged.
            </p>
          )}

          <p className="text-base text-on-surface-variant border-t border-outline pt-3">
            Confirming applies {adjustedCount} adjustment
            {adjustedCount === 1 ? "" : "s"} to stock. This cannot be undone.
          </p>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button
            type="button"
            className="btn-outline w-full sm:w-auto"
            onClick={() => {
              setMessage(null);
              setStage("count");
            }}
            disabled={busy}
          >
            Back to counting
          </button>
          <button
            type="button"
            className="btn-primary w-full sm:w-auto"
            onClick={() => void handleConfirm()}
            disabled={busy}
          >
            {busy ? "Confirming…" : "Confirm stocktake"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader
        title="Stocktake"
        subtitle="Enter counted quantities next to each item"
        back={{ to: "/stock", label: "Stock" }}
      />

      {message && <InlineMessage tone={message.tone}>{message.text}</InlineMessage>}

      <InlineMessage tone="info">
        Leave an item blank to keep its stock unchanged. Counts are saved when you
        continue to review.
      </InlineMessage>

      {sortedProducts.length === 0 ? (
        <div className="card text-center py-8 space-y-3">
          <p className="text-base text-on-surface-variant">
            No products to count.
          </p>
          <Link to="/stock" className="btn-outline inline-flex">
            Back to stock
          </Link>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {sortedProducts.map((product) => {
              const systemQty = stockByProduct[product.id] ?? 0;
              const raw = counts[product.id] ?? "";
              const diff = liveDifference(raw, systemQty);
              const invalid = raw.trim() !== "" && parseNonNegativeNumber(raw) === null;
              return (
                <div
                  key={product.id}
                  className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-base font-medium text-on-background truncate">
                      {product.name}
                    </p>
                    <p className="text-sm text-on-surface-variant mt-0.5">
                      System: {systemQty} {product.unit}
                    </p>
                    {diff !== null && (
                      <div className="mt-2">
                        <DifferenceBadge difference={diff} />
                      </div>
                    )}
                    {invalid && (
                      <p className="text-sm text-error mt-2">
                        Enter a number of 0 or more.
                      </p>
                    )}
                  </div>
                  <div className="sm:w-44 flex-shrink-0">
                    <label
                      htmlFor={`count-${product.id}`}
                      className="label"
                    >
                      Counted ({product.unit})
                    </label>
                    <input
                      id={`count-${product.id}`}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      className="input"
                      value={raw}
                      placeholder="—"
                      onChange={(e) => {
                        const value = e.target.value;
                        setCounts((prev) => ({ ...prev, [product.id]: value }));
                      }}
                      disabled={busy}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="card p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-base text-on-surface-variant">
              {enteredCount} of {sortedProducts.length} items counted
            </p>
            <button
              type="button"
              className="btn-primary w-full sm:w-auto"
              onClick={() => void handleReview()}
              disabled={busy}
            >
              {busy ? "Saving…" : "Review & confirm"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
