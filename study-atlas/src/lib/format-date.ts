// Display-only date formatting (en-IN, IST). Stored formats stay ISO.
// A Date is read by its local calendar day (as date-fns does); a string is a
// yyyy-MM-dd key. Both are formatted as that calendar day, never shifted.
const pad = (n: number) => String(n).padStart(2, "0");
const toDate = (d: Date | string) =>
  new Date(
    (typeof d === "string"
      ? d.slice(0, 10)
      : d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate())) +
      "T12:00:00+05:30",
  );
const fmt = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...opts });
const full = fmt({ day: "numeric", month: "short", year: "numeric" });
const dm = fmt({ day: "numeric", month: "short" });
const dOnly = fmt({ day: "numeric" });
const y = fmt({ year: "numeric" });
const m = fmt({ month: "short" });

/** 17 Dec 2026 */
export function formatDay(date: Date | string) {
  return full.format(toDate(date));
}

/** 17–23 Dec 2026, 28 Dec–3 Jan 2027, or two full dates across years. */
export function formatRange(a: Date | string, b: Date | string) {
  const s = toDate(a);
  const e = toDate(b);
  if (y.format(s) !== y.format(e)) return formatDay(s) + "–" + formatDay(e);
  if (m.format(s) === m.format(e))
    return dOnly.format(s) + "–" + full.format(e);
  return dm.format(s) + "–" + full.format(e);
}
