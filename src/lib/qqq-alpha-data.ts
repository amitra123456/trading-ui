import fs from "fs";
import path from "path";

export interface QqqAlphaHolding {
  symbol: string;
  role: "STOCK" | "TBILL" | string;
  basket_weight_pct: number | null;
  target_weight_pct: number;
  target_dollars: number;
  target_shares: number | null;
  spot_price: number | null;
}

export interface QqqAlphaLive {
  timestamp?: string;
  strategy?: string;
  data_source_mode?: string;
  bar_as_of_date: string;
  stock_prices_as_of?: string;
  lineup_quarter?: string;
  qqq_close?: number;
  qqq_realised_vol_pct: number;
  ema_rec_fast?: number;
  ema_fast?: number;
  ema_slow?: number;
  flip_to_bull_ema_fast?: number;
  flip_to_bear_ema_fast?: number;
  flip_to_bear_ema50?: number;
  rec_enter_ema20?: number;
  rec_fail_ema20?: number;
  graduate_ema50?: number;
  state_code?: number;
  state_label?: string;
  primary_state?: number;
  secondary_state?: number;
  regime_4bucket?: string;
  weather_target?: number;
  trend_target?: number;
  target_invested: number;
  current_invested?: number | null;
  action: string;
  action_reason?: string;
  invested_after_orders: number;
  portfolio_equity?: number;
  holdings: QqqAlphaHolding[];
  warnings?: string[];
}

export interface QqqAlphaMetrics {
  end_100k: number;
  cagr_pct: number;
  vol_pct: number;
  sharpe: number;
  sortino: number;
  max_dd_pct: number;
  calmar: number;
  ulcer_idx?: number;
  max_uw_days?: number;
  avg_exposure?: number;
  n_trades?: number;
  trades_per_yr?: number;
  turnover_x_per_yr?: number;
}

export interface QqqAlphaPeriodRow {
  period: string;
  cagr_pct: number;
  max_dd_pct: number;
}

export interface QqqAlphaYearlyPoint {
  year: number;
  strategy: number;
  weather?: number;
  qqq: number;
  diff_vs_qqq: number;
}

export interface QqqAlphaCurvePoint {
  date: string;
  big8_5050: number;
  big8_l1: number;
  big8_weather: number;
  voltarget_qqq: number;
  qqq: number;
  big8_5050_dd: number;
  big8_l1_dd: number;
  big8_weather_dd: number;
  qqq_dd: number;
  exposure_5050: number;
  exposure_l1: number;
  regime_5050: string;
  state_l1: string;
  qqq_vol_pct: number;
}

export interface QqqAlphaBootstrapPct {
  mean: number;
  p1: number;
  p5: number;
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  p95: number;
}

export interface QqqAlphaBootstrapStats {
  end_100k: QqqAlphaBootstrapPct;
  cagr: QqqAlphaBootstrapPct;
  mdd: QqqAlphaBootstrapPct;
  sharpe: QqqAlphaBootstrapPct;
  calmar: QqqAlphaBootstrapPct;
}

export interface QqqAlphaRollingRow {
  med_cagr: number;
  worst_cagr: number;
  pct_gt_qqq: number;
  pct_gt_weather: number;
}

export interface QqqAlphaCrashRow {
  med_cagr: number;
  med_mdd: number;
  med_sh: number;
  med_cal: number;
  p_gt_weather_cal: number;
  p_gt_qqq_cal: number;
  p_gt_passive_cal: number;
}

export interface QqqAlphaMonteCarlo {
  rolling_windows: Record<"3Y" | "5Y" | "10Y", Record<string, QqqAlphaRollingRow>>;
  bootstrap_5y_10k: Record<string, QqqAlphaBootstrapStats>;
  nightmare_dotcom_gfc: Record<string, QqqAlphaCrashRow>;
  friction_ladder?: Record<string, Record<string, number>>;
  delay_ladder?: Record<string, Record<string, number>>;
  alpha_hac_5050?: {
    alpha_pct: number;
    beta: number;
    alpha_t: number;
    alpha_p: number;
    up_capture_pct: number;
    dn_capture_pct: number;
  };
}

export interface QqqAlphaL1Mc {
  end_p5: number;
  end_p50: number;
  end_p90: number;
  med_cagr: number;
  med_mdd: number;
  med_cal: number;
  p_gt_5050_cagr: number;
  p_gt_5050_cal: number;
  p_gt_qqq_cal: number;
  crash_med_mdd: number;
  qqq_crash_med_mdd: number;
  crash_beat_5050_pct: number;
  rolling_10y_beat_qqq_pct: number;
  q27y?: { cagr: number; mdd: number; sh: number; cal: number; uw_mo: number };
  grid_beat_5050?: number;
  grid_total?: number;
}

export interface QqqAlphaStrategy {
  id: string;
  folder: string;
  manual_path: string;
  name: string;
  short_name: string;
  badge: string;
  tagline: string;
  max_exposure: number;
  window: string;
  metrics: QqqAlphaMetrics;
  calendar_years_beating_qqq?: number;
  calendar_years_beating_weather?: number;
  calendar_years_beating_5050?: number;
  n_calendar_years?: number;
  periods: QqqAlphaPeriodRow[];
  calendar_years: QqqAlphaYearlyPoint[];
  live: QqqAlphaLive;
  monte_carlo?: QqqAlphaMonteCarlo;
  l1_mc?: QqqAlphaL1Mc;
}

export interface QqqAlphaDashboardState {
  schema_version: string;
  repo: string;
  raw_url: string;
  generated_at_utc: string;
  as_of_date: string;
  market: {
    qqq_close: number;
    qqq_vol21_pct: number;
    ema50: number;
    ema200: number;
    flip_to_bear_ema50?: number;
    flip_to_bull_ema50?: number;
    primary_state: number;
    secondary_state: number;
    regime_4bucket: string;
    sgov_price: number | null;
    latest_lineup_quarter?: string;
    current_big8_basket: {
      symbol: string;
      basket_weight_pct: number | null;
      spot_price: number | null;
    }[];
  };
  benchmarks: {
    qqq_2011: QqqAlphaMetrics;
  };
  strategies: QqqAlphaStrategy[];
  curves: {
    common_2011_weekly: QqqAlphaCurvePoint[];
  };
  lineups_history?: {
    quarter_date: string;
    stocks: { symbol: string; weight_pct: number; market_cap_bn: number }[];
  }[];
}

const QQQ_ALPHA_GITHUB_RAW_URL =
  process.env.QQQ_ALPHA_DASHBOARD_JSON_URL ||
  "https://raw.githubusercontent.com/amitra123456/qqq_alpha_engine/main/data/dashboard_state.json";

export async function getQqqAlphaDashboard(): Promise<QqqAlphaDashboardState | null> {
  try {
    const headers: Record<string, string> = {};
    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }
    const res = await fetch(`${QQQ_ALPHA_GITHUB_RAW_URL}?t=${Math.floor(Date.now() / 60000)}`, {
      headers,
      cache: "no-store",
    });
    if (res.ok) {
      return (await res.json()) as QqqAlphaDashboardState;
    }
  } catch (e) {
    console.error("Failed to fetch QQQ Alpha dashboard from GitHub raw:", e);
  }

  try {
    const localPath = path.resolve(process.cwd(), "../qqq_alpha_engine/data/dashboard_state.json");
    if (fs.existsSync(localPath)) {
      return JSON.parse(fs.readFileSync(localPath, "utf-8")) as QqqAlphaDashboardState;
    }
  } catch {
    // ignore
  }
  return null;
}
