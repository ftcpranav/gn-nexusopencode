import { useNavigate } from "react-router-dom";
import { Home, Package, ShoppingCart, Trash2, BarChart3, Settings } from "lucide-react";
import { useStore } from "../contexts/DataProvider";

const navItems = [
  { path: "/dashboard", label: "Home", icon: Home },
  { path: "/stock", label: "Stock", icon: Package },
  { path: "/orders", label: "Orders", icon: ShoppingCart },
  { path: "/waste", label: "Waste", icon: Trash2 },
  { path: "/reports", label: "Reports", icon: BarChart3 },
  { path: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar({ storeId }: { storeId: string | null }) {
  const navigate = useNavigate();
  const { mode } = useStore();

  return (
    <aside className="fixed left-0 top-0 h-full w-64 bg-surface-container border-r border-outline flex flex-col">
      <div className="p-5">
        <div className="flex items-center gap-2 mb-8">
          <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
            <svg className="w-5 h-5 text-on-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <span className="text-sm font-semibold text-on-background">GN Nexus</span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-medium ${
              mode === "demo"
                ? "bg-warning/20 text-warning"
                : "bg-primary/10 text-primary"
            }`}
          >
            {mode === "demo" ? "Demo data" : "Live"}
          </span>
          <span className="text-xs text-on-surface-variant">
            {mode === "demo" ? "Saved on this device" : storeId ? "Store connected" : "No store"}
          </span>
        </div>
      </div>

      <nav className="flex-1 px-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={`flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-colors ${
                "text-on-surface-variant hover:bg-surface-bright hover:text-on-surface"
              }`}
            >
              <Icon size={18} />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-outline">
        <button
          onClick={() => {}}
          className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-error-container hover:bg-error-container/20 rounded-lg transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7" />
          </svg>
          Sign out
        </button>
      </div>
    </aside>
  );
}
