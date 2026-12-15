import fs from "fs";
import path from "path";

export interface WheelForecastPoint {
  day: string;
  date: string;
  hybrid_exp: number;
  hybrid_ret_pct: number;
  q10: number;
  q25: number;
  q75: number;
  q90: number;
  prob_up: number;
}

export interface WheelEquityPoint {
  date: string;
  wheel: number;
  bh: number;
}

export interface WheelEquityMetrics {
  window: string;
  init_cash: number;
  wheel_final: number;
  bh_final: number;
  wheel_cagr_pct: number;
  bh_cagr_pct: number;
  wheel_dd_pct: number;
  bh_dd_pct: number;
  wheel_sharpe: number;
  share_mult: number;
}

export interface WheelTickerState {
  symbol: string;
  sector: string;
  spot: number;
  day_chg_pct: number;
  hv20_pct: number;
  ma_engine: string;
  ma_levels: Record<string, number>;
  regime: number;
  regime_label: string;
  active_call_delta: number;
  active_call_label: string;
  cash_reentry_rule: string;
  cadence: string;
  active_tranche: string;
  earnings: {
    next_date: string;
    days_to_earnings: number;
    in_blackout: boolean;
    rule: string;
  };
  equity_metrics?: WheelEquityMetrics;
  equity_curve?: WheelEquityPoint[];
  forecast_summary: {
    as_of_date: string;
    live_iv_pct: number | null;
    day10_date: string;
    day10_hybrid: number;
    day10_ret_pct: number;
    cone_50_low: number;
    cone_50_high: number;
    cone_80_low: number;
    cone_80_high: number;
    prob_up_pct: number;
  } | null;
  forecast_10d: WheelForecastPoint[];
  portfolio: {
    state: string;
    shares: number;
    cash: number;
    wheel_value: number;
    bh_value: number;
    premium_collected: number;
  } | null;
  manual_path: string;
}

export interface WheelDashboardState {
  schema_version: string;
  strategy_id: string;
  repo: string;
  generated_at_utc: string;
  ticker_count: number;
  tickers: WheelTickerState[];
}

const WHEEL_GITHUB_RAW_URL =
  process.env.WHEEL_DASHBOARD_JSON_URL ||
  "https://raw.githubusercontent.com/amitra123456/wheel-strategy/main/data/dashboard_state.json";

export async function getWheelDashboard(): Promise<WheelDashboardState | null> {
  // 1. Primary: Live GitHub raw feed from wheel-strategy repo
  try {
    const headers: Record<string, string> = {};
    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }
    const res = await fetch(`${WHEEL_GITHUB_RAW_URL}?t=${Math.floor(Date.now() / 60000)}`, {
      headers,
      cache: "no-store",
    });
    if (res.ok) {
      return (await res.json()) as WheelDashboardState;
    }
  } catch (e) {
    console.error("Failed to fetch wheel dashboard from GitHub raw:", e);
  }

  // 2. Fallback: sibling local wheel_strategy repo during local dev
  try {
    const localPath = path.resolve(process.cwd(), "../wheel_strategy/data/dashboard_state.json");
    if (fs.existsSync(localPath)) {
      return JSON.parse(fs.readFileSync(localPath, "utf-8")) as WheelDashboardState;
    }
  } catch (e) {
    // ignore fallback error
  }

  return null;
}
