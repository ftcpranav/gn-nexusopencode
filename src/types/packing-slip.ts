/**
 * Parsed packing slip type.
 *
 * This is a plain data contract with NO AI dependencies. It can be populated
 * from manual entry, a future OCR/AI parser, or a CSV import. The confidence
 * field (0-1) exists so a future parser can flag uncertain lines for review.
 */
export type ParsedPackingSlip = {
  supplier: {
    name: string;
    contact?: string;
  };
  lines: Array<{
    name: string;
    sku?: string;
    barcode?: string;
    qty: number;
    unit: string;
    expiryDate?: string; // ISO date string
    confidence: number; // 0 to 1
  }>;
  receivedAt: number; // timestamp
};

/**
 * Review screen component that works with manually entered data.
 *
 * This component renders a parsed packing slip for review before confirming
 * receipt into inventory. It is intentionally framework-agnostic regarding the
 * source of the data — manual entry, CSV, or a future AI/OCR parser all produce
 * the same ParsedPackingSlip shape.
 *
 * Props:
 *   slip: The parsed packing slip to review.
 *   onConfirm: Called when the reviewer confirms the slip.
 *   onEditLine: Called when a line is edited.
 *   onRemoveLine: Called when a line is removed.
 *   onAddLine: Called when a new line is added.
 */
export type PackingSlipReviewProps = {
  slip: ParsedPackingSlip;
  onConfirm: (slip: ParsedPackingSlip) => void;
  onEditLine?: (index: number, updates: Partial<ParsedPackingSlip["lines"][0]>) => void;
  onRemoveLine?: (index: number) => void;
  onAddLine?: () => void;
};
