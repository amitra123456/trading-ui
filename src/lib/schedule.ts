/**
 * Twice-daily scan schedule: CSP-Scanner and CC-Scanner run on NYSE trading days
 * at 12:30 PM ET and 3:30 PM ET.
 * Full-day NYSE holidays are skipped (list below; extend it each year).
 */

export const SCAN_SLOTS_ET: { hour: number; minute: number; label: string }[] = [
  { hour: 12, minute: 30, label: "12:30 PM ET" },
  { hour: 15, minute: 30, label: "3:30 PM ET" },
];

// NYSE full-day closures (observed dates), 2026-2027
const NYSE_HOLIDAYS = new Set<string>([
  "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19",
  "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
  "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18",
  "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24",
]);

function etParts(d: Date) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short",
  });
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(d)) p[part.type] = part.value;
  return {
    y: Number(p.year), m: Number(p.month), d: Number(p.day),
    hh: Number(p.hour) % 24, mm: Number(p.minute),
  };
}

const iso = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export function isTradingDay(y: number, m: number, d: number): boolean {
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dow !== 0 && dow !== 6 && !NYSE_HOLIDAYS.has(iso(y, m, d));
}

export function nextScanSlot(now: Date = new Date()): { date: string; hour: number; minute: number; label: string } {
  const t = etParts(now);
  const nowMin = t.hh * 60 + t.mm;
  if (isTradingDay(t.y, t.m, t.d)) {
    for (const slot of SCAN_SLOTS_ET) {
      if (nowMin < slot.hour * 60 + slot.minute) {
        return { date: iso(t.y, t.m, t.d), ...slot };
      }
    }
  }
  let day = new Date(Date.UTC(t.y, t.m - 1, t.d) + 86400000);
  for (let i = 0; i < 15; i++) {
    const y = day.getUTCFullYear(), m = day.getUTCMonth() + 1, d = day.getUTCDate();
    if (isTradingDay(y, m, d)) {
      return { date: iso(y, m, d), ...SCAN_SLOTS_ET[0] };
    }
    day = new Date(day.getTime() + 86400000);
  }
  return { date: iso(t.y, t.m, t.d), ...SCAN_SLOTS_ET[0] };
}

export function nextScanDate(now: Date = new Date()): string {
  return nextScanSlot(now).date;
}

export function minutesUntilNextScan(now: Date = new Date()): number {
  const slot = nextScanSlot(now);
  const t = etParts(now);
  const [y, m, d] = slot.date.split("-").map(Number);
  const dayDiff = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(t.y, t.m - 1, t.d)) / 86400000);
  return dayDiff * 1440 + (slot.hour * 60 + slot.minute) - (t.hh * 60 + t.mm);
}

export function formatScanDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

export function formatCountdown(mins: number): string {
  if (mins <= 0) return "running now";
  const days = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (days > 0) return `in ${days}d ${h}h`;
  if (h > 0) return `in ${h}h ${m}m`;
  return `in ${m}m`;
}
