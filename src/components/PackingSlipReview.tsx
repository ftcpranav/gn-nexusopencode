import React from "react";
import { ParsedPackingSlip, PackingSlipReviewProps } from "../types/packing-slip";
import { Plus, Trash2, Edit2, Check, ChevronRight } from "lucide-react";

export function PackingSlipReview({
  slip,
  onConfirm,
  onEditLine,
  onRemoveLine,
  onAddLine,
}: PackingSlipReviewProps) {
  const needsReview = slip.lines.some((l) => l.confidence < 1);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-on-background">
          Review packing slip
        </h1>
        <p className="text-sm text-on-surface-variant">
          Confirm items received from <strong>{slip.supplier.name}</strong>
        </p>
      </div>

      {needsReview && (
        <div className="card border border-warning/20 bg-warning/5">
          <div className="flex items-center gap-2 p-3">
            <svg className="w-4 h-4 text-warning" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="text-sm text-warning">
              Some lines have low confidence — please review before confirming.
            </span>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-outline">
              <th className="pb-2 text-xs font-medium text-on-surface-variant">Item</th>
              <th className="pb-2 text-xs font-medium text-on-surface-variant text-right w-24">Qty</th>
              <th className="pb-2 text-xs font-medium text-on-surface-variant text-right w-24">Expiry</th>
              <th className="pb-2 text-xs font-medium text-on-surface-variant text-right w-20">Confidence</th>
              <th className="pb-2 text-xs font-medium text-on-surface-variant text-right w-20">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline/50">
            {slip.lines.map((line, index) => (
              <tr key={index} className="hover:bg-surface-bright/50 transition-colors">
                <td className="py-3">
                  <div className="text-sm text-on-background">{line.name}</div>
                  {line.sku && (
                    <div className="text-xs text-on-surface-variant">SKU: {line.sku}</div>
                  )}
                </td>
                <td className="py-3 text-right">
                  <span className="text-sm font-medium text-on-background">
                    {line.qty} {line.unit}
                  </span>
                </td>
                <td className="py-3 text-right">
                  <span className={`text-sm font-medium ${
                    line.expiryDate ? "text-on-background" : "text-on-surface-variant"
                  }`}>
                    {line.expiryDate || "—"}
                  </span>
                </td>
                <td className="py-3 text-right">
                  <span className={`text-xs font-medium rounded-full px-2 py-0.5 ${
                    line.confidence >= 1
                      ? "bg-surface-bright text-on-surface"
                      : line.confidence >= 0.7
                        ? "bg-warning/10 text-warning border border-warning/30"
                        : "bg-error/10 text-error border border-error/30"
                  }`}>
                    {(line.confidence * 100).toFixed(0)}%
                  </span>
                </td>
                <td className="py-3 text-right">
                  <div className="flex items-center justify-end gap-1">
                    {onEditLine && (
                      <button
                        onClick={() => onEditLine(index, {})}
                        className="p-1.5 text-on-surface-variant hover:text-on-background hover:bg-surface-bright rounded"
                        title="Edit line"
                      >
                        <Edit2 size={14} />
                      </button>
                    )}
                    {onRemoveLine && (
                      <button
                        onClick={() => onRemoveLine(index)}
                        className="p-1.5 text-error hover:bg-error/10 rounded"
                        title="Remove line"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-between items-center pt-4">
        <div className="flex items-center gap-2">
          <button
            onClick={onAddLine}
            className="flex items-center gap-1 px-3 py-2 text-xs font-medium bg-surface-bright text-on-surface border border-outline rounded-lg hover:bg-surface-container-high transition-colors"
          >
            <Plus size={14} /> Add line
          </button>
        </div>
        <button
          onClick={() => onConfirm(slip)}
          disabled={needsReview}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium transition-colors disabled:opacity-50 ${
            needsReview
              ? "bg-surface-bright text-on-surface border border-outline cursor-not-allowed"
              : "bg-primary text-on-primary"
          }"
        >
          {needsReview ? (
            <>
              <span>Fix low-confidence lines</span>
              <ChevronRight size={14} />
            </>
          ) : (
            <>
              <Check size={16} /> Confirm receipt
            </>
          )}
        </button>
      </div>
    </div>
  );
}
