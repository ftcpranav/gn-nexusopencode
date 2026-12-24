import { useState } from "react";
import {
  User,
  Mail,
  ShieldAlert,
  Link,
  LogOut,
  Bell,
  Smartphone,
  RotateCcw,
  Monitor,
  AlertCircle,
  Package,
} from "lucide-react";
import { useStore } from "../contexts/DataProvider";

export function Settings({ storeId: _storeId }: { storeId: string | null }) {
  const [activeTab, setActiveTab] = useState<"store" | "team" | "suppliers" | "notifications" | "connections" | "account" | "mode">("store");
  const { mode, setMode, isLiveConfigured, store } = useStore();

  const tabs = [
    { id: "store", label: "Store details", icon: User },
    { id: "team", label: "Team & invites", icon: ShieldAlert },
    { id: "suppliers", label: "Suppliers", icon: Mail },
    { id: "notifications", label: "Notifications", icon: Bell },
    { id: "connections", label: "Connections", icon: Link },
    { id: "mode", label: "Mode", icon: Monitor },
    { id: "account", label: "Account", icon: LogOut },
  ];

  const handleResetDemo = () => {
    if (mode !== "demo") {
      alert("Reset demo data is only available in demo mode");
      return;
    }
    if (!window.confirm("Reset all demo data to initial state?")) return;
    store
      .reset()
      .then(() => {
        // Reseeded data is in the singleton; reload to rehydrate the UI
        window.location.reload();
      })
      .catch(() => {
        alert("Demo data could not be reset");
      });
  };

  const handleSimulateSale = async () => {
    if (mode !== "demo") {
      alert("Simulate sale is only available in demo mode");
      return;
    }
    try {
      const products = await store.getProducts();
      for (const p of products) {
        const batches = await store.getBatches(p.id);
        const batchWithStock = batches.find((b) => b.quantity > 0);
        if (!batchWithStock) continue;
        const qty = Math.min(1, batchWithStock.quantity);
        if (qty <= 0) continue;
        await store.recordSale(p.id, qty, p.price);
        alert(`Simulated sale of ${qty} × ${p.name} at ${p.price / 100} per unit`);
        return;
      }
      alert("No stock available to simulate a sale");
    } catch (err) {
      alert("Failed to simulate sale");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold">Settings</h1>
        <p className="text-sm text-on-surface-variant">
          Manage your store and preferences
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto pb-2 border-b border-outline">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab === tab.id
                ? "border-primary text-primary"
                : "border-transparent text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === "store" && (
        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="text-sm font-medium text-on-surface-variant mb-4">
              Store details
            </h2>
            <div className="space-y-3">
              <div>
                <label className="label">Store name</label>
                <input type="text" defaultValue="Maria's Bakery" className="input" />
              </div>
              <div>
                <label className="label">Date format</label>
                <select className="input">
                  <option>DD/MM/YYYY</option>
                  <option>MM/DD/YYYY</option>
                  <option>YYYY-MM-DD</option>
                </select>
              </div>
            </div>
          </div>
          <div className="card p-4">
            <h2 className="text-sm font-medium text-on-surface-variant mb-4">
              Alert thresholds
            </h2>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-sm text-on-surface-variant">Low stock alert</span>
                  <span className="text-sm text-on-surface">10 units</span>
                </div>
                <input type="range" min="0" max="100" defaultValue="10" className="w-full h-2 bg-surface-bright rounded-lg appearance-none cursor-pointer" />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-sm text-on-surface-variant">Expiry warning</span>
                  <span className="text-sm text-on-surface">3 days</span>
                </div>
                <input type="range" min="1" max="30" defaultValue="3" className="w-full h-2 bg-surface-bright rounded-lg appearance-none cursor-pointer" />
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "team" && (
        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="text-sm font-medium text-on-surface-variant mb-4">
              Team members
            </h2>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 bg-surface-bright rounded-lg">
                <div>
                  <div className="text-sm text-on-background">Maria (Owner)</div>
                  <div className="text-xs text-on-surface-variant">maria@bakery.example</div>
                </div>
                <span className="text-xs font-medium bg-primary/10 text-primary px-2 py-0.5 rounded">Owner</span>
              </div>
            </div>
          </div>
          <div className="card p-4">
            <h2 className="text-sm font-medium text-on-surface-variant mb-4">
              Invite staff
            </h2>
            <p className="text-xs text-on-surface-variant mb-3">
              Generate an invite code for staff to join your store
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Enter code"
                className="input flex-1"
                disabled
              />
              <button className="btn-primary text-xs px-4">Generate code</button>
            </div>
          </div>
        </div>
      )}

      {activeTab === "suppliers" && (
        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="text-sm font-medium text-on-surface-variant mb-4">
              Suppliers
            </h2>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 bg-surface-bright rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-surface-container flex items-center justify-center">
                    <Mail size={16} className="text-on-surface-variant" />
                  </div>
                  <div>
                    <div className="text-sm text-on-background">Flour & Co</div>
                    <div className="text-xs text-on-surface-variant">orders@flourco.example</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-medium bg-surface-bright text-on-surface-variant px-2 py-0.5 rounded">Mon, Wed, Fri</span>
                  <span className="text-xs text-on-surface-variant">Cutoff 17:00</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "notifications" && (
        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="text-sm font-medium text-on-surface-variant mb-4">
              Notification toggles
            </h2>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm text-on-background">Low stock alerts</div>
                  <div className="text-xs text-on-surface-variant">Notify when stock is low</div>
                </div>
                <input type="checkbox" className="rounded bg-surface-bright border-outline" defaultChecked />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm text-on-background">Expiry warnings</div>
                  <div className="text-xs text-on-surface-variant">Notify before items expire</div>
                </div>
                <input type="checkbox" className="rounded bg-surface-bright border-outline" defaultChecked />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm text-on-background">Waste alerts</div>
                  <div className="text-xs text-on-surface-variant">Notify on waste logged</div>
                </div>
                <input type="checkbox" className="rounded bg-surface-bright border-outline" defaultChecked />
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "connections" && (
        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="text-sm font-medium text-on-surface-variant mb-4">
              Connections
            </h2>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 bg-surface-bright rounded-lg border border-outline">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-orange-500/10 flex items-center justify-center">
                    <Smartphone size={16} className="text-orange-400" />
                  </div>
                  <div>
                    <div className="text-sm text-on-background">Square</div>
                    <div className="text-xs text-on-surface-variant">Connect POS for auto sales</div>
                  </div>
                </div>
                <button className="text-xs text-primary">Connect</button>
              </div>
              <div className="flex items-center justify-between p-3 bg-surface-bright rounded-lg border border-outline opacity-50">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-surface-container flex items-center justify-center opacity-50">
                    <Link size={16} className="text-on-surface-variant" />
                  </div>
                  <div>
                    <div className="text-sm text-on-surface-variant">Xero</div>
                    <div className="text-xs text-on-surface-variant">Accounting integration</div>
                  </div>
                </div>
                <span className="text-xs text-on-surface-variant">Coming soon</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "account" && (
        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="text-sm font-medium text-on-surface-variant mb-4">
              Account
            </h2>
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 bg-surface-bright rounded-lg border border-outline">
                <div>
                  <div className="text-sm text-on-background">Export your data</div>
                  <div className="text-xs text-on-surface-variant">Download all store data as CSV</div>
                </div>
                <button className="text-xs text-primary">Export</button>
              </div>
              <div className="flex items-center justify-between p-3 bg-surface-bright rounded-lg border border-outline">
                <div>
                  <div className="text-sm text-on-background">Sign out</div>
                  <div className="text-xs text-on-surface-variant">Log out of this device</div>
                </div>
                <button className="text-xs text-error">Sign out</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "mode" && (
        <div className="space-y-5">
          {/* Current mode indicator */}
          <div className="card p-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-medium text-on-surface-variant">Current mode</h2>
                <p className="text-lg font-semibold text-on-background mt-1 capitalize">{mode} mode</p>
              </div>
              <div className={`px-3 py-1 rounded-full text-xs font-medium ${
                mode === "demo"
                  ? "bg-surface-bright text-on-surface"
                  : "bg-primary/10 text-primary"
              }`}>
                {mode === "demo" ? "Demo data" : "Live"}
              </div>
            </div>
          </div>

          {/* Demo mode section */}
          <div className="card p-4">
            <h2 className="text-sm font-medium text-on-surface-variant mb-4">Demo mode</h2>
            <p className="text-sm text-on-surface-variant mb-4">
              Instant access with pre-loaded sample data. No account needed.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => setMode("demo")}
                disabled={mode === "demo"}
                className={`flex-1 py-2.5 rounded-lg font-medium text-sm transition-colors ${
                  mode === "demo"
                    ? "bg-primary text-on-primary"
                    : "bg-surface-bright text-on-surface border border-outline hover:bg-surface-container-high"
                }`}
              >
                {mode === "demo" ? "✓ Active" : "Switch to demo"}
              </button>
              <button
                onClick={handleResetDemo}
                className="flex-1 py-2.5 rounded-lg font-medium text-sm text-on-surface-variant bg-surface-bright border border-outline hover:bg-surface-container-high transition-colors"
              >
                <RotateCcw size={16} className="mr-1 inline" /> Reset demo data
              </button>
            </div>
            <button
              className="w-full mt-3 py-2.5 btn-outline flex items-center justify-center gap-2 text-sm"
              onClick={handleSimulateSale}
            >
              <Package size={16} /> Simulate a sale
            </button>
          </div>

          {/* Live mode section */}
          <div className="card p-4">
            <h2 className="text-sm font-medium text-on-surface-variant mb-4">
              Live mode
            </h2>
            {isLiveConfigured ? (
              <>
                <p className="text-sm text-on-surface-variant mb-4">
                  Your own store with Convex backend, multi-user support, and Square integration.
                </p>
                <button
                  onClick={() => setMode("live")}
                  disabled={mode === "live"}
                  className={`w-full py-2.5 rounded-lg font-medium text-sm transition-colors ${
                    mode === "live"
                      ? "bg-primary text-on-primary"
                      : "bg-surface-bright text-on-surface border border-outline hover:bg-surface-container-high"
                  }`}
                >
                  {mode === "live" ? "✓ Active" : "Switch to live mode"}
                </button>
              </>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-on-surface-variant">
                  Live mode requires a Convex project. Configure <code className="bg-surface-bright px-1.5 py-0.5 rounded text-xs">VITE_CONVEX_URL</code> in <code className="bg-surface-bright px-1.5 py-0.5 rounded text-xs">.env.local</code> to enable.
                </p>
                <button
                  className="w-full py-2.5 btn-outline text-sm opacity-50 cursor-not-allowed"
                  disabled
                >
                  Configure Convex first
                </button>
              </div>
            )}
          </div>

          {/* Data separation notice */}
          <div className="card p-4 border-border/50">
            <div className="flex items-start gap-3">
              <AlertCircle size={18} className="text-warning mt-0.5 flex-shrink-0" />
              <div>
                <h3 className="text-sm font-medium text-on-background">Data separation</h3>
                <p className="text-xs text-on-surface-variant mt-1">
                  Demo and Live modes use completely separate data stores. Changes in one mode never affect the other.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
