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

export interface SimPoint {
  date: string;
  invested: number;
  plan: number;
  spy: number;
}

export interface SimSide {
  end: number;
  /** Yearly return on the money: plain compound growth with no deposits, money-weighted with them. */
  returnPct: number;
  /** Deepest month-end drop of the underlying series in the window (negative). */
  dropPct: number;
  /** Lowest account value against money put in, after the first year (null on shorter windows). */
  lowPct: number | null;
  lowAt: string;
}

export interface SimResult {
  deposits: number;
  invested: number;
  plan: SimSide;
  spy: SimSide;
  series: SimPoint[];
}

/**
 * One-time investment at the first month of the curve plus an optional fixed deposit every
 * `stepMonths` months after it (12/52 for weekly, 24/52 for every two weeks). The S&P 500 gets the
 * same cash flows. The curve is month-end only, so a deposit that falls between two month-ends is
 * priced on a smooth (geometric) path between them; whole-month schedules buy at month-end values.
 */
export function investSim(curve: IraCurvePoint[], initial: number, amount: number, stepMonths: number): SimResult | null {
  const last = curve.length - 1;
  if (last < 1) return null;
  const times: number[] = [];
  if (amount > 0 && stepMonths > 0) {
    for (let j = 1; j * stepMonths < last - 1e-9; j++) times.push(j * stepMonths);
  }
  const side = (key: "strategy_mult" | "spy_mult") => {
    const priceAt = (time: number) => {
      const i = Math.min(Math.floor(time + 1e-9), last - 1);
      const f = Math.min(1, Math.max(0, time - i));
      return curve[i][key] * Math.pow(curve[i + 1][key] / curve[i][key], f);
    };
    let units = initial / curve[0][key];
    let invested = initial;
    let next = 0;
    let low = Infinity;
    let lowAt = "";
    let peak = -Infinity;
    let drop = 0;
    const values: number[] = [];
    const puts: number[] = [];
    curve.forEach((pt, i) => {
      while (next < times.length && times[next] <= i + 1e-9) {
        units += amount / priceAt(times[next]);
        invested += amount;
        next++;
      }
      const v = units * pt[key];
      values.push(v);
      puts.push(invested);
      if (i >= 12 && invested > 0 && v / invested - 1 < low) {
        low = v / invested - 1;
        lowAt = pt.date;
      }
      peak = Math.max(peak, pt[key]);
      drop = Math.min(drop, pt[key] / peak - 1);
    });
    return { values, puts, invested, low: low === Infinity ? null : low * 100, lowAt, drop: drop * 100 };
  };
  const a = side("strategy_mult");
  const b = side("spy_mult");
  const yearlyReturn = (final: number) => {
    if (a.invested <= 0 || final <= 0) return 0;
    let lo = -0.05;
    let hi = 0.08;
    for (let k = 0; k < 70; k++) {
      const mid = (lo + hi) / 2;
      let v = initial * Math.pow(1 + mid, last);
      for (const time of times) v += amount * Math.pow(1 + mid, last - time);
      if (v < final) lo = mid;
      else hi = mid;
    }
    return (Math.pow(1 + lo, 12) - 1) * 100;
  };
  const planEnd = a.values[last];
  const spyEnd = b.values[last];
  return {
    deposits: times.length,
    invested: a.invested,
    plan: { end: planEnd, returnPct: yearlyReturn(planEnd), dropPct: a.drop, lowPct: a.low, lowAt: a.lowAt },
    spy: { end: spyEnd, returnPct: yearlyReturn(spyEnd), dropPct: b.drop, lowPct: b.low, lowAt: b.lowAt },
    series: curve.map((pt, i) => ({
      date: pt.date,
      invested: Math.round(a.puts[i]),
      plan: Math.round(a.values[i]),
      spy: Math.round(b.values[i]),
    })),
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
