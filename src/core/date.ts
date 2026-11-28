/**
 * Date helpers for GN Nexus.
 * Default display format: DD/MM/YYYY.
 * Internal storage: ISO date strings (YYYY-MM-DD).
 * Pure functions — no dependencies.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Format an ISO date (YYYY-MM-DD) as DD/MM/YYYY. */
export function formatDateDisplay(isoDate: IsoDate): string {
  const d = new Date(isoDate + "T00:00:00");
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/** Parse a DD/MM/YYYY string to an ISO date (YYYY-MM-DD). Returns null if invalid. */
export function parseDateDisplay(input: string): IsoDate | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(input.trim());
  if (!m) return null;
  const dd = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  const yyyy = parseInt(m[3], 10);
  const d = new Date(yyyy, mm - 1, dd);
  if (d.getFullYear() !== yyyy || d.getMonth() !== mm - 1 || d.getDate() !== dd) {
    return null;
  }
  return `${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

/** Today's date as an ISO date string (YYYY-MM-DD), local time. */
export function todayIso(): IsoDate {
  return new Date().toISOString().split("T")[0];
}

/** Days between two ISO dates (inclusive of start, exclusive of end). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.ceil((new Date(to).getTime() - new Date(from).getTime()) / DAY_MS);
}

/** Add days to an ISO date. */
export function addDays(isoDate: IsoDate, days: number): IsoDate {
  const d = new Date(isoDate + "T00:00:00");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

/** Is the given ISO date expired (strictly before today)? */
export function isExpired(expiryDate: IsoDate, referenceDate: IsoDate = todayIso()): boolean {
  return new Date(expiryDate).getTime() < new Date(referenceDate).getTime();
}

/** Days until expiry, negative if already expired. Compares date-only (midnight) values. */
export function daysToExpiry(expiryDate: IsoDate, referenceDate: IsoDate = todayIso()): number {
  const expiry = new Date(expiryDate + "T00:00:00").getTime();
  const ref = new Date(referenceDate + "T00:00:00").getTime();
  return Math.round((expiry - ref) / DAY_MS);
}

export type IsoDate = string;
