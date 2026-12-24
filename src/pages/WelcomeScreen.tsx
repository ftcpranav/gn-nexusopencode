import { useState } from "react";
import { useStore } from "../contexts/DataProvider";
import { Package, CreditCard, ArrowRight, CheckCircle, AlertCircle } from "lucide-react";

export function WelcomeScreen({ onComplete }: { onComplete: (mode: "demo" | "live") => void }) {
  const { setMode, isLiveConfigured } = useStore();
  const [selected, setSelected] = useState<"demo" | "live">("demo");

  const handleContinue = () => {
    if (selected === "live" && !isLiveConfigured) {
      alert("Live mode requires Convex configuration. Please set VITE_CONVEX_URL first.");
      return;
    }
    onComplete(selected);
  };

  return (
    <div className="min-h-screen bg-surface text-on-background flex flex-col">
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-2xl">
          {/* Logo */}
          <div className="text-center mb-10">
            <div className="w-20 h-20 mx-auto mb-4 bg-primary rounded-xl flex items-center justify-center">
              <Package size={32} className="text-on-primary" />
            </div>
            <h1 className="text-3xl font-semibold text-on-background">Welcome to GN Nexus</h1>
            <p className="text-on-surface-variant mt-2">
              Inventory &amp; ordering for small independent shops
            </p>
          </div>

          {/* Mode selection cards */}
          <div className="space-y-4">
            {/* Demo mode card */}
            <button
              onClick={() => setSelected("demo")}
              className={`w-full p-6 rounded-xl border-2 text-left transition-all ${
                selected === "demo"
                  ? "border-primary bg-primary/5"
                  : "border-outline bg-surface-container hover:border-primary/50"
              }`}
            >
              <div className="flex items-start gap-4">
                <div className={`w-12 h-12 rounded-lg flex items-center justify-center flex-shrink-0 ${
                  selected === "demo" ? "bg-primary text-on-primary" : "bg-surface-bright text-on-surface"
                }`}>
                  <Package size={24} />
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-lg font-semibold text-on-background">Try the demo</h2>
                  <p className="text-sm text-on-surface-variant mt-1">
                    Instant access with pre-loaded data for Maria's Bakery.
                    No account needed. Everything works offline.
                  </p>
                  <div className="flex items-center gap-2 mt-3 text-xs text-on-surface-variant">
                    <CheckCircle size={14} className="text-success" />
                    <span>16 products, 3 suppliers</span>
                    <CheckCircle size={14} className="text-success ml-2" />
                    <span>Batches with varied expiry</span>
                    <CheckCircle size={14} className="text-success ml-2" />
                    <span>Sales history & open order</span>
                  </div>
                </div>
                {selected === "demo" && (
                  <AlertCircle size={24} className="text-primary flex-shrink-0" />
                )}
              </div>
            </button>

            {/* Live mode card */}
            <button
              onClick={() => setSelected("live")}
              disabled={!isLiveConfigured}
              className={`w-full p-6 rounded-xl border-2 text-left transition-all ${
                selected === "live"
                  ? "border-primary bg-primary/5"
                  : isLiveConfigured
                    ? "border-outline bg-surface-container hover:border-primary/50"
                    : "border-outline/50 bg-surface/50 text-on-surface/50 cursor-not-allowed"
              }`}
            >
              <div className="flex items-start gap-4">
                <div className={`w-12 h-12 rounded-lg flex items-center justify-center flex-shrink-0 ${
                  selected === "live" ? "bg-primary text-on-primary" : isLiveConfigured ? "bg-surface-bright text-on-surface" : "bg-surface-bright/50 text-on-surface/50"
                }`}>
                  <CreditCard size={24} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-semibold text-on-background">Use my own business</h2>
                    {!isLiveConfigured && (
                      <span className="text-xs bg-warning/20 text-warning px-2 py-0.5 rounded">
                        Not configured
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-on-surface-variant mt-1">
                    {isLiveConfigured
                      ? "Sign in with Convex Auth, create your store, and start managing real inventory."
                      : "Requires Convex project. Set VITE_CONVEX_URL in .env.local to enable."}
                  </p>
                  {isLiveConfigured && (
                    <div className="flex items-center gap-2 mt-3 text-xs text-on-surface-variant">
                      <CheckCircle size={14} className="text-success" />
                      <span>Convex Auth (email/password)</span>
                      <CheckCircle size={14} className="text-success ml-2" />
                      <span>Multi-store & team invites</span>
                      <CheckCircle size={14} className="text-success ml-2" />
                      <span>Square POS integration</span>
                    </div>
                  )}
                </div>
                {selected === "live" && (
                  <AlertCircle size={24} className="text-primary flex-shrink-0" />
                )}
                {!isLiveConfigured && selected !== "live" && (
                  <div className="flex items-center gap-2 text-xs text-on-surface/50 flex-shrink-0">
                    <AlertCircle size={14} />
                    <span>Disabled</span>
                  </div>
                )}
              </div>
            </button>
          </div>

          {/* Continue button */}
          <button
            onClick={() => {
              if (selected === "live" && !isLiveConfigured) return;
            }}
            disabled={selected === "live" && !isLiveConfigured}
            className="w-full mt-8 py-3.5 btn-primary text-base font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="flex items-center justify-center gap-2">
              {selected === "demo" ? "Start demo" : "Sign in to Convex"}
              <ArrowRight size={18} />
            </span>
          </button>

          <p className="text-center text-xs text-on-surface-variant mt-4">
            You can switch modes anytime from Settings
          </p>
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-outline py-4 px-6">
        <p className="text-xs text-on-surface-variant text-center">
          GN Nexus &mdash; Built for bakeries, cafes &amp; grocers
        </p>
      </div>
    </div>
  );
}
