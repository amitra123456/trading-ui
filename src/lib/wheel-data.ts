import fs from "fs";
import path from "path";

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

export interface WheelLiveOption {
  strike: number;
  expiry: string;
  dte: number;
  bid: number;
  ask: number;
  mid: number;
  delta: number;
  iv_pct: number;
  ann_yield_pct: number;
  source: string;
}

export interface WheelDirective {
  action: string;
  headline: string;
  detail: string;
  target_delta_label?: string;
  option: WheelLiveOption | null;
}

export interface WheelHistoricalTrade {
  entry_date: string;
  exit_date?: string;
  expiry: string;
  type: "CALL" | "PUT" | "BUY_SHARES";
  occ: string;
  regime: number;
  delta_target: number;
  entry_spot: number;
  exit_spot?: number;
  strike: number;
  contracts: number;
  entry_px: number;
  bs_px: number;
  assigned?: boolean;
  outcome?: string;
  prem_usd?: number;
  cash_flow_usd?: number;
  net_pnl_usd?: number;
  equity_after_usd?: number;
  source: string;
}

export interface WheelPositions {
  state: string;
  cash_usd: number;
  stock: {
    shares: number;
    avg_cost: number;
    spot: number;
    market_value: number;
    pnl_usd: number;
    pnl_pct: number;
    bh_shares?: number;
    bh_market_value?: number;
  };
  option: {
    type: "CALL" | "PUT" | "BUY_SHARES";
    occ: string;
    strike: number;
    expiry: string;
    contracts: number;
    entry_date: string;
    entry_px: number;
    mark_px: number;
    pnl_usd: number;
    pnl_pct: number;
    source: string;
  } | null;
  total_equity: number;
  total_pnl_usd: number;
  total_pnl_pct: number;
  total_premium_collected: number;
  alpaca_matched: number;
  total_closed_trades: number;
}

export interface WheelRulesSummary {
  thesis: string;
  regime_table: {
    regime: string;
    condition: string;
    call_delta: string;
    cash_action: string;
  }[];
  blackout: string;
  execution: string;
}

export interface WheelTickerState {
  symbol: string;
  name?: string;
  sector: string;
  spot: number;
  day_chg_pct: number;
  hv20_pct: number;
  ma_engine: string;
  ma_levels: Record<string, number>;
  regime: number;
  regime_label: string;
  regime_reason?: string;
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
  directives?: {
    if_in_cash: WheelDirective;
    if_in_shares: WheelDirective;
  };
  positions?: WheelPositions;
  recent_transactions?: WheelHistoricalTrade[];
  historical_trades?: WheelHistoricalTrade[];
  equity_metrics?: WheelEquityMetrics;
  equity_curve?: WheelEquityPoint[];
  forecast_summary?: {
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
  rules?: WheelRulesSummary;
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

  try {
    const localPath = path.resolve(process.cwd(), "../wheel_strategy/data/dashboard_state.json");
    if (fs.existsSync(localPath)) {
      return JSON.parse(fs.readFileSync(localPath, "utf-8")) as WheelDashboardState;
    }
  } catch {
    // ignore
  }
  return null;
}
