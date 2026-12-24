import type { QqqAlphaCurvePoint, QqqAlphaYearlyPoint } from "@/lib/qqq-alpha-data";

/** Pure helpers turning the weekly Big-8 curve (2011-02 -> latest) into plain-English stats on /qqq-alpha. */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function monthLabel(date: string): string {
  const [y, m] = date.split("-");
  const idx = Number(m) - 1;
  return idx >= 0 && idx < 12 ? `${MONTHS[idx]} ${y}` : date;
}

export function fmtMoney(val: number): string {
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 10_000) return `$${Math.round(val / 1_000)}K`;
  return `$${Math.round(val).toLocaleString("en-US")}`;
}

export function fmtSigned(val: number, digits = 1, suffix = "%"): string {
  return `${val >= 0 ? "+" : "−"}${Math.abs(val).toFixed(digits)}${suffix}`;
}

export type ScheduleKey = "w1" | "w2" | "w3" | "w4" | "m1" | "m2" | "m3" | "m4" | "m6";

export interface DcaScheduleDef {
  key: ScheduleKey;
  label: string;
  unit: "days" | "months";
  step: number;
  perYear: number;
  phrase: string;
}

export const DCA_SCHEDULES: DcaScheduleDef[] = [
  { key: "w1", label: "1 week", unit: "days", step: 7, perYear: 52, phrase: "every week" },
  { key: "w2", label: "2 weeks", unit: "days", step: 14, perYear: 26, phrase: "every 2 weeks" },
  { key: "w3", label: "3 weeks", unit: "days", step: 21, perYear: 52 / 3, phrase: "every 3 weeks" },
  { key: "w4", label: "4 weeks", unit: "days", step: 28, perYear: 13, phrase: "every 4 weeks" },
  { key: "m1", label: "1 month", unit: "months", step: 1, perYear: 12, phrase: "every month" },
  { key: "m2", label: "2 months", unit: "months", step: 2, perYear: 6, phrase: "every 2 months" },
  { key: "m3", label: "3 months", unit: "months", step: 3, perYear: 4, phrase: "every 3 months" },
  { key: "m4", label: "4 months", unit: "months", step: 4, perYear: 3, phrase: "every 4 months" },
  { key: "m6", label: "6 months", unit: "months", step: 6, perYear: 2, phrase: "every 6 months" },
];

export type CurveKey = "big8_5050" | "big8_weather";

function parseUtcDays(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function addMonthsUtc(isoDate: string, months: number): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  dt.setUTCDate(Math.min(d, lastDay));
  return Math.floor(dt.getTime() / 86_400_000);
}

export interface RollingStat {
  windows: number;
  planWorst: number;
  qqqWorst: number;
  planLosing: number;
  qqqLosing: number;
  planBeats: number;
}

/** Worst annualized growth over every N-year stretch on the weekly curve (~52 weeks/yr). */
export function rollingStatWeekly(
  curve: QqqAlphaCurvePoint[],
  key: CurveKey,
  years: number,
): RollingStat | null {
  const step = Math.round(years * 52);
  if (curve.length <= step) return null;
  let planWorst = Infinity;
  let qqqWorst = Infinity;
  let planLosing = 0;
  let qqqLosing = 0;
  let planBeats = 0;
  let windows = 0;
  for (let i = 0; i + step < curve.length; i++) {
    const a = curve[i + step][key] / curve[i][key];
    const b = curve[i + step].qqq / curve[i].qqq;
    planWorst = Math.min(planWorst, a);
    qqqWorst = Math.min(qqqWorst, b);
    if (a < 1) planLosing++;
    if (b < 1) qqqLosing++;
    if (a > b) planBeats++;
    windows++;
  }
  const ann = (x: number) => (Math.pow(x, 1 / years) - 1) * 100;
  return { windows, planWorst: ann(planWorst), qqqWorst: ann(qqqWorst), planLosing, qqqLosing, planBeats };
}

export interface Underwater {
  months: number;
  from: string;
  to: string;
}

/** Longest stretch between a high and the week that high was reclaimed, reported in months. */
export function longestUnderwaterWeekly(
  curve: QqqAlphaCurvePoint[],
  key: CurveKey | "qqq",
): Underwater {
  let bestDays = 0;
  let from = "";
  let to = "";
  let peak = -Infinity;
  let peakDate = "";
  let peakDay = 0;
  let inside = false;
  for (let i = 0; i < curve.length; i++) {
    const pt = curve[i];
    const v = pt[key];
    const day = parseUtcDays(pt.date);
    if (v >= peak) {
      if (inside && day - peakDay > bestDays) {
        bestDays = day - peakDay;
        from = peakDate;
        to = pt.date;
      }
      inside = false;
      peak = v;
      peakDate = pt.date;
      peakDay = day;
    } else {
      inside = true;
    }
  }
  if (inside && curve.length > 0) {
    const lastDay = parseUtcDays(curve[curve.length - 1].date);
    if (lastDay - peakDay > bestDays) {
      bestDays = lastDay - peakDay;
      from = peakDate;
      to = "";
    }
  }
  return { months: Math.max(0, Math.round(bestDays / 30.4375)), from, to };
}

const YEAR_NOTES: Record<string, string> = {
  "2011": "euro debt scare",
  "2013": "broad rally lag",
  "2018": "Q4 sell-off",
  "2019": "trend lag on rebound",
  "2020": "Covid shock & rally",
  "2022": "inflation rate shock",
  "2023": "early AI rebound lag",
  "2026": "YTD partial year",
};

export interface YearRow {
  year: string;
  note: string;
  plan: number;
  qqq: number;
  diff: number;
}

/** QQQ's worst years plus the years the plan lagged most. */
export function notableYearsQqq(yearly: QqqAlphaYearlyPoint[]): YearRow[] {
  const full = yearly.filter((y) => y.year < 2026);
  const crashes = [...full].filter((y) => y.qqq < 0).sort((a, b) => a.qqq - b.qqq).slice(0, 4);
  const crashSet = new Set(crashes.map((y) => y.year));
  const lags = [...full]
    .filter((y) => !crashSet.has(y.year) && y.diff_vs_qqq < 0)
    .sort((a, b) => a.diff_vs_qqq - b.diff_vs_qqq)
    .slice(0, 3);
  const toRow = (y: QqqAlphaYearlyPoint): YearRow => ({
    year: String(y.year),
    note: YEAR_NOTES[String(y.year)] || "",
    plan: y.strategy,
    qqq: y.qqq,
    diff: y.diff_vs_qqq,
  });
  return [...crashes.sort((a, b) => Number(a.year) - Number(b.year)).map(toRow), ...lags.sort((a, b) => Number(a.year) - Number(b.year)).map(toRow)];
}

export interface UpDown {
  downYears: number;
  upYears: number;
  planDown: number;
  qqqDown: number;
  planUp: number;
  qqqUp: number;
  trailed: number;
  total: number;
  worstLag: YearRow | null;
}

export function upDownYearsQqq(yearly: QqqAlphaYearlyPoint[]): UpDown {
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const down = yearly.filter((y) => y.qqq < 0);
  const up = yearly.filter((y) => y.qqq >= 0);
  const worst = [...yearly].sort((a, b) => a.diff_vs_qqq - b.diff_vs_qqq)[0];
  return {
    downYears: down.length,
    upYears: up.length,
    planDown: avg(down.map((y) => y.strategy)),
    qqqDown: avg(down.map((y) => y.qqq)),
    planUp: avg(up.map((y) => y.strategy)),
    qqqUp: avg(up.map((y) => y.qqq)),
    trailed: yearly.filter((y) => y.diff_vs_qqq <= 0).length,
    total: yearly.length,
    worstLag: worst
      ? { year: String(worst.year), note: "", plan: worst.strategy, qqq: worst.qqq, diff: worst.diff_vs_qqq }
      : null,
  };
}

export interface SimPoint {
  date: string;
  invested: number;
  plan: number;
  qqq: number;
}

export interface SimSide {
  end: number;
  returnPct: number;
  dropPct: number;
  lowPct: number | null;
  lowAt: string;
}

export interface SimResult {
  deposits: number;
  invested: number;
  plan: SimSide;
  qqq: SimSide;
  series: SimPoint[];
}

function solveXirr(yrs: number[], cfs: number[]): number {
  let hasNeg = false;
  let hasPos = false;
  for (const c of cfs) {
    if (c < 0) hasNeg = true;
    if (c > 0) hasPos = true;
  }
  if (!hasNeg || !hasPos) return 0;
  const npv = (r: number) => {
    let s = 0;
    for (let i = 0; i < cfs.length; i++) s += cfs[i] / Math.pow(1 + r, yrs[i]);
    return s;
  };
  let lo = -0.9;
  let hi = 0.6;
  let fLo = npv(lo);
  let fHi = npv(hi);
  for (let k = 0; k < 20 && fLo * fHi > 0; k++) {
    hi = hi * 2 + 0.5;
    fHi = npv(hi);
  }
  if (fLo * fHi > 0) return 0;
  for (let k = 0; k < 80; k++) {
    const mid = 0.5 * (lo + hi);
    const fMid = npv(mid);
    if (Math.abs(fMid) < 1e-4 || hi - lo < 1e-8) return mid * 100;
    if (fLo * fMid <= 0) {
      hi = mid;
      fHi = fMid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return 0.5 * (lo + hi) * 100;
}

/**
 * Simulates one-time initial investment plus optional fixed yearly amount split across
 * one of 9 cadences (1w, 2w, 3w, 4w, 1m, 2m, 3m, 4m, 6m) on the weekly curve.
 */
export function investSimWeekly(
  curve: QqqAlphaCurvePoint[],
  key: CurveKey,
  initial: number,
  perDeposit: number,
  schedule: DcaScheduleDef,
): SimResult | null {
  const n = curve.length;
  if (n < 2) return null;
  const days = curve.map((p) => parseUtcDays(p.date));
  const d0 = days[0];
  const dEnd = days[n - 1];

  // Build exact calendar deposit bar indices (first weekly bar on or after each scheduled date)
  const depositBars = new Map<number, number>();
  let totalDeposits = 0;
  if (perDeposit > 0) {
    let k = 1;
    let ptr = 1;
    while (true) {
      const targetDay =
        schedule.unit === "days" ? d0 + schedule.step * k : addMonthsUtc(curve[0].date, schedule.step * k);
      if (targetDay > dEnd) break;
      while (ptr < n && days[ptr] < targetDay) ptr++;
      if (ptr >= n) break;
      depositBars.set(ptr, (depositBars.get(ptr) || 0) + 1);
      totalDeposits++;
      k++;
    }
  }

  const runSide = (col: CurveKey | "qqq") => {
    let units = initial / curve[0][col];
    let invested = initial;
    let peak = -Infinity;
    let drop = 0;
    let low = Infinity;
    let lowAt = "";
    const vals: number[] = [];
    const puts: number[] = [];
    const cfYrs: number[] = initial > 0 ? [0] : [];
    const cfAmts: number[] = initial > 0 ? [-initial] : [];

    for (let i = 0; i < n; i++) {
      const cnt = depositBars.get(i) || 0;
      if (cnt > 0) {
        const amt = cnt * perDeposit;
        units += amt / curve[i][col];
        invested += amt;
        cfYrs.push((days[i] - d0) / 365.25);
        cfAmts.push(-amt);
      }
      const v = units * curve[i][col];
      vals.push(v);
      puts.push(invested);
      if (days[i] - d0 >= 365 && invested > 0 && v / invested - 1 < low) {
        low = v / invested - 1;
        lowAt = curve[i].date;
      }
      if (curve[i][col] > peak) peak = curve[i][col];
      const dd = curve[i][col] / peak - 1;
      if (dd < drop) drop = dd;
    }

    const end = vals[n - 1];
    cfYrs.push((dEnd - d0) / 365.25);
    cfAmts.push(end);
    return {
      vals,
      puts,
      invested,
      end,
      returnPct: solveXirr(cfYrs, cfAmts),
      dropPct: drop * 100,
      lowPct: low === Infinity ? null : low * 100,
      lowAt,
    };
  };

  const a = runSide(key);
  const b = runSide("qqq");

  return {
    deposits: totalDeposits,
    invested: a.invested,
    plan: { end: a.end, returnPct: a.returnPct, dropPct: a.dropPct, lowPct: a.lowPct, lowAt: a.lowAt },
    qqq: { end: b.end, returnPct: b.returnPct, dropPct: b.dropPct, lowPct: b.lowPct, lowAt: b.lowAt },
    series: curve.map((pt, i) => ({
      date: pt.date,
      invested: Math.round(a.puts[i]),
      plan: Math.round(a.vals[i]),
      qqq: Math.round(b.vals[i]),
    })),
  };
}

/** Next weekday check label (after 4:05 PM ET close). */
export function nextTradingCloseCheck(now: Date): string {
  const et = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const d = new Date(et);
  const pastClose = d.getHours() > 16 || (d.getHours() === 16 && d.getMinutes() >= 5);
  if (pastClose || d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
