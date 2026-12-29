import { useNavigate } from "react-router-dom";

const navItems = [
  { path: "/dashboard", label: "Home", icon: "grid_view" },
  { path: "/stock", label: "Stock", icon: "inventory_2" },
  { path: "/orders", label: "Orders", icon: "receipt_long" },
  { path: "/more", label: "More", icon: "more_horiz" },
];

export function BottomNav({ currentPath }: { currentPath: string }) {
  const navigate = useNavigate();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-surface-container/60 bg-surface-container-low/95 backdrop-blur-xl">
      <div className="flex h-16 items-center justify-around px-2">
        {navItems.map((item) => {
          const isActive =
            currentPath === item.path || currentPath.startsWith(item.path + "/");
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              aria-current={isActive ? "page" : undefined}
              className={`flex min-w-14 flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-1.5 transition-colors ${
                isActive
                  ? "bg-primary-container/20 text-primary"
                  : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
              <span className="font-label-sm text-label-sm">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
