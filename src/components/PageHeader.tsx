import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  back?: { to: string; label: string };
  children?: ReactNode;
}

export function PageHeader({ title, subtitle, back, children }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {back && (
          <Link
            to={back.to}
            className="inline-flex items-center gap-1 text-base text-on-surface-variant hover:text-on-background mb-1 min-h-[44px]"
          >
            <ArrowLeft size={18} /> {back.label}
          </Link>
        )}
        <h1 className="text-2xl font-semibold text-on-background">{title}</h1>
        {subtitle && (
          <p className="text-base text-on-surface-variant mt-1">{subtitle}</p>
        )}
      </div>
      {children && (
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      )}
    </div>
  );
}
