import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";

type Tone = "error" | "success" | "info";

const styles: Record<Tone, string> = {
  error: "border-error/50 bg-error/10 text-error",
  success: "border-primary/50 bg-primary/10 text-on-background",
  info: "border-outline bg-surface-bright text-on-surface-variant",
};

export function InlineMessage({
  tone = "info",
  children,
}: {
  tone?: Tone;
  children: ReactNode;
}) {
  const Icon = tone === "error" ? AlertCircle : tone === "success" ? CheckCircle2 : Info;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-2 rounded-lg border px-4 py-3 text-base ${styles[tone]}`}
    >
      <Icon size={20} className="mt-0.5 flex-shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
