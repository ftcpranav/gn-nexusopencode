import { Minus, Plus } from "lucide-react";

interface QuantityStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  ariaLabel: string;
}

/** Accessible 44px tap-target quantity stepper. */
export function QuantityStepper({
  value,
  onChange,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  disabled = false,
  ariaLabel,
}: QuantityStepperProps) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));

  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label={ariaLabel}>
      <button
        type="button"
        aria-label={`Decrease ${ariaLabel}`}
        onClick={() => onChange(clamp(value - step))}
        disabled={disabled || value <= min}
        className="w-11 h-11 flex items-center justify-center rounded-lg border border-outline bg-surface-bright text-on-background hover:bg-surface-container-high disabled:opacity-40"
      >
        <Minus size={18} />
      </button>
      <input
        type="number"
        inputMode="numeric"
        aria-label={ariaLabel}
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(e) => {
          const next = Number(e.target.value);
          if (Number.isFinite(next)) onChange(clamp(next));
          else onChange(min);
        }}
        className="w-16 h-11 text-center rounded-lg border border-outline bg-surface text-on-background text-base font-medium focus:border-primary outline-none"
      />
      <button
        type="button"
        aria-label={`Increase ${ariaLabel}`}
        onClick={() => onChange(clamp(value + step))}
        disabled={disabled || value >= max}
        className="w-11 h-11 flex items-center justify-center rounded-lg border border-outline bg-surface-bright text-on-background hover:bg-surface-container-high disabled:opacity-40"
      >
        <Plus size={18} />
      </button>
    </div>
  );
}
