/**
 * Display and parsing helpers shared by UI screens.
 * Money is always stored as integer cents; UI displays/accepts dollars.
 */

import { formatDateDisplay } from "../core/date";

/** Format integer cents as "$12.34". */
export function formatMoney(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

/** Format integer cents for a money text input ("12.34"). */
export function formatMoneyInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

/**
 * Parse a money input (dollars) into integer cents.
 * Returns null if the input is empty, negative, or has more than 2 decimals.
 */
export function parseMoneyInput(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, fraction = ""] = trimmed.split(".");
  const cents = parseInt(whole, 10) * 100 + parseInt((fraction + "00").slice(0, 2), 10);
  return Number.isFinite(cents) ? cents : null;
}

/** Parse a non-negative integer input. Returns null if invalid. */
export function parseNonNegativeInt(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = parseInt(trimmed, 10);
  return Number.isFinite(n) ? n : null;
}

/** Parse a non-negative number (e.g. quantities in kg). Returns null if invalid. */
export function parseNonNegativeNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

/** Format an ISO date (YYYY-MM-DD) using the store date format setting. */
export function formatDateBySetting(isoDate: string, dateFormat?: string): string {
  if (!isoDate) return "—";
  const d = new Date(isoDate + "T00:00:00");
  if (Number.isNaN(d.getTime())) return isoDate;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = String(d.getFullYear());
  switch (dateFormat) {
    case "MM/DD/YYYY":
      return `${mm}/${dd}/${yyyy}`;
    case "YYYY-MM-DD":
      return `${yyyy}-${mm}-${dd}`;
    case "DD/MM/YYYY":
    default:
      return formatDateDisplay(isoDate);
  }
}
