import { useNavigate } from "react-router-dom";
import {
  Home,
  Package,
  ShoppingCart,
  MoreHorizontal,
  Trash2,
  Barcode,
} from "lucide-react";

const navItems = [
  { path: "/dashboard", label: "Home", icon: Home },
  { path: "/stock", label: "Stock", icon: Package },
  { path: "/orders", label: "Orders", icon: ShoppingCart },
  { path: "/more", label: "More", icon: MoreHorizontal },
];

export function BottomNav({ currentPath }: { currentPath: string }) {
  const navigate = useNavigate();

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-surface border-t border-outline p-2">
      <div className="flex justify-around items-center h-12">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentPath === item.path || currentPath.startsWith(item.path + "/");
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={`flex flex-col items-center justify-center p-2 rounded-lg transition-colors ${
                isActive
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant hover:bg-surface-bright"
              }`}
            >
              <Icon size={20} />
              <span className={isActive ? "text-[10px] font-medium" : "text-[10px]"}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
