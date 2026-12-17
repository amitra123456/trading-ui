import fs from "fs";
import path from "path";

export interface IraAllocationItem {
  ticker: string;
  name: string;
  role: string;
  color: string;
  weight_pct: number;
  price: number;
  er_pct: number;
}

export interface IraMetrics {
  end_value_usd: number;
  cagr_pct: number;
  ann_vol_pct: number;
  max_dd_pct: number;
  sharpe: number;
  beta: number;
  alpha_ann_pct: number;
  alpha_t: number;
  annual_turnover_pct: number;
  trades_per_year?: number;
}

export interface IraCurvePoint {
  date: string;
  strategy_mult: number;
  spy_mult: number;
  ms_mult: number;
  strategy_dd: number;
  spy_dd: number;
}

export interface IraYearlyPoint {
  year: string;
  strategy: number;
  spy: number;
  alpha: number;
}

export interface IraStrategy {
  id: string;
  name: string;
  full_name: string;
  badge: string;
  tagline: string;
  etf_count: number;
  assets: string[];
  red_rule: string;
  green_split: string;
  red_floor: string;
  defensive_bond: string;
  mc_2006: {
    p5_m: number;
    p50_m: number;
    p90_m: number;
    med_dd: number;
    beat_spy_pct: number;
  };
  live: {
    regime: "GREEN" | "YELLOW" | "RED";
    raw_regime: string;
    red_streak: number;
    copy: {
      label: string;
      headline: string;
      detail: string;
    };
    weighted_er_pct: number;
    ranked_factors: string[];
    defensive_passing: string[];
    allocations: IraAllocationItem[];
  };
  metrics_2000: IraMetrics;
  metrics_2006: IraMetrics;
  yearly_returns: IraYearlyPoint[];
  curve_2000: IraCurvePoint[];
  curve_2006: IraCurvePoint[];
}

export interface IraDashboardState {
  schema_version: string;
  generated_at_utc: string;
  as_of_date: string;
  market: {
    spy_price: number;
    spy_sma200: number;
    spy_vs_sma200_pct: number;
    spy_10m_ret_pct: number;
    spy_vol20_pct: number;
  };
  benchmarks: {
    spy_2000: IraMetrics;
    spy_2006: IraMetrics;
    ms_2000: IraMetrics;
    ms_2006: IraMetrics;
  };
  strategies: IraStrategy[];
}

const IRA_GITHUB_RAW_URL =
  process.env.IRA_DASHBOARD_JSON_URL ||
  "https://raw.githubusercontent.com/amitra123456/awm-9/main/data/dashboard_state.json";

export async function getIraDashboard(): Promise<IraDashboardState | null> {
  try {
    const headers: Record<string, string> = {};
    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }
    const res = await fetch(`${IRA_GITHUB_RAW_URL}?t=${Math.floor(Date.now() / 60000)}`, {
      headers,
      cache: "no-store",
    });
    if (res.ok) {
      return (await res.json()) as IraDashboardState;
    }
  } catch (e) {
    console.error("Failed to fetch IRA dashboard from GitHub raw:", e);
  }

  try {
    const localPath = path.resolve(process.cwd(), "../awm_9/data/dashboard_state.json");
    if (fs.existsSync(localPath)) {
      return JSON.parse(fs.readFileSync(localPath, "utf-8")) as IraDashboardState;
    }
  } catch {
    // ignore
  }
  return null;
}
