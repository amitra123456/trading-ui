import type { IraCurvePoint, IraYearlyPoint } from "@/lib/ira-data";

/** Pure helpers that turn the month-end curve and yearly returns into the plain-language proof figures on /ira. */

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

export interface RollingStat {
  windows: number;
  planWorst: number;
  spyWorst: number;
  planLosing: number;
  spyLosing: number;
  planBeats: number;
}

/** Worst annualized growth over every n-month stretch, for the plan and the S&P 500. */
export function rollingStat(curve: IraCurvePoint[], months: number): RollingStat | null {
  if (curve.length <= months) return null;
  const years = months / 12;
  let planWorst = Infinity;
  let spyWorst = Infinity;
  let planLosing = 0;
  let spyLosing = 0;
  let planBeats = 0;
  let windows = 0;
  for (let i = 0; i + months < curve.length; i++) {
    const a = curve[i + months].strategy_mult / curve[i].strategy_mult;
    const b = curve[i + months].spy_mult / curve[i].spy_mult;
    planWorst = Math.min(planWorst, a);
    spyWorst = Math.min(spyWorst, b);
    if (a < 1) planLosing++;
    if (b < 1) spyLosing++;
    if (a > b) planBeats++;
    windows++;
  }
  const ann = (x: number) => (Math.pow(x, 1 / years) - 1) * 100;
  return { windows, planWorst: ann(planWorst), spyWorst: ann(spyWorst), planLosing, spyLosing, planBeats };
}

export interface Underwater {
  months: number;
  from: string;
  to: string;
}

/** Longest stretch between a high and the month that high was reached again. */
export function longestUnderwater(curve: IraCurvePoint[], key: "strategy_mult" | "spy_mult"): Underwater {
  let best: Underwater = { months: 0, from: "", to: "" };
  let peak = -Infinity;
  let peakIdx = 0;
  let inside = false;
  curve.forEach((pt, i) => {
    const v = pt[key];
    if (v >= peak) {
      if (inside && i - peakIdx > best.months) {
        best = { months: i - peakIdx, from: curve[peakIdx].date, to: pt.date };
      }
      inside = false;
      peak = v;
      peakIdx = i;
    } else {
      inside = true;
    }
  });
  if (inside && curve.length - 1 - peakIdx > best.months) {
    best = { months: curve.length - 1 - peakIdx, from: curve[peakIdx].date, to: "" };
  }
  return best;
}

const YEAR_NOTES: Record<string, string> = {
  "2000": "dot-com crash",
  "2001": "dot-com crash",
  "2002": "dot-com crash",
  "2008": "financial crisis",
  "2018": "late-year sell-off",
  "2019": "fast rebound",
  "2021": "strong rally",
  "2022": "rate shock",
};

export interface YearRow {
  year: string;
  note: string;
  plan: number;
  spy: number;
  diff: number;
}

const cleanYear = (y: string) => y.replace("*", "");

/** The S&P 500's worst years plus the years the plan lagged most. */
export function notableYears(yearly: IraYearlyPoint[]): YearRow[] {
  const full = yearly.filter((y) => !y.year.includes("*"));
  const crashes = [...full].filter((y) => y.spy < 0).sort((a, b) => a.spy - b.spy).slice(0, 4);
  const crashSet = new Set(crashes.map((y) => y.year));
  const lags = [...full].filter((y) => !crashSet.has(y.year) && y.alpha < 0).sort((a, b) => a.alpha - b.alpha).slice(0, 2);
  const toRow = (y: IraYearlyPoint): YearRow => ({
    year: cleanYear(y.year),
    note: YEAR_NOTES[cleanYear(y.year)] || "",
    plan: y.strategy,
    spy: y.spy,
    diff: y.alpha,
  });
  const byYear = (a: IraYearlyPoint, b: IraYearlyPoint) => Number(cleanYear(a.year)) - Number(cleanYear(b.year));
  return [...crashes.sort(byYear).map(toRow), ...lags.sort(byYear).map(toRow)];
}

export interface UpDown {
  downYears: number;
  upYears: number;
  planDown: number;
  spyDown: number;
  planUp: number;
  spyUp: number;
  trailed: number;
  total: number;
  worstLag: YearRow | null;
}

export function upDownYears(yearly: IraYearlyPoint[]): UpDown {
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const down = yearly.filter((y) => y.spy < 0);
  const up = yearly.filter((y) => y.spy >= 0);
  const worst = [...yearly].sort((a, b) => a.alpha - b.alpha)[0];
  return {
    downYears: down.length,
    upYears: up.length,
    planDown: avg(down.map((y) => y.strategy)),
    spyDown: avg(down.map((y) => y.spy)),
    planUp: avg(up.map((y) => y.strategy)),
    spyUp: avg(up.map((y) => y.spy)),
    trailed: yearly.filter((y) => y.alpha <= 0).length,
    total: yearly.length,
    worstLag: worst
      ? { year: cleanYear(worst.year), note: "", plan: worst.strategy, spy: worst.spy, diff: worst.alpha }
      : null,
  };
}

export interface DcaPoint {
  date: string;
  invested: number;
  plan: number;
  spy: number;
}

export interface DcaResult {
  deposits: number;
  invested: number;
  planValue: number;
  spyValue: number;
  planReturn: number;
  spyReturn: number;
  planLow: number;
  planLowAt: string;
  spyLow: number;
  spyLowAt: string;
  series: DcaPoint[];
}

/** Money-weighted yearly return of equal deposits made at the given month indexes. */
function depositReturn(depositIdx: number[], lastIdx: number, finalPerDollar: number): number {
  let lo = -0.02;
  let hi = 0.05;
  for (let k = 0; k < 70; k++) {
    const mid = (lo + hi) / 2;
    let v = 0;
    for (const i of depositIdx) v += Math.pow(1 + mid, lastIdx - i);
    if (v < finalPerDollar) lo = mid;
    else hi = mid;
  }
  return (Math.pow(1 + lo, 12) - 1) * 100;
}

/** Same deposit every `everyMonths` months from the first month of the curve, bought at month-end values. */
export function dollarCostAverage(curve: IraCurvePoint[], amount: number, everyMonths: number): DcaResult | null {
  const last = curve.length - 1;
  if (last < 12 || amount <= 0) return null;
  const depositIdx: number[] = [];
  let planUnits = 0;
  let spyUnits = 0;
  let count = 0;
  let planLow = Infinity;
  let spyLow = Infinity;
  let planLowAt = "";
  let spyLowAt = "";
  const series: DcaPoint[] = [];
  curve.forEach((pt, i) => {
    if (i < last && i % everyMonths === 0) {
      planUnits += 1 / pt.strategy_mult;
      spyUnits += 1 / pt.spy_mult;
      count++;
      depositIdx.push(i);
    }
    const plan = planUnits * pt.strategy_mult;
    const spy = spyUnits * pt.spy_mult;
    if (i >= 12) {
      if (plan / count < planLow) {
        planLow = plan / count;
        planLowAt = pt.date;
      }
      if (spy / count < spyLow) {
        spyLow = spy / count;
        spyLowAt = pt.date;
      }
    }
    series.push({
      date: pt.date,
      invested: Math.round(count * amount),
      plan: Math.round(plan * amount),
      spy: Math.round(spy * amount),
    });
  });
  const planPer = planUnits * curve[last].strategy_mult;
  const spyPer = spyUnits * curve[last].spy_mult;
  return {
    deposits: count,
    invested: count * amount,
    planValue: planPer * amount,
    spyValue: spyPer * amount,
    planReturn: depositReturn(depositIdx, last, planPer),
    spyReturn: depositReturn(depositIdx, last, spyPer),
    planLow: (planLow - 1) * 100,
    planLowAt,
    spyLow: (spyLow - 1) * 100,
    spyLowAt,
    series,
  };
}

/** Last weekday of the month containing `now`, in Eastern time. Market holidays are not modelled. */
export function nextMonthEndCheck(now: Date): string {
  const et = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const lastWeekday = (year: number, month: number) => {
    const d = new Date(year, month + 1, 0);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1);
    return d;
  };
  let target = lastWeekday(et.getFullYear(), et.getMonth());
  const passed = et.getDate() > target.getDate() || (et.getDate() === target.getDate() && et.getHours() >= 20);
  if (passed) target = lastWeekday(et.getFullYear(), et.getMonth() + 1);
  return target.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
