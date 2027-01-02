"""
Live UMB-L-DC v2.0 Engine (EMA-Smoothed Model U_ZeroMA_v2 + Model M_EMA5 + Leading Fragility RED WARN)
======================================================================================================
Upgrades over v1:
  1. Zero Hardcoded Bars: Fetches live daily OHLCV & macro series directly via yfinance.
  2. Model U (U_ZeroMA_v2, EMA-3 Smoothed): Zero 200D/50D moving averages.
       - 35% Vol-Scaled TSMOM (63D & 126D)
       - 25% 126D Donchian Channel Position
       - 20% VIX / VIX3M Term Structure & VIX Level
       - 20% Duration-Matched Credit (HYG / LQD)
     Thresholds: Exit < 42% | Re-Entry >= 52% (hysteresis band).
  3. Model M (M_EMA5, Causal EMA-5 Smoothed):
       - 7-factor cascade hazard sigmoid smoothed with causal EMA-5 (cuts turnover in half,
         eliminates 1-day VIX jitter). Thresholds: Warn >= 70% | Emergency >= 85%.
  4. Model B (Bottom Capitulation Reversal, >= 40% fires GREEN REVERSAL):
       - Hard Drawdown Gate: DD63_min5 <= -10% OR DD63_sigma_min5 <= -1.25 (else B = 0.0).
  5. Model L (5-Pillar Institutional Liquidation Tally, equal-weight 20/20/20/20/20 using HYG/LQD).
  6. Leading Fragility RED WARN (5-pillar EMA-5 & EMA-10 smoothed + Close < EMA-20 confirmation).
  7. Model DC (Dead-Cat Bounce Gate: dM_EMA5/dt <= 0, L < 60, HYG/LQD 3D >= -0.2%, Upper Wick <= 0.35).
  8. Non-Scored Stock Context Badges:
       - Driver: MACRO/IDIO (beta-adjusted 21D residual vs SPY + SPY DD63_min5 <= -7%).
       - Structure: BASE(2d+RS) / HOLD(2d,RS-) / BOUNCE(d0-1,RS+) / FLUSH(d0-1).
  9. Universal 1+2+4 Overlay (Anchored to SPY Secular Layer — Zero Per-Ticker Tuning):
       - #1 SEC: SPY 50M/200W MA Secular Score (Mitigation 1 vs Mitigation 2).
       - #2 HRD: Re-Entry Hurdles (10W/50D SMA & EMA20 reclaim OR 61.8% swing retracement).
       - #4 PROB: Causal expanding-window 63D empirical drawdown odds (lagged 63 bars).
       - Display-Only Context: Global Breadth (10 ETFs > 50D SMA) & XLK/RSP ratio.
"""
import argparse
import json
import math
import shutil
import warnings
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

warnings.filterwarnings("ignore")

import numpy as np
import pandas as pd
import yfinance as yf

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "data"
MIRROR_DATA_DIR = Path(r"C:\Users\amitr\Documents\ANT_SOX\data")
UI_DATA_FILE = PROJECT_ROOT / "trading_ui" / "public" / "data" / "umb_l_dc_live.json"
MIRROR_UI_DATA_FILE = Path(r"C:\Users\amitr\Documents\ANT_SOX\trading_ui\public\data\umb_l_dc_live.json")


def _safe_round(val, ndigits: int = 2, default: float = 0.0) -> float:
    try:
        f = float(val)
    except (TypeError, ValueError):
        return default
    if not math.isfinite(f):
        return default
    return round(f, ndigits)


def fetch_ohlcv(ticker: str, period: str = "3y") -> pd.DataFrame:
    df = yf.download(ticker, period=period, interval="1d", auto_adjust=True, progress=False)
    if isinstance(df.columns, pd.MultiIndex):
        df.columns = df.columns.get_level_values(0)
    df.index = pd.to_datetime(df.index).tz_localize(None)
    return df


def zscore_rolling(s: pd.Series, win: int = 252) -> pd.Series:
    mu = s.rolling(win, min_periods=60).mean()
    sd = s.rolling(win, min_periods=60).std().replace(0, np.nan)
    return ((s - mu) / sd).fillna(0.0)


def fetch_macro_panel(period: str = "3y") -> pd.DataFrame:
    tickers = {
        "^VIX": "VIX",
        "^VIX3M": "VIX3M",
        "HYG": "HYG",
        "LQD": "LQD",
        "IEF": "IEF",
        "XLY": "XLY",
        "XLP": "XLP",
        "XLU": "XLU",
        "SPY": "SPY",
        "RSP": "RSP",
        "IWM": "IWM",
        "SMH": "SMH",
        "QQQ": "QQQ_MKT",
        "^TNX": "TNX",
    }
    cols = []
    for tk, name in tickers.items():
        s = fetch_ohlcv(tk, period=period)["Close"].rename(name)
        cols.append(s)
    return pd.concat(cols, axis=1).ffill()


def compute_symbol_umb_v2(symbol: str, px_df: pd.DataFrame, macro_df: pd.DataFrame) -> pd.DataFrame:
    df = px_df[["Open", "High", "Low", "Close", "Volume"]].join(macro_df, how="inner").dropna()
    o, h, l, c, v = df["Open"], df["High"], df["Low"], df["Close"], df["Volume"]
    ret1 = c.pct_change().fillna(0.0)

    vix = df["VIX"]
    term_ratio = df["VIX"] / df["VIX3M"].replace(0, np.nan)
    hyg_lqd = df["HYG"] / df["LQD"].replace(0, np.nan)
    hyg_ief = df["HYG"] / df["IEF"].replace(0, np.nan)
    canary = df["XLY"] / df["XLP"].replace(0, np.nan)
    util = df["XLU"] / df["SPY"].replace(0, np.nan)

    ema10 = c.ewm(span=10, adjust=False).mean()
    ema20 = c.ewm(span=20, adjust=False).mean()
    sma50 = c.rolling(50, min_periods=20).mean()
    sma200 = c.rolling(200, min_periods=50).mean()
    dist_200 = (c / sma200 - 1.0) * 100.0

    # ---------------------------------------------------------
    # 1. Model U (U_ZeroMA_v2, EMA-3 Smoothed — ZERO 200D/50D MA)
    # ---------------------------------------------------------
    rv63 = ret1.rolling(63, min_periods=21).std().replace(0, np.nan) * np.sqrt(252.0)
    tsmom_63 = np.log(c / c.shift(63)) / (rv63 * np.sqrt(63.0 / 252.0))
    tsmom_126 = np.log(c / c.shift(126)) / (rv63 * np.sqrt(126.0 / 252.0))
    comp_tsmom = np.clip(50.0 + (0.45 * tsmom_63 + 0.55 * tsmom_126) * 28.0, 0.0, 100.0)

    hi126 = h.rolling(126, min_periods=40).max()
    lo126 = l.rolling(126, min_periods=40).min()
    comp_donchian = np.clip((c - lo126) / (hi126 - lo126).replace(0, np.nan) * 100.0, 0.0, 100.0)

    s_vol_term = np.clip((1.05 - term_ratio) / 0.20 * 100.0, 0.0, 100.0)
    s_vix_lvl = np.clip((32.0 - vix) / 18.0 * 100.0, 0.0, 100.0)
    comp_vol = 0.70 * s_vol_term + 0.30 * s_vix_lvl

    hl_mom = 0.5 * np.log(hyg_lqd / hyg_lqd.shift(21)) + 0.5 * np.log(hyg_lqd / hyg_lqd.shift(63))
    comp_cred = np.clip(50.0 + zscore_rolling(hl_mom, 252) * 25.0, 0.0, 100.0)

    u_raw = 0.35 * comp_tsmom + 0.25 * comp_donchian + 0.20 * comp_vol + 0.20 * comp_cred
    model_u = u_raw.ewm(span=3, adjust=False).mean()

    # ---------------------------------------------------------
    # 2. Model M (M_EMA5 — Causal EMA-5 Smoothed Downside Cascade Hazard)
    # ---------------------------------------------------------
    tr = pd.concat([h - l, (h - c.shift(1)).abs(), (l - c.shift(1)).abs()], axis=1).max(axis=1)
    atr14 = tr.rolling(14).mean()
    pos_20d = ((c - l.rolling(20).min()) / (h.rolling(20).max() - l.rolling(20).min()).replace(0, np.nan)).fillna(0.5)

    hyg_ief_z = (hyg_ief - hyg_ief.rolling(50, min_periods=10).mean()) / hyg_ief.rolling(50, min_periods=10).std().replace(0, 1.0)
    canary_z = (canary - canary.rolling(50, min_periods=10).mean()) / canary.rolling(50, min_periods=10).std().replace(0, 1.0)
    hl = np.where(h - l <= 1e-6, 1.0, h - l)
    clv_daily = pd.Series(((c - l) - (h - c)) / hl, index=c.index)
    clv_ema5 = clv_daily.ewm(span=5, adjust=False).mean().fillna(0.0)
    upper_wick = pd.Series((h - np.maximum(c, o)) / hl, index=c.index)

    m_raw_sum = (
        np.maximum(0.0, (term_ratio - 0.95) / 0.15) * 2.0
        + np.maximum(0.0, (vix - 20.0) / 10.0) * 1.5
        + np.maximum(0.0, -hyg_ief_z) * 1.5
        + np.maximum(0.0, -clv_ema5) * 1.5
        + np.maximum(0.0, (0.50 - pos_20d) * 2.0) * 1.5
        + (c < sma50).astype(float) * 1.0
        + (c < sma200).astype(float) * 1.5
        + np.maximum(0.0, -canary_z) * 1.5
    )
    model_m_raw = (1.0 / (1.0 + np.exp(-(m_raw_sum - 6.5) / 2.0))) * 100.0
    model_m = model_m_raw.ewm(span=5, adjust=False).mean()
    dM_dt = model_m.diff(1)

    # ---------------------------------------------------------
    # 3. Model B (Bottom Capitulation Reversal Score + Hard Drawdown Gate)
    # ---------------------------------------------------------
    dd63 = c / c.rolling(63, min_periods=20).max().replace(0, np.nan) - 1.0
    hv63_daily = ret1.rolling(63, min_periods=20).std().clip(lower=0.005)
    dd63_min5 = dd63.rolling(5, min_periods=1).min()
    dd63_sigma = (dd63 / (hv63_daily * np.sqrt(63.0))).fillna(0.0)
    dd63_sigma_min5 = dd63_sigma.rolling(5, min_periods=1).min()
    b_gate_open = ((dd63_min5 <= -0.10) | (dd63_sigma_min5 <= -1.25)).fillna(False)

    delta = c.diff()
    gain = delta.where(delta > 0, 0.0).rolling(5).mean()
    loss = (-delta.where(delta < 0, 0.0)).rolling(5).mean()
    rsi5 = (100.0 - (100.0 / (1.0 + gain / loss.replace(0, np.nan)))).fillna(50.0)
    z20_str = (c - ema20) / atr14.replace(0, np.nan)

    rvol20 = v / (v.rolling(20, min_periods=1).mean() + 1.0)
    rvol20_max5 = rvol20.rolling(5, min_periods=1).max()
    tp = (h + l + c) / 3.0
    pv = tp * v
    fr_vwap_flush5 = pv.rolling(5, min_periods=1).sum() / (v.rolling(5, min_periods=1).sum() + 1.0)
    low_arr, pv_arr, v_arr = l.values, pv.values, v.values
    trough_vwap = np.zeros(len(c))
    for i in range(len(c)):
        s_i = max(0, i - 4)
        t_i = s_i + np.argmin(low_arr[s_i : i + 1])
        trough_vwap[i] = pv_arr[t_i : i + 1].sum() / max(1.0, v_arr[t_i : i + 1].sum())
    fr_vwap_trough = pd.Series(trough_vwap, index=c.index)

    b_raw_sum = (
        np.maximum(0.0, (20.0 - rsi5) / 15.0) * 2.5
        + np.maximum(0.0, (-z20_str - 1.5) / 1.5) * 2.0
        + np.maximum(0.0, (0.15 - pos_20d) / 0.15) * 2.5
        + np.maximum(0.0, (-dist_200 - 5.0) / 10.0) * 2.0
        + np.where(rvol20_max5 >= 1.50, 2.5, np.where(rvol20_max5 >= 1.25, 1.5, 0.0))
        + np.where((c >= fr_vwap_trough) & (c >= fr_vwap_flush5 * 0.995), 2.0, 0.0)
        + np.where((clv_daily > 0.0) | (clv_ema5 > 0.0), 1.5, 0.0)
        + np.where(canary_z > -0.50, 2.0, 0.0)
        + np.where((vix < vix.shift(1)) & (vix.shift(1) > 20.0), 2.5, 0.0)
        + np.maximum(0.0, (term_ratio - 1.05) / 0.15) * 3.0
    )
    model_b_raw = np.clip((b_raw_sum / 25.5) * 100.0, 0.0, 100.0)
    model_b = pd.Series(np.where(b_gate_open, model_b_raw, 0.0), index=c.index)

    # ---------------------------------------------------------
    # 4. Model L (5-Pillar Liquidation Tally, Equal-Weight w/ Duration-Matched HYG/LQD)
    # ---------------------------------------------------------
    dn_v = pd.Series(np.where(ret1 < 0, v, 0.0), index=c.index).rolling(10).sum()
    up_v = pd.Series(np.where(ret1 > 0, v, 0.0), index=c.index).rolling(10).sum()
    p1 = ((canary < canary.rolling(50).mean()) & (canary.pct_change(10) < -0.015)).astype(int) * 20
    p2 = ((hyg_lqd < hyg_lqd.rolling(50).mean()) & (hyg_lqd.pct_change(10) < -0.008)).astype(int) * 20
    p3 = ((util > util.rolling(20).mean()) & (util.pct_change(10) > 0.015)).astype(int) * 20
    p4 = (df["IEF"].pct_change(10) > 0.015).astype(int) * 20
    p5 = (dn_v > up_v * 1.25).astype(int) * 20
    model_l = p1 + p2 + p3 + p4 + p5

    # ---------------------------------------------------------
    # 5. Leading Fragility RED SWAN (Clipped +/-2.5s + 4/5 Day-0 Broad Stress + EMA-20 Confirm)
    # ---------------------------------------------------------
    f1 = (-0.5 * zscore_rolling(np.log((df["RSP"] / df["SPY"]) / (df["RSP"] / df["SPY"]).shift(42)))
          - 0.5 * zscore_rolling(np.log((df["IWM"] / df["QQQ_MKT"]) / (df["IWM"] / df["QQQ_MKT"]).shift(42)))).clip(-2.5, 2.5)
    f2 = zscore_rolling(df["TNX"] - df["TNX"].shift(42)).clip(-2.5, 2.5)
    f3 = (-0.6 * zscore_rolling(np.log(hyg_lqd / hyg_lqd.shift(21)))
          - 0.4 * zscore_rolling(np.log((df["SMH"] / df["QQQ_MKT"]) / (df["SMH"] / df["QQQ_MKT"]).shift(21)))).clip(-2.5, 2.5)
    f4 = (0.5 * zscore_rolling(np.log(util / util.shift(21)))
          + 0.5 * zscore_rolling(np.log((df["XLP"] / df["XLY"]) / (df["XLP"] / df["XLY"]).shift(21)))).clip(-2.5, 2.5)
    f5 = zscore_rolling(np.log(vix / vix.shift(21))).clip(-2.5, 2.5)
    frag_pillars = sum((p >= 0.5).astype(int) for p in (f1, f2, f3, f4, f5))
    frag_raw = np.clip(50.0 + (0.25 * f1 + 0.20 * f2 + 0.20 * f3 + 0.20 * f4 + 0.15 * f5) * 25.0, 0.0, 100.0)
    frag_ema5 = frag_raw.ewm(span=5, adjust=False).mean()
    frag_ema10 = frag_raw.ewm(span=10, adjust=False).mean()
    red_swan_4of5_day0 = (dd63 >= -0.05) & (frag_ema5 >= 70.0) & (frag_pillars >= 4)
    red_swan_model_cooling = (frag_ema5 < 55.0) & (term_ratio < 0.90) & (c > ema20)
    # Causal Red Swan Active / Invalidated tracker (cancels on Model Cooling or +7% hard cap)
    rs_on_arr, rs_inv_arr = np.zeros(len(c), dtype=bool), np.zeros(len(c), dtype=bool)
    rs_on, rs_px, rs_age = False, 0.0, 0
    for i in range(len(c)):
        if rs_on:
            rs_age += 1
            if bool(red_swan_model_cooling.iloc[i]) or (float(c.iloc[i]) >= rs_px * 1.07):
                rs_inv_arr[i] = True
                rs_on = False
            elif rs_age > 21:
                rs_on = False
        if bool(red_swan_4of5_day0.iloc[i]) and not rs_on:
            rs_on, rs_px, rs_age = True, float(c.iloc[i]), 0
        rs_on_arr[i] = rs_on
    red_warn_armed = pd.Series(rs_on_arr, index=c.index, dtype=bool)
    red_swan_invalidated = pd.Series(rs_inv_arr, index=c.index, dtype=bool)

    # ---------------------------------------------------------
    # 6. Model DC (Dead-Cat Bounce Gate) & Upgraded Green Arrow Macro Guards
    # ---------------------------------------------------------
    cred_3d = hyg_lqd.pct_change(3) * 100.0
    dc_cleared = (dM_dt <= 0.0) & (model_l < 60) & (cred_3d >= -0.20) & (upper_wick <= 0.35)
    tnx_21d = df["TNX"].diff(21).fillna(0.0)
    green_macro_guard = (vix < 45.0) & ((vix < 25.0) | (tnx_21d <= 0.10))
    green_bottom_fire = (model_b >= 40.0) & dc_cleared & (c >= o) & green_macro_guard
    green_arrow_tier = pd.Series(
        np.where(green_bottom_fire & (vix < 25.0), 1, np.where(green_bottom_fire, 2, 0)),
        index=c.index,
        dtype=int,
    )
    # Causal Green Arrow Invalidation: Close < 3D Washout Low OR Day+10 Time-Stop (still red) OR Model Re-Break
    low_3d = l.rolling(3, min_periods=1).min()
    g_on_arr, g_inv_arr = np.zeros(len(c), dtype=bool), np.zeros(len(c), dtype=bool)
    g_on, g_px, g_stop, g_age = False, 0.0, 0.0, 0
    for i in range(len(c)):
        if g_on:
            g_age += 1
            if (float(c.iloc[i]) < g_stop) or (g_age == 10 and float(c.iloc[i]) < g_px) or (int(model_l.iloc[i]) >= 80 and float(model_m.iloc[i]) >= 80.0):
                g_inv_arr[i] = True
                g_on = False
            elif g_age > 21:
                g_on = False
        if bool(green_bottom_fire.iloc[i]) and not g_on:
            g_on, g_px, g_stop, g_age = True, float(c.iloc[i]), float(low_3d.iloc[i]), 0
        g_on_arr[i] = g_on
    green_active = pd.Series(g_on_arr, index=c.index, dtype=bool)
    green_invalidated = pd.Series(g_inv_arr, index=c.index, dtype=bool)

    # ---------------------------------------------------------
    # 7. Non-Scored Stock Context Badges (Driver & Structure)
    # ---------------------------------------------------------
    spy_c = df["SPY"]
    spy_ret1 = spy_c.pct_change().fillna(0.0)
    cov63 = ret1.rolling(63, min_periods=20).cov(spy_ret1)
    var63 = spy_ret1.rolling(63, min_periods=20).var().replace(0, np.nan)
    beta63 = (cov63 / var63).clip(0.3, 3.0).fillna(1.0)
    idio_21d = ((c.pct_change(21) - beta63 * spy_c.pct_change(21)) * 100.0).fillna(0.0)
    spy_dd63 = spy_c / spy_c.rolling(63, min_periods=20).max().replace(0, np.nan) - 1.0
    spy_dd63_min5 = spy_dd63.rolling(5, min_periods=1).min()
    is_macro_driver = ((spy_dd63_min5 <= -0.07) & (idio_21d > -8.0)).fillna(False)
    is_index = symbol.upper() in {"SPY", "QQQ", "IWM", "DIA"}
    driver_badge = pd.Series(
        [
            "INDEX" if is_index else (f"MACRO({val:+.1f}%)" if mac else f"IDIO({val:+.1f}%)")
            for mac, val in zip(is_macro_driver.values, idio_21d.values)
        ],
        index=c.index,
    )

    days_since_low10 = np.zeros(len(c), dtype=int)
    for i in range(len(c)):
        s10 = max(0, i - 9)
        t10 = s10 + int(np.argmin(low_arr[s10 : i + 1]))
        days_since_low10[i] = i - t10
    low_held_2d = pd.Series((days_since_low10 >= 2) & (days_since_low10 <= 6), index=c.index, dtype=bool)
    rel_spy = c / spy_c.replace(0, np.nan)
    rs_turn_3d = (rel_spy > rel_spy.shift(3)).fillna(False)
    confirmed_base = low_held_2d & rs_turn_3d
    structure_badge = pd.Series(
        np.where(
            confirmed_base,
            "BASE(2d+RS)",
            np.where(
                low_held_2d,
                "HOLD(2d,RS-)",
                np.where(rs_turn_3d, "BOUNCE(d0-1,RS+)", "FLUSH(d0-1)"),
            ),
        ),
        index=c.index,
    )

    out = pd.DataFrame({
        "Close": c,
        "Ret1D": ret1 * 100.0,
        "EMA10": ema10,
        "EMA20": ema20,
        "U_ZeroMA_v2": model_u,
        "M_EMA5": model_m,
        "M_Raw": model_m_raw,
        "dM_EMA5": dM_dt,
        "B": model_b,
        "B_Raw": model_b_raw,
        "B_Gate_Open": b_gate_open,
        "DD63_Pct": (dd63 * 100.0).fillna(0.0),
        "DD63_Sigma": dd63_sigma,
        "Idio21_Pct": idio_21d,
        "Driver_Badge": driver_badge,
        "LowHeld_2D": low_held_2d,
        "RS_Turn_3D": rs_turn_3d,
        "Confirmed_Base": confirmed_base,
        "Structure_Badge": structure_badge,
        "L": model_l,
        "Frag_EMA5": frag_ema5,
        "Frag_EMA10": frag_ema10,
        "Frag_Pillars": frag_pillars,
        "RedSwan_4of5_Day0": red_swan_4of5_day0,
        "RedSwan_Invalidated": red_swan_invalidated,
        "RedWarn_Armed": red_warn_armed,
        "DC_Cleared": dc_cleared,
        "Green_Macro_Guard": green_macro_guard,
        "Green_Arrow_Tier": green_arrow_tier,
        "Green_Active": green_active,
        "Green_Invalidated": green_invalidated,
        "VIX": vix,
        "VIX3M": df["VIX3M"],
        "VIX_3M": term_ratio,
        "Cred3D": cred_3d,
        "RSI5": rsi5,
        "F1_Breadth": f1,
        "F2_Rates": f2,
        "F3_CreditSemis": f3,
        "F4_DefRot": f4,
        "F5_VolImpulse": f5,
        "L_P1": p1 > 0,
        "L_P2": p2 > 0,
        "L_P3": p3 > 0,
        "L_P4": p4 > 0,
    }, index=c.index)
    return out


def classify_regime(row: pd.Series) -> tuple[str, str]:
    u_v = float(row["U_ZeroMA_v2"])
    m_v = float(row["M_EMA5"])
    b_v = float(row["B"])
    l_v = int(row["L"])
    dc_ok = bool(row["DC_Cleared"])
    c_px = float(row["Close"])
    e20 = float(row["EMA20"])
    rw_armed = bool(row["RedWarn_Armed"])

    if b_v >= 40.0 and dc_ok:
        return "GREEN REVERSAL (Confirmed Bottom)", "RE-ENTER LONG (DC Cleared)"
    if m_v >= 85.0 or l_v >= 80:
        return "RED CASCADE (Emergency Waterfall)", "100% CASH / DEFENSIVE"
    if (m_v >= 70.0 or u_v < 42.0) or (rw_armed and c_px < e20):
        return "ORANGE/RED DEFENSIVE (Trend/EMA20 Broken)", "CASH / WAIT FOR DC CLEAR"
    if u_v >= 52.0 and m_v < 45.0 and l_v < 40:
        return "CYAN BULL (Zero-MA Trend Confirmed)", "100% LONG (+TQQQ Booster)"
    return "NEUTRAL / BUFFER (42-52% U or 45-70% M)", "50% CORE / NO LEVERAGE"


def fetch_ciovacco_display_macro(macro_df: pd.DataFrame) -> dict:
    """Display-only Global Breadth (10 ETFs > 50D SMA) and XLK/RSP Tech Leadership."""
    global_defs = [
        ("SPY", "US Large"),
        ("QQQ", "US Tech"),
        ("IWM", "US Small"),
        ("EFA", "Dev Intl"),
        ("EEM", "Emerging"),
        ("VGK", "Europe"),
        ("EWJ", "Japan"),
        ("EWG", "Germany"),
        ("EWU", "UK"),
        ("EWC", "Canada"),
    ]
    closes: dict[str, pd.Series] = {
        "SPY": macro_df["SPY"],
        "QQQ": macro_df["QQQ_MKT"],
        "IWM": macro_df["IWM"],
    }
    for tk in ("EFA", "EEM", "VGK", "EWJ", "EWG", "EWU", "EWC"):
        closes[tk] = fetch_ohlcv(tk, period="1y")["Close"]

    glob_df = pd.DataFrame(closes).ffill()
    above_df = glob_df > glob_df.rolling(50, min_periods=20).mean()
    last_row = above_df.iloc[-1]
    prev3_row = above_df.iloc[-4] if len(above_df) >= 4 else above_df.iloc[0]

    etf_items = [
        {"ticker": tk, "region": reg, "above_sma50": bool(last_row[tk])}
        for tk, reg in global_defs
    ]
    cnt_now = sum(1 for x in etf_items if x["above_sma50"])
    cnt_3d = int(prev3_row.sum())

    xlk_c = fetch_ohlcv("XLK", period="1y")["Close"]
    rsp_c = macro_df["RSP"].reindex(xlk_c.index).ffill()
    xlk_rsp = (xlk_c / rsp_c.replace(0, np.nan)).dropna()
    xlk_rsp_sma50 = xlk_rsp.rolling(50, min_periods=20).mean()
    ratio_last = _safe_round(xlk_rsp.iloc[-1], 4)
    sma50_last = _safe_round(xlk_rsp_sma50.iloc[-1], 4)

    return {
        "global_breadth_pct": _safe_round((cnt_now / len(global_defs)) * 100.0, 1),
        "global_breadth_count": cnt_now,
        "global_breadth_3d_ago_count": cnt_3d,
        "global_breadth_etfs": etf_items,
        "xlk_rsp_ratio": ratio_last,
        "xlk_rsp_sma50": sma50_last,
        "xlk_rsp_above_sma50": bool(ratio_last > sma50_last),
    }


def fetch_ndx_lowq_series(period: str = "2y") -> pd.DataFrame:
    """Fetch Nasdaq-100 constituent 52-week High/Low % breadth (HIGQ/LOWQ proxy)."""
    tickers = [
        "AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "AVGO", "TSLA", "COST", "NFLX",
        "AMD", "PEP", "ADBE", "LIN", "CSCO", "TMUS", "QCOM", "INTU", "TXN", "AMGN",
        "ISRG", "CMCSA", "INTC", "AMAT", "BKNG", "HON", "VRTX", "MU", "ADP", "PANW",
        "LRCX", "ADI", "GILD", "MELI", "SBUX", "MDLZ", "KLAC", "REGN", "SNPS", "CDNS",
        "CRWD", "PYPL", "MAR", "ORLY", "CTAS", "CSX", "CEG", "MRVL", "FTNT", "ABNB",
        "WDAY", "NXPI", "ADSK", "PCAR", "MNST", "CPRT", "AEP", "ROP", "PAYX", "ROST",
        "KDP", "FAST", "ODFL", "CHTR", "EXC", "BKR", "EA", "VRSK", "XEL", "FANG",
        "GEHC", "IDXX", "KHC", "CCEP", "CTSH", "DDOG", "DXCM", "TTD", "ZS", "TEAM",
        "LULU", "ON", "CDW", "GFS", "ANSS", "BIIB", "ILMN", "MCHP", "MDB", "MRNA",
        "PDD", "ARM", "APP", "PLTR", "MSTR", "AXON", "DASH", "SHOP", "WBD", "TTWO",
    ]
    try:
        raw = yf.download(
            tickers,
            period=period,
            interval="1d",
            auto_adjust=False,
            group_by="column",
            threads=True,
            progress=False,
        )
        if raw is None or raw.empty or not isinstance(raw.columns, pd.MultiIndex):
            return pd.DataFrame()
        H = raw["High"].copy()
        L = raw["Low"].copy()
        C = raw["Close"].copy()
        for df_x in (H, L, C):
            df_x.index = pd.to_datetime(df_x.index).tz_localize(None)
        valid_252 = C.notna() & C.rolling(252, min_periods=200).count().ge(200)
        roll_hi = H.rolling(252, min_periods=200).max()
        roll_lo = L.rolling(252, min_periods=200).min()
        n_valid = valid_252.sum(axis=1).replace(0, np.nan)
        higq_pct = (((H >= roll_hi * 0.9999) & valid_252).sum(axis=1) / n_valid) * 100.0
        lowq_pct = (((L <= roll_lo * 1.0001) & valid_252).sum(axis=1) / n_valid) * 100.0
        out = pd.DataFrame({
            "n_stocks": n_valid,
            "HIGQ_pct": higq_pct,
            "LOWQ_pct": lowq_pct,
        })
        out["LOWQ_ema5"] = out["LOWQ_pct"].ewm(span=5, adjust=False).mean()
        out["LOWQ_max10"] = out["LOWQ_ema5"].rolling(10, min_periods=1).max()
        out = out[out["n_stocks"] >= 60].dropna(subset=["LOWQ_ema5"])
        return out
    except Exception as exc:
        print(f"Warning: LOWQ breadth fetch failed ({exc}); continuing without LOWQ overlay.")
        return pd.DataFrame()


def compute_124_overlay(
    res: pd.DataFrame,
    spy_sec_bull: pd.Series,
    lowq_df: pd.DataFrame | None = None,
) -> pd.DataFrame:
    """Universal 1+2+4 overlay (SPY Secular + Re-Entry Hurdles + Causal 63D Empirical Odds + LOWQ V1_DangerTrim)."""
    idx = res.index
    c = res["Close"].astype(float)
    n = len(c)

    # Map UMBL regime to compact code matching backtest
    reg_codes = []
    for i in range(n):
        st, _ = classify_regime(res.iloc[i])
        if "GREEN REVERSAL" in st:
            reg_codes.append("GREEN")
        elif "CYAN BULL" in st:
            reg_codes.append("BULL")
        elif "RED CASCADE" in st:
            reg_codes.append("CASCADE")
        elif "DEFENSIVE" in st:
            reg_codes.append("DEFENSIVE")
        else:
            reg_codes.append("NEUTRAL")

    # #1 SEC (Universal SPY Secular Layer)
    sec_bull = spy_sec_bull.reindex(idx).ffill().fillna(True)

    # #2 HRD (Re-Entry Hurdles: 50D/10W SMA & EMA20 reclaim OR 61.8% swing retracement)
    sma50 = c.rolling(50, min_periods=20).mean()
    h63 = c.rolling(63, min_periods=20).max()
    l21 = c.rolling(21, min_periods=5).min()
    in_swing = (l21 / h63.replace(0, np.nan) - 1.0) <= -0.05
    fib_raw = ((c - l21) / (h63 - l21).replace(0, np.nan) * 100.0).clip(0.0, 100.0).fillna(100.0)
    fib_retrace_pct = pd.Series(np.where(in_swing, fib_raw, 100.0), index=idx)
    hurdle_wk_ma_ok = ((c > sma50) & (c > res["EMA20"])).fillna(False)
    hurdle_fib618_ok = ((~in_swing) | (fib_retrace_pct >= 61.8)).fillna(True)
    hurdle_cleared = hurdle_wk_ma_ok | hurdle_fib618_ok

    # #4 PROB (Strictly causal expanding-window 63D empirical drawdown odds, lagged 63 bars)
    c_arr = c.values
    fwd_dd63 = np.full(n, np.nan)
    fwd_ret63 = np.full(n, np.nan)
    for i in range(n - 63):
        fwd_dd63[i] = (c_arr[i + 1 : i + 64].min() / c_arr[i] - 1.0) * 100.0
        fwd_ret63[i] = (c_arr[i + 63] / c_arr[i] - 1.0) * 100.0

    counts = defaultdict(lambda: [0, 0, 0, 0, 0.0])  # [tot, dd5, dd10, dd20, sum_ret63]
    p_dd5 = np.zeros(n)
    p_dd10 = np.zeros(n)
    p_dd20 = np.zeros(n)
    avg_ret63 = np.zeros(n)
    hist_n = np.zeros(n, dtype=int)
    target_w = np.zeros(n)
    hurdle_capped = np.zeros(n, dtype=bool)
    lowq_trimmed = np.zeros(n, dtype=bool)
    lowq_washout = np.zeros(n, dtype=bool)
    alloc_labels = []

    has_lowq = lowq_df is not None and not lowq_df.empty
    if has_lowq:
        lq_al = lowq_df[["LOWQ_ema5", "LOWQ_max10"]].reindex(idx).ffill()
        lq_ema5_arr = lq_al["LOWQ_ema5"].values
        lq_max10_arr = lq_al["LOWQ_max10"].values
    else:
        lq_ema5_arr = np.full(n, np.nan)
        lq_max10_arr = np.full(n, np.nan)
    frag_arr = res["Frag_EMA5"].values.astype(float)
    dd63_arr = res["DD63_Pct"].values.astype(float)
    b_arr = res["B"].values.astype(float)

    prev_w = 1.0
    for i in range(n):
        sb = bool(sec_bull.iloc[i])
        r = reg_codes[i]
        j = i - 63
        if j >= 0 and not np.isnan(fwd_dd63[j]):
            kj = f"{'SB' if bool(sec_bull.iloc[j]) else 'SR'}_{reg_codes[j]}"
            st_c = counts[kj]
            st_c[0] += 1
            if fwd_dd63[j] <= -5.0:
                st_c[1] += 1
            if fwd_dd63[j] <= -10.0:
                st_c[2] += 1
            if fwd_dd63[j] <= -20.0:
                st_c[3] += 1
            if not np.isnan(fwd_ret63[j]):
                st_c[4] += float(fwd_ret63[j])

        ki = f"{'SB' if sb else 'SR'}_{r}"
        tot, h5, h10, h20, sret = counts[ki]
        hist_n[i] = tot
        p_dd5[i] = ((h5 + 6.0) / (tot + 20.0)) * 100.0
        p10_frac = (h10 + 5.0) / (tot + 20.0)
        p_dd10[i] = p10_frac * 100.0
        p_dd20[i] = ((h20 + 2.0) / (tot + 20.0)) * 100.0
        avg_ret63[i] = (sret / tot) if tot > 0 else 0.0

        # Exact universal 1+2+4 target allocation rule
        if sb:
            base_t = 1.0 if r in ("BULL", "GREEN") else (0.80 if r == "NEUTRAL" else (0.50 if r == "DEFENSIVE" else 0.25))
        else:
            base_t = 1.0 if r == "BULL" else (0.50 if r == "GREEN" else (0.25 if r == "NEUTRAL" else 0.0))

        prob_w = float(np.clip(1.15 - 1.4 * p10_frac, 0.20 if sb else 0.0, 1.0))
        t = 0.5 * base_t + 0.5 * prob_w
        capped = False
        if t > prev_w and t > 0.50 and not bool(hurdle_cleared.iloc[i]):
            t = max(prev_w, 0.50)
            capped = True

        # Validated V1_DangerTrim: RS >= 50 & 5% < LOWQ_ema5 < 12% -> cap at 50%
        lq_i = float(lq_ema5_arr[i]) if has_lowq else float("nan")
        lq_m10_i = float(lq_max10_arr[i]) if has_lowq else float("nan")
        trimmed = False
        if math.isfinite(lq_i) and frag_arr[i] >= 50.0 and 5.0 < lq_i < 12.0 and t > 0.50:
            t = 0.50
            trimmed = True

        # Display-only Washout Alert (does not override allocation)
        washout = bool(
            math.isfinite(lq_i)
            and dd63_arr[i] <= -8.0
            and (lq_i >= 12.0 or (math.isfinite(lq_m10_i) and lq_m10_i >= 12.0 and b_arr[i] >= 40.0))
        )

        target_w[i] = t
        hurdle_capped[i] = capped
        lowq_trimmed[i] = trimmed
        lowq_washout[i] = washout
        prev_w = t

        pct = int(round(t * 100.0))
        if pct >= 85:
            lbl = "Full Core"
        elif pct >= 65:
            lbl = "Moderate-High"
        elif pct >= 45:
            lbl = "Trimmed Core (Mit 1)" if sb else "Pilot / Defensive"
        elif pct >= 20:
            lbl = "Light Defensive"
        else:
            lbl = "Cash / Full Defense"
        if capped:
            lbl = f"{lbl} (Hurdle Cap)"
        if trimmed:
            lbl = f"{lbl} (LOWQ Trim)"
        alloc_labels.append(lbl)

    return pd.DataFrame({
        "SMA50": sma50.fillna(c),
        "Secular_Bull": sec_bull.astype(bool),
        "Hurdle_WkMA_OK": hurdle_wk_ma_ok.astype(bool),
        "Hurdle_Fib618_OK": hurdle_fib618_ok.astype(bool),
        "Hurdle_Fib_Pct": fib_retrace_pct,
        "Hurdle_Cleared": hurdle_cleared.astype(bool),
        "Hurdle_Capped": hurdle_capped,
        "LOWQ_Danger_Trimmed": lowq_trimmed,
        "LOWQ_Washout_Alert": lowq_washout,
        "Prob_DD5_63D": p_dd5,
        "Prob_DD10_63D": p_dd10,
        "Prob_DD20_63D": p_dd20,
        "Hist_Avg_Ret63D": avg_ret63,
        "Hist_State_N": hist_n,
        "Target_Alloc_Pct": np.round(target_w * 100.0).astype(int),
        "Allocation_Label": alloc_labels,
    }, index=idx)


def compute_umb_scores(symbols=None, days: int = 7, output_path: str | None = None):
    if symbols is None:
        symbols = ["SPY", "QQQ", "GOOG", "NVDA", "MSFT", "AMZN", "JPM", "ISRG"]
    macro = fetch_macro_panel(period="max")
    spy_full = fetch_ohlcv("SPY", period="max")
    spy_full_c = spy_full["Close"].astype(float)
    spy_ma50m = spy_full_c.rolling(1050, min_periods=250).mean()
    spy_ma200w = spy_full_c.rolling(1000, min_periods=250).mean()
    spy_ma200w_rising = spy_ma200w > spy_ma200w.shift(21)
    spy_sec_score = (
        0.40 * (spy_full_c > spy_ma50m).astype(float)
        + 0.35 * (spy_full_c > spy_ma200w).astype(float)
        + 0.25 * spy_ma200w_rising.astype(float)
    ) * 100.0
    spy_sec_bull = spy_sec_score >= 60.0

    # Common history start where macro panel (VIX3M/HYG) is valid
    common_start = macro.dropna().index[0]
    macro_trim = macro.loc[common_start:]
    display_macro = fetch_ciovacco_display_macro(macro_trim)
    lowq_df = fetch_ndx_lowq_series(period="2y")
    if not lowq_df.empty:
        lq_last = lowq_df.iloc[-1]
        lq_ema5_last = _safe_round(lq_last["LOWQ_ema5"], 2)
        lq_pct_last = _safe_round(lq_last["LOWQ_pct"], 2)
        hq_pct_last = _safe_round(lq_last["HIGQ_pct"], 2)
        lq_n_last = int(lq_last["n_stocks"])
        if lq_ema5_last >= 12.0:
            lq_zone = "CAPITULATION"
        elif lq_ema5_last > 5.0:
            lq_zone = "DANGER"
        elif lq_ema5_last > 3.0:
            lq_zone = "ELEVATED"
        else:
            lq_zone = "CALM"
        print(f"\nNasdaq-100 Breadth (LOWQ/HIGQ proxy, n={lq_n_last}): LOWQ={lq_pct_last:.2f}% | LOWQ_EMA5={lq_ema5_last:.2f}% ({lq_zone}) | HIGQ={hq_pct_last:.2f}%")
    else:
        lq_ema5_last = lq_pct_last = hq_pct_last = None
        lq_n_last = 0
        lq_zone = None

    sec_score_last = _safe_round(spy_sec_score.iloc[-1], 1)
    sec_bull_last = bool(spy_sec_bull.iloc[-1])

    snapshot = {
        "version": "UMB-L-DC_v2.1_124",
        "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "symbols": {},
    }

    for sym in symbols:
        px = (spy_full if sym.upper() == "SPY" else fetch_ohlcv(sym, period="max")).loc[common_start:]
        res = compute_symbol_umb_v2(sym, px, macro_trim).dropna(subset=["U_ZeroMA_v2", "M_EMA5"])
        overlay = compute_124_overlay(res, spy_sec_bull, lowq_df=lowq_df)
        res = pd.concat([res, overlay], axis=1)
        tail = res.iloc[-days:]

        print("\n" + "=" * 184)
        print(f"  {sym} UMB-L-DC v2.1 (1+2+4 SPY_SEC: Alloc% + Hurdles + 63D Odds) — through {tail.index[-1].strftime('%Y-%m-%d')}")
        print("=" * 184)
        rows = []
        for d, r in tail.iterrows():
            st, pos = classify_regime(r)
            rows.append({
                "Date": d.strftime("%Y-%m-%d"),
                "Close": f"${r['Close']:6.2f}",
                "1D%": f"{r['Ret1D']:+5.2f}%",
                "DD63%": f"{r['DD63_Pct']:+5.1f}%",
                "U_v2%": f"{r['U_ZeroMA_v2']:4.1f}%",
                "M_EMA5": f"{r['M_EMA5']:4.1f}%",
                "dM": f"{r['dM_EMA5']:+5.1f}",
                "B%": f"{r['B']:4.1f}%",
                "Gate": "OPEN" if r["B_Gate_Open"] else "BLK",
                "L": f"{int(r['L']):3d}",
                "DC": "OK" if r["DC_Cleared"] else "WAIT",
                "Hrd": "OK" if r["Hurdle_Cleared"] else "WAIT",
                "Alloc%": f"{int(r['Target_Alloc_Pct']):3d}%",
                "Driver": r["Driver_Badge"],
                "Structure": r["Structure_Badge"],
                "Regime": st,
            })
        print(pd.DataFrame(rows).to_string(index=False))

        last = tail.iloc[-1]
        st_last, pos_last = classify_regime(last)
        snapshot["as_of_date"] = tail.index[-1].strftime("%Y-%m-%d")
        if "macro" not in snapshot:
            rs_pillar_details = [
                {"code": "f1", "label": "Breadth (RSP/SPY, IWM/QQQ 42D)", "z": _safe_round(last["F1_Breadth"], 2), "stressed": bool(float(last["F1_Breadth"]) >= 0.5)},
                {"code": "f2", "label": "Rates (10Y Yield 42D)", "z": _safe_round(last["F2_Rates"], 2), "stressed": bool(float(last["F2_Rates"]) >= 0.5)},
                {"code": "f3", "label": "Credit/Semis (HYG/LQD, SMH/QQQ 21D)", "z": _safe_round(last["F3_CreditSemis"], 2), "stressed": bool(float(last["F3_CreditSemis"]) >= 0.5)},
                {"code": "f4", "label": "Defensive Rot. (XLU/SPY, XLP/XLY 21D)", "z": _safe_round(last["F4_DefRot"], 2), "stressed": bool(float(last["F4_DefRot"]) >= 0.5)},
                {"code": "f5", "label": "Vol Impulse (VIX 21D log chg)", "z": _safe_round(last["F5_VolImpulse"], 2), "stressed": bool(float(last["F5_VolImpulse"]) >= 0.5)},
            ]
            macro_l_details = [
                {"code": "P1", "label": "XLY/XLP Risk-Off Breakdown", "active": bool(last["L_P1"])},
                {"code": "P2", "label": "HYG/LQD Credit Widening", "active": bool(last["L_P2"])},
                {"code": "P3", "label": "XLU/SPY Utilities Flight", "active": bool(last["L_P3"])},
                {"code": "P4", "label": "IEF Treasury Flight-to-Safety", "active": bool(last["L_P4"])},
            ]
            rs_ema5_last = _safe_round(last["Frag_EMA5"], 2)
            lowq_macro_fields = {}
            if lq_ema5_last is not None:
                lowq_macro_fields = {
                    "lowq_pct": lq_pct_last,
                    "lowq_ema5": lq_ema5_last,
                    "higq_pct": hq_pct_last,
                    "lowq_universe_n": lq_n_last,
                    "lowq_zone": lq_zone,
                    "lowq_danger_trim_active": bool(rs_ema5_last >= 50.0 and 5.0 < lq_ema5_last < 12.0),
                    "lowq_washout_macro": bool(lq_ema5_last >= 12.0),
                }
            snapshot["macro"] = {
                "vix": _safe_round(last["VIX"], 2),
                "vix3m": _safe_round(last["VIX3M"], 2),
                "vix_ratio": _safe_round(last["VIX_3M"], 2),
                "hyg_lqd_3d_pct": _safe_round(last["Cred3D"], 2),
                "rs_ema5": rs_ema5_last,
                "rs_ema10": _safe_round(last["Frag_EMA10"], 2),
                "rs_pillars": int(last["Frag_Pillars"]),
                "rs_pillar_details": rs_pillar_details,
                "macro_l_pillars": sum(1 for item in macro_l_details if item["active"]),
                "macro_l_details": macro_l_details,
                "secular_score_pct": sec_score_last,
                "secular_bull": sec_bull_last,
                "mitigation_mode": "MITIGATION_1" if sec_bull_last else "MITIGATION_2",
                "spy_ma50m": _safe_round(spy_ma50m.iloc[-1], 2),
                "spy_ma200w": _safe_round(spy_ma200w.iloc[-1], 2),
                "spy_ma200w_rising": bool(spy_ma200w_rising.iloc[-1]),
                **display_macro,
                **lowq_macro_fields,
            }
        snapshot["symbols"][sym] = {
            "close": _safe_round(last["Close"], 2),
            "ret1d_pct": _safe_round(last["Ret1D"], 2),
            "ema10": _safe_round(last["EMA10"], 2),
            "ema20": _safe_round(last["EMA20"], 2),
            "sma50": _safe_round(last["SMA50"], 2),
            "u_zeroma_v2_ema3": _safe_round(last["U_ZeroMA_v2"], 2),
            "m_ema5": _safe_round(last["M_EMA5"], 2),
            "m_raw": _safe_round(last["M_Raw"], 2),
            "dm_ema5": _safe_round(last["dM_EMA5"], 2),
            "model_b": _safe_round(last["B"], 2),
            "model_b_raw": _safe_round(last["B_Raw"], 2),
            "b_gate_open": bool(last["B_Gate_Open"]),
            "dd63_pct": _safe_round(last["DD63_Pct"], 2),
            "dd63_sigma": _safe_round(last["DD63_Sigma"], 2),
            "idio21_pct": _safe_round(last["Idio21_Pct"], 2),
            "driver_badge": str(last["Driver_Badge"]),
            "low_held_2d": bool(last["LowHeld_2D"]),
            "rs_turn_3d": bool(last["RS_Turn_3D"]),
            "confirmed_base": bool(last["Confirmed_Base"]),
            "structure_badge": str(last["Structure_Badge"]),
            "model_l": int(last["L"]),
            "frag_ema5": _safe_round(last["Frag_EMA5"], 2),
            "frag_ema10": _safe_round(last["Frag_EMA10"], 2),
            "frag_pillars": int(last["Frag_Pillars"]),
            "red_swan_4of5_day0": bool(last["RedSwan_4of5_Day0"]),
            "red_swan_invalidated": bool(last["RedSwan_Invalidated"]),
            "red_warn_armed": bool(last["RedWarn_Armed"]),
            "dc_cleared": bool(last["DC_Cleared"]),
            "green_macro_guard": bool(last["Green_Macro_Guard"]),
            "green_arrow_tier": int(last["Green_Arrow_Tier"]),
            "green_active": bool(last["Green_Active"]),
            "green_invalidated": bool(last["Green_Invalidated"]),
            "secular_bull": bool(last["Secular_Bull"]),
            "hurdle_wk_ma_ok": bool(last["Hurdle_WkMA_OK"]),
            "hurdle_fib618_ok": bool(last["Hurdle_Fib618_OK"]),
            "hurdle_fib_retrace_pct": _safe_round(last["Hurdle_Fib_Pct"], 1),
            "hurdle_cleared": bool(last["Hurdle_Cleared"]),
            "hurdle_capped": bool(last["Hurdle_Capped"]),
            "lowq_danger_trimmed": bool(last["LOWQ_Danger_Trimmed"]),
            "lowq_washout_alert": bool(last["LOWQ_Washout_Alert"]),
            "prob_dd5_63d_pct": _safe_round(last["Prob_DD5_63D"], 1),
            "prob_dd10_63d_pct": _safe_round(last["Prob_DD10_63D"], 1),
            "prob_dd20_63d_pct": _safe_round(last["Prob_DD20_63D"], 1),
            "hist_avg_ret63d_pct": _safe_round(last["Hist_Avg_Ret63D"], 2),
            "hist_state_n": int(last["Hist_State_N"]),
            "target_alloc_pct": int(last["Target_Alloc_Pct"]),
            "allocation_label": str(last["Allocation_Label"]),
            "regime": st_last,
            "posture": pos_last,
        }

    payload = json.dumps(snapshot, indent=2, allow_nan=False)
    if output_path is not None:
        out_file = Path(output_path)
        out_file.parent.mkdir(parents=True, exist_ok=True)
        out_file.write_text(payload, encoding="utf-8")
        print(f"\nSaved live v2.0 EMA UMB-L-DC snapshot to {out_file}")
        return snapshot

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    out_file = DATA_DIR / "umb_l_dc_live.json"
    out_file.write_text(payload, encoding="utf-8")
    if MIRROR_DATA_DIR.exists():
        shutil.copy2(out_file, MIRROR_DATA_DIR / "umb_l_dc_live.json")
    UI_DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(out_file, UI_DATA_FILE)
    if MIRROR_UI_DATA_FILE.parent.parent.parent.exists():
        MIRROR_UI_DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(out_file, MIRROR_UI_DATA_FILE)
    print(f"\nSaved live v2.0 EMA UMB-L-DC snapshot to {out_file} and {UI_DATA_FILE}")
    return snapshot


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Live UMB-L-DC v2.0 (EMA-Based U & M + Fragility RED WARN)")
    parser.add_argument("--symbols", nargs="+", default=["SPY", "QQQ", "GOOG", "NVDA", "MSFT", "AMZN", "JPM", "ISRG"])
    parser.add_argument("--days", type=int, default=7)
    parser.add_argument("--output", type=str, default=None, help="Optional explicit output JSON path (skips local mirror writes)")
    args = parser.parse_args()
    compute_umb_scores(symbols=args.symbols, days=args.days, output_path=args.output)
