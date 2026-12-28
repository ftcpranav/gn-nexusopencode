/** Delivery weekday keys and labels, in display order. */
export const DELIVERY_DAYS: Array<{ key: string; label: string; short: string }> = [
  { key: "mon", label: "Monday", short: "Mon" },
  { key: "tue", label: "Tuesday", short: "Tue" },
  { key: "wed", label: "Wednesday", short: "Wed" },
  { key: "thu", label: "Thursday", short: "Thu" },
  { key: "fri", label: "Friday", short: "Fri" },
  { key: "sat", label: "Saturday", short: "Sat" },
  { key: "sun", label: "Sunday", short: "Sun" },
];

/** Format a list of delivery day keys as "Mon, Wed, Fri". */
export function formatDeliveryDays(days: string[]): string {
  if (days.length === 0) return "No delivery days";
  const ordered = DELIVERY_DAYS.filter((d) => days.includes(d.key)).map((d) => d.short);
  const unknown = days.filter((d) => !DELIVERY_DAYS.some((x) => x.key === d));
  return [...ordered, ...unknown].join(", ");
}
