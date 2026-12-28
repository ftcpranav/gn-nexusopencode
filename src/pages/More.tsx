import { Link } from "react-router-dom";
import { BarChart3, ChevronRight, Settings, Trash2 } from "lucide-react";
import { PageHeader } from "../components/PageHeader";

const links = [
  { to: "/waste", label: "Waste log", description: "Record spoilage and waste", icon: Trash2 },
  { to: "/reports", label: "Reports", description: "Waste, stockouts and savings", icon: BarChart3 },
  { to: "/settings", label: "Settings", description: "Store, suppliers and preferences", icon: Settings },
];

export function More() {
  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title="More" subtitle="Waste, reports and settings" />
      <div className="space-y-2">
        {links.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="card flex items-center justify-between gap-3 p-4 hover:bg-surface-bright transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-lg bg-surface-bright flex items-center justify-center flex-shrink-0">
                  <Icon size={20} className="text-on-surface-variant" />
                </div>
                <div className="min-w-0">
                  <div className="text-base font-medium text-on-background">{item.label}</div>
                  <div className="text-sm text-on-surface-variant">{item.description}</div>
                </div>
              </div>
              <ChevronRight size={20} className="text-on-surface-variant flex-shrink-0" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
