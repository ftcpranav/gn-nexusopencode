import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import {
  ArrowRight,
  ArrowLeft,
  CheckCircle,
  Store,
  Package,
  Plus,
} from "lucide-react";

const steps = [
  { id: "store", label: "Store name", icon: Store },
  { id: "products", label: "Products", icon: Package },
  { id: "done", label: "Done", icon: CheckCircle },
];

export function CreateStore({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [storeName, setStoreName] = useState("");
  const [withSampleData, setWithSampleData] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createStore = useMutation(api.stores.create);

  const handleCreateStore = async () => {
    if (!storeName.trim() || creating) return;
    setCreating(true);
    setError(null);
    try {
      await createStore({
        name: storeName.trim(),
        withSampleData,
      });
      setStep(2);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not create your store. Please try again."
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface p-4">
      <div className="w-full max-w-md">
        {/* Progress */}
        <div className="space-y-2 mb-6">
          {steps.map((s, i) => (
            <div key={s.id} className="flex items-center gap-2">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium transition-colors ${
                  i < step
                    ? "bg-primary text-on-primary"
                    : i === step
                      ? "bg-surface-bright text-on-surface border border-outline"
                      : "text-on-surface-variant"
                }`}
              >
                {i < step ? <CheckCircle size={12} /> : i + 1}
              </div>
              <span
                className={`text-sm font-medium ${
                  i <= step ? "text-on-background" : "text-on-surface-variant"
                }`}
              >
                {s.label}
              </span>
              {i < steps.length - 1 && (
                <div
                  className={`h-px flex-1 ${
                    i < step ? "bg-primary" : "bg-surface-bright"
                  }`}
                />
              )}
            </div>
          ))}
        </div>

        {/* Step content */}
        <div className="bg-surface-container rounded-xl border border-outline p-6 min-h-[400px]">
          {step === 0 && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-on-background">
                What's your store name?
              </h2>
              <p className="text-sm text-on-surface-variant">
                This will appear on receipts and reports.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!storeName.trim()) return;
                  setStep(1);
                }}
              >
                <div className="space-y-3">
                  <label className="label" htmlFor="store-name">
                    Store name
                  </label>
                  <input
                    id="store-name"
                    type="text"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="e.g. Maria's Bakery"
                    className="input"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={!storeName.trim()}
                  className="w-full mt-5 py-2.5 btn-primary disabled:opacity-50 text-sm font-medium"
                >
                  Continue <ArrowRight size={16} className="ml-1 inline" />
                </button>
              </form>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-on-background">
                How would you like to start?
              </h2>
              <p className="text-sm text-on-surface-variant">
                You can add or change products later from the Stock screen.
              </p>
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setWithSampleData(true)}
                  className={`w-full p-4 rounded-lg text-left border transition-colors ${
                    withSampleData
                      ? "bg-primary/5 border-primary"
                      : "border-outline hover:bg-surface-bright"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                        withSampleData
                          ? "bg-primary text-on-primary"
                          : "bg-surface-bright text-on-surface"
                      }`}
                    >
                      <Package size={20} />
                    </div>
                    <div>
                      <div className="font-medium text-on-background">
                        Start with sample catalog
                      </div>
                      <div className="text-xs text-on-surface-variant mt-1">
                        16 bakery products, 3 suppliers, stock batches and
                        sales history. Great for exploring.
                      </div>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setWithSampleData(false)}
                  className={`w-full p-4 rounded-lg text-left border transition-colors ${
                    !withSampleData
                      ? "bg-primary/5 border-primary"
                      : "border-outline hover:bg-surface-bright"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                        !withSampleData
                          ? "bg-primary text-on-primary"
                          : "bg-surface-bright text-on-surface"
                      }`}
                    >
                      <Plus size={20} />
                    </div>
                    <div>
                      <div className="font-medium text-on-background">
                        Start empty
                      </div>
                      <div className="text-xs text-on-surface-variant mt-1">
                        A clean store with no products or suppliers.
                      </div>
                    </div>
                  </div>
                </button>
              </div>

              {error && (
                <p className="text-sm text-error" role="alert">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep(0)}
                  disabled={creating}
                  className="text-sm text-on-surface-variant hover:text-on-background disabled:opacity-50"
                >
                  <ArrowLeft size={16} className="mr-1 inline" /> Back
                </button>
                <button
                  type="button"
                  onClick={handleCreateStore}
                  disabled={creating || !storeName.trim()}
                  className="w-auto py-2.5 px-5 btn-primary disabled:opacity-50 text-sm font-medium"
                >
                  {creating ? "Creating store…" : "Finish setup"}
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="text-center space-y-6">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                <CheckCircle size={32} className="text-primary" />
              </div>
              <h2 className="text-lg font-semibold text-on-background">
                Setup complete!
              </h2>
              <p className="text-sm text-on-surface-variant">
                {withSampleData
                  ? "Your store is ready with a sample catalog."
                  : "Your store is ready. Start managing your inventory."}
              </p>
              <button
                type="button"
                onClick={onDone}
                className="w-full py-2.5 btn-primary text-sm font-medium"
              >
                Go to dashboard
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
