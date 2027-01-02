import fs from "fs";
import path from "path";

export interface UmblMacroPillar {
  code: string;
  label: string;
  z: number;
  stressed: boolean;
}

export interface UmblMacroLItem {
  code: string;
  label: string;
  active: boolean;
}

export interface UmblGlobalEtfItem {
  ticker: string;
  region: string;
  above_sma50: boolean;
}

export interface UmblMacroState {
  vix: number;
  vix3m: number;
  vix_ratio: number;
  hyg_lqd_3d_pct: number;
  rs_ema5: number;
  rs_ema10: number;
  rs_pillars: number;
  rs_pillar_details: UmblMacroPillar[];
  macro_l_pillars: number;
  macro_l_details: UmblMacroLItem[];
  // Universal 1+2+4 (SPY Secular Layer) + Display-Only Context (optional for back-compat)
  secular_score_pct?: number;
  secular_bull?: boolean;
  mitigation_mode?: "MITIGATION_1" | "MITIGATION_2" | string;
  spy_ma50m?: number;
  spy_ma200w?: number;
  spy_ma200w_rising?: boolean;
  global_breadth_pct?: number;
  global_breadth_count?: number;
  global_breadth_3d_ago_count?: number;
  global_breadth_etfs?: UmblGlobalEtfItem[];
  xlk_rsp_ratio?: number;
  xlk_rsp_sma50?: number;
  xlk_rsp_above_sma50?: boolean;
  // Nasdaq-100 52-week High/Low breadth (LOWQ/HIGQ proxy)
  lowq_pct?: number;
  lowq_ema5?: number;
  higq_pct?: number;
  lowq_universe_n?: number;
  lowq_zone?: "CALM" | "ELEVATED" | "DANGER" | "CAPITULATION" | string;
  lowq_danger_trim_active?: boolean;
  lowq_washout_macro?: boolean;
}

export interface UmblSymbolState {
  close: number;
  ret1d_pct?: number;
  ema10: number;
  ema20: number;
  sma50?: number;
  u_zeroma_v2_ema3: number;
  m_ema5: number;
  m_raw: number;
  dm_ema5: number;
  model_b: number;
  model_b_raw: number;
  b_gate_open: boolean;
  dd63_pct: number;
  dd63_sigma: number;
  idio21_pct: number;
  driver_badge: string;
  low_held_2d: boolean;
  rs_turn_3d: boolean;
  confirmed_base: boolean;
  structure_badge: string;
  model_l: number;
  frag_ema5: number;
  frag_ema10: number;
  frag_pillars: number;
  red_swan_4of5_day0: boolean;
  red_swan_invalidated: boolean;
  red_warn_armed: boolean;
  dc_cleared: boolean;
  green_macro_guard: boolean;
  green_arrow_tier: number;
  green_active: boolean;
  green_invalidated: boolean;
  // Universal 1+2+4 fields (optional for back-compat)
  secular_bull?: boolean;
  hurdle_wk_ma_ok?: boolean;
  hurdle_fib618_ok?: boolean;
  hurdle_fib_retrace_pct?: number;
  hurdle_cleared?: boolean;
  hurdle_capped?: boolean;
  lowq_danger_trimmed?: boolean;
  lowq_washout_alert?: boolean;
  prob_dd5_63d_pct?: number;
  prob_dd10_63d_pct?: number;
  prob_dd20_63d_pct?: number;
  hist_avg_ret63d_pct?: number;
  hist_state_n?: number;
  target_alloc_pct?: number;
  allocation_label?: string;
  regime: string;
  posture: string;
}

export interface UmblDashboardState {
  version: string;
  generated_at_utc?: string;
  as_of_date: string;
  macro?: UmblMacroState;
  symbols: Record<string, UmblSymbolState>;
}

export interface WheelCrossCheck {
  regime: number;
  regimeLabel: string;
  state: string;
  directiveHeadline: string;
  daysToEarnings: number;
  inBlackout: boolean;
}

export interface CspCrossCheck {
  strike: number;
  expiry: string;
  dte: number;
  rocAnnualPct: number;
  score: number;
}

export interface IraCrossCheck {
  id: string;
  name: string;
  regime: "GREEN" | "YELLOW" | "RED";
  label: string;
  headline: string;
}

export interface CrossModelSummary {
  wheelByTicker: Record<string, WheelCrossCheck>;
  cspByTicker: Record<string, CspCrossCheck>;
  cspHeldBackByTicker: Record<string, string>;
  cspAsOfEt: string;
  cspSetupCount: number;
  iraAsOfDate: string;
  iraStrategies: IraCrossCheck[];
}

const UMBL_GITHUB_RAW_URL =
  process.env.UMBL_DASHBOARD_JSON_URL ||
  "https://raw.githubusercontent.com/amitra123456/trading-ui/main/public/data/umb_l_dc_live.json";

function readLocalUmbl(): UmblDashboardState | null {
  const candidates = [
    path.resolve(process.cwd(), "public/data/umb_l_dc_live.json"),
    path.resolve(process.cwd(), "../data/umb_l_dc_live.json"),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        return JSON.parse(fs.readFileSync(p, "utf-8")) as UmblDashboardState;
      }
    } catch {
      // try next path
    }
  }
  return null;
}

export async function getUmblDashboard(): Promise<UmblDashboardState | null> {
  const local = readLocalUmbl();

  try {
    const headers: Record<string, string> = {};
    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }
    const res = await fetch(`${UMBL_GITHUB_RAW_URL}?t=${Math.floor(Date.now() / 60000)}`, {
      headers,
      cache: "no-store",
    });
    if (res.ok) {
      const remote = (await res.json()) as UmblDashboardState;
      // Prefer local if remote lacks the enriched macro/secular block during dev/pre-push builds
      if (
        (typeof remote.macro?.secular_score_pct !== "number" &&
          typeof local?.macro?.secular_score_pct === "number") ||
        (!remote.macro && local?.macro)
      ) {
        return local;
      }
      return remote;
    }
  } catch (e) {
    console.error("Failed to fetch UMBL-RS dashboard from GitHub raw:", e);
  }

  return local;
}
