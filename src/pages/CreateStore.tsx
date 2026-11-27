import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { ArrowRight, ArrowLeft, CheckCircle, Store, CreditCard, Upload, Scan } from "lucide-react";

const steps = [
  { id: "store", label: "Store name", icon: Store },
  { id: "sales", label: "How you take sales", icon: CreditCard },
  { id: "products", label: "Add products", icon: Upload },
  { id: "done", label: "Done", icon: CheckCircle },
];

export function CreateStore({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [storeName, setStoreName] = useState("");
  const [salesMethod, setSalesMethod] = useState("");

  const createStore = useMutation(api.stores.create);

  const handleCreateStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName.trim()) return;
    const storeId = await createStore({ name: storeName });
    // Move past this step - store created
    setStep(1);
  };

  const isLastStep = step === steps.length - 1;

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface p-4">
      <div className="w-full max-w-md">
        {/* Progress */}
        <div className="space-y-2 mb-6">
          {steps.map((s, i) => (
            <div key={s.id} className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium transition-colors ${
                i < step
                  ? "bg-primary text-on-primary"
                  : i === step
                    ? "bg-surface-bright text-on-surface border border-outline"
                    : "text-on-surface-variant"
              }`}>
                {i < step ? <CheckCircle size={12} /> : i + 1}
              </div>
              <span className={`text-sm font-medium ${
                i <= step ? "text-on-background" : "text-on-surface-variant"
              }`}>
                {s.label}
              </span>
              {i < steps.length - 1 && (
                <div className={`h-px flex-1 ${
                  i < step ? "bg-primary" : "bg-surface-bright"
                }`} />
              )}
            </div>
          ))}
        </div>

        {/* Step content */}
        <div className="bg-surface-container rounded-xl border border-outline p-6 min-h-[400px]">
          {step === 0 && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-on-background">What's your store name?</h2>
              <p className="text-sm text-on-surface-variant">This will appear on receipts and reports.</p>
              <form onSubmit={handleCreateStore}>
                <div className="space-y-3">
                  <label className="label">Store name</label>
                  <input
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
                  className="w-full py-2.5 btn-primary disabled:opacity-50 text-sm font-medium"
                >
                  Continue
                </button>
              </form>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-on-background">How do you take sales?</h2>
              <p className="text-sm text-on-surface-variant">Choose your point of sale method.</p>
              <div className="space-y-3">
                {[
                  { id: "square", label: "Square", desc: "Connect Square POS" },
                  { id: "other", label: "Other POS", desc: "Manual entry" },
                  { id: "none", label: "None", desc: "No POS system" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setSalesMethod(opt.id)}
                    className={`w-full py-3 px-4 rounded-lg text-left border transition-colors text-sm ${
                      salesMethod === opt.id
                        ? "bg-primary border-primary text-on-primary"
                        : "border-outline text-on-surface-variant hover:bg-surface-bright"
                    }`}
                  >
                    <div className="font-medium">{opt.label}</div>
                    <div className="text-xs text-on-surface-variant">{opt.desc}</div>
                  </button>
                ))}
              </div>
              <div className="flex justify-between">
                <button
                  onClick={() => setStep(0)}
                  className="text-sm text-on-surface-variant hover:text-on-background"
                >
                  <ArrowLeft size={16} className="mr-1" /> Back
                </button>
                <button
                  onClick={() => setStep(2)}
                  disabled={!salesMethod}
                  className="w-auto py-2.5 btn-primary disabled:opacity-50 text-sm font-medium"
                >
                  Continue <ArrowRight size={16} className="ml-1" />
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-on-background">Add products</h2>
              <p className="text-sm text-on-surface-variant">Scan barcodes or import a CSV file.</p>
              <div className="space-y-4">
                <button
                  className="w-full py-4 btn-outline flex items-center justify-center gap-2 border-2 border-dashed"
                  onClick={() => {}}
                >
                  <Scan size={20} /> Scan barcodes
                </button>
                <button
                  className="w-full py-4 btn-outline flex items-center justify-center gap-2"
                  onClick={() => {}}
                >
                  <Upload size={20} /> Import CSV
                </button>
              </div>
              <p className="text-xs text-on-surface-variant text-center">
                You can add products later from the Stock screen
              </p>
              <div className="flex justify-between">
                <button
                  onClick={() => setStep(1)}
                  className="text-sm text-on-surface-variant hover:text-on-background"
                >
                  <ArrowLeft size={16} className="mr-1" /> Back
                </button>
                <button
                  onClick={() => setStep(3)}
                  className="w-auto py-2.5 btn-primary text-sm font-medium"
                >
                  Done <ArrowRight size={16} className="ml-1" />
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="text-center space-y-6">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                <CheckCircle size={32} className="text-primary" />
              </div>
              <h2 className="text-lg font-semibold text-on-background">Setup complete!</h2>
              <p className="text-sm text-on-surface-variant">
                Your store is ready. Start managing your inventory.
              </p>
              <button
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
