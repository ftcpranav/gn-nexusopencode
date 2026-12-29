import { Link, useLocation } from "react-router-dom";
import { useStore } from "../contexts/DataProvider";
import { useStoreData } from "../hooks/useStoreData";
import { useComingSoon } from "./ComingSoon";

interface NavItem {
  path: string;
  label: string;
  icon: string;
  pending?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { path: "/dashboard", label: "Dashboard", icon: "grid_view" },
  { path: "/stock", label: "Stock Inventory", icon: "inventory_2" },
  { path: "/orders", label: "Orders", icon: "receipt_long" },
  { path: "/deliveries", label: "Deliveries", icon: "local_shipping", pending: true },
  { path: "/waste", label: "Waste Log", icon: "delete_sweep" },
  { path: "/settings", label: "Settings", icon: "settings" },
];

const INACTIVE =
  "flex items-center gap-space-sm px-space-md py-space-sm rounded-xl font-label-md text-label-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors";
const ACTIVE =
  "flex items-center gap-space-sm px-space-md py-space-sm transition-colors bg-primary-container text-on-primary-container font-label-md text-label-md rounded-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]";

export function Sidebar(_props: { storeId: string | null }) {
  const { store } = useStore();
  const { notify } = useComingSoon();
  const location = useLocation();
  const { data: storeName } = useStoreData(() => store.getStoreName(), []);

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(path + "/");

  return (
    <aside className="fixed left-0 top-0 z-50 flex h-full w-64 flex-col justify-between bg-surface-container-low py-space-lg">
      <div className="flex flex-col gap-space-lg">
        <Link to="/dashboard" className="flex items-center gap-space-sm px-space-lg">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-container">
            <span className="material-symbols-outlined text-[22px] text-on-primary-container">
              bakery_dining
            </span>
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-headline-sm text-headline-sm text-on-surface">
              GN Nexus
            </span>
            <span className="truncate font-label-sm text-label-sm text-on-surface-variant">
              {storeName ?? "Maria's Bakery"}
            </span>
          </div>
        </Link>

        <nav className="flex flex-col gap-space-xs px-space-sm">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.path);
            if (item.pending) {
              return (
                <button
                  key={item.path}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => notify(item.label)}
                  className={active ? `${ACTIVE} w-full` : `${INACTIVE} w-full`}
                >
                  <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              );
            }
            return (
              <Link
                key={item.path}
                to={item.path}
                aria-current={active ? "page" : undefined}
                className={active ? ACTIVE : INACTIVE}
              >
                <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="px-space-md">
        <div className="flex items-center justify-between rounded-xl bg-surface-container p-space-sm">
          <div className="flex min-w-0 items-center gap-space-sm">
            <div className="h-2 w-2 shrink-0 rounded-full bg-primary" />
            <span className="truncate font-label-sm text-label-sm text-on-surface-variant">
              Counter Terminal #1
            </span>
          </div>
          <span className="font-label-sm text-label-sm text-primary">Online</span>
        </div>
      </div>
    </aside>
  );
}
