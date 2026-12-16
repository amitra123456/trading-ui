"use client";

import React, { useMemo, useState } from "react";
import { WheelDashboardState, WheelTickerState } from "@/lib/wheel-data";
import { WheelEquityChart } from "@/components/WheelEquityChart";

function regimeSliderPct(regime: number): number {
  switch (regime) {
    case 1:
      return 90;
    case 2:
      return 64;
    case 3:
      return 38;
    default:
      return 12;
  }
}

function regimeTextColor(regime: number): string {
  switch (regime) {
    case 1:
      return "text-emerald-400";
    case 2:
      return "text-sky-300";
    case 3:
      return "text-amber-300";
    default:
      return "text-rose-400";
  }
}

function fmtUsd(v: number, signed = false): string {
  const abs = Math.abs(v);
  const str = `$${abs.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  if (!signed) return v < 0 ? `-${str}` : str;
  return v >= 0 ? `+${str}` : `-${str}`;
}

function fmtMaLabel(key: string): string {
  const m = key.match(/^(EMA|SMA)(\d+)$/i);
  if (!m) return key;
  return `${m[2]}-Day ${m[1].toUpperCase()}`;
}

export function WheelDeskClient({ data }: { data: WheelDashboardState }) {
  const [selectedSymbol, setSelectedSymbol] = useState<string>(data.tickers[0]?.symbol || "GOOG");
  const [tradeFilter, setTradeFilter] = useState<"ALL" | "CALL" | "PUT" | "BUY_SHARES" | "ASSIGNED" | "EXPIRED">("ALL");

  const t: WheelTickerState =
    data.tickers.find((x) => x.symbol === selectedSymbol) || data.tickers[0];

  const allTrades = t.historical_trades || [];
  const filteredTrades = useMemo(() => {
    return allTrades.filter((tr) => {
      if (tradeFilter === "CALL") return tr.type === "CALL";
      if (tradeFilter === "PUT") return tr.type === "PUT";
      if (tradeFilter === "BUY_SHARES") return tr.type === "BUY_SHARES";
      if (tradeFilter === "ASSIGNED") return Boolean(tr.assigned);
      if (tradeFilter === "EXPIRED") return tr.type !== "BUY_SHARES" && !tr.assigned;
      return true;
    });
  }, [allTrades, tradeFilter]);

  const pos = t.positions;
  const dirCash = t.directives?.if_in_cash;
  const dirShares = t.directives?.if_in_shares;
  const isUp = t.day_chg_pct >= 0;
  const sliderPct = regimeSliderPct(t.regime);
  const isCallPaused =
    dirShares?.action === "FLUSH_GUARD" ||
    dirShares?.action === "SURGE_GUARD" ||
    dirShares?.action === "LOWVOL_GUARD" ||
    dirShares?.action === "BLACKOUT";

  // Fallback for Buy & Hold shares/value if an older JSON snapshot is loaded
  const bhShares =
    typeof pos?.stock.bh_shares === "number"
      ? pos.stock.bh_shares
      : t.equity_metrics && t.spot > 0
      ? t.equity_metrics.bh_final / t.spot
      : 0;
  const bhMarketValue =
    typeof pos?.stock.bh_market_value === "number"
      ? pos.stock.bh_market_value
      : t.equity_metrics?.bh_final ?? 0;

  return (
    <div className="space-y-6 pb-12">
      {/* Page Title & Metadata */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-desk-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-desk-text">Adaptive Wheel Desk</h1>
          <p className="mt-1 text-xs text-desk-secondary">
            Real Alpaca Historical Option Bars (2024–2026) · Live Strike Recommendations · Dynamic 0–14 Day Pre-Earnings Blackout
          </p>
        </div>
        <div className="font-mono text-xs text-desk-tertiary">
          Updated: <span className="text-desk-secondary">{data.generated_at_utc}</span> · {data.ticker_count} Tickers
        </div>
      </div>

      {/* 1. Per-Stock Tab Bar (Stock Name Only — No Regime Badges) */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-card border border-desk-border bg-desk-card p-1.5">
        {data.tickers.map((tk) => {
          const active = tk.symbol === t.symbol;
          return (
            <button
              key={tk.symbol}
              type="button"
              onClick={() => {
                setSelectedSymbol(tk.symbol);
                setTradeFilter("ALL");
              }}
              className={`inline-flex items-center rounded-control px-4 py-2 text-xs font-bold transition-all ${
                active
                  ? "bg-desk-accent text-desk-bg shadow-sm"
                  : "text-desk-secondary hover:bg-desk-raised hover:text-desk-text"
              }`}
            >
              {tk.symbol}
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* CARD 1: REGIME SLIDER + STOCK NAME & PRICE + IF IN CASH / SHARES      */}
      {/* ===================================================================== */}
      <section className="rounded-card border border-desk-border bg-desk-card p-5 space-y-5">
        {/* Top Row: Regime Slider on Left, Stock Name + Price + Full Volatility on Right */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          {/* Regime Slider (Matches CC-Scanner Market Regime Card Style) */}
          <div className="min-w-[260px] flex-1 max-w-md space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="uppercase tracking-wider font-semibold text-desk-tertiary">Stock Regime</span>
              <span className="font-mono text-[11px] text-desk-tertiary">Macro Bear → Super Bull</span>
            </div>
            <div className={`text-lg font-bold tracking-tight ${regimeTextColor(t.regime)}`}>
              {t.regime_label}
            </div>
            <div className="relative h-2.5 w-full rounded-full overflow-hidden bg-gradient-to-r from-rose-500 via-amber-400 via-sky-400 to-emerald-400">
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3.5 w-3.5 rounded-full border-2 border-desk-bg bg-white shadow"
                style={{ left: `${sliderPct}%` }}
                title={t.regime_label}
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[10px] text-desk-tertiary pt-0.5">
              <span>Macro Bear</span>
              <span>Correction</span>
              <span>Pullback Bull</span>
              <span>Super Bull</span>
            </div>
          </div>

          {/* Right Side: Stock Name, Earnings Badge, Price & Full Volatility Label */}
          <div className="flex flex-col items-start lg:items-end gap-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-2xl font-bold tracking-tight text-desk-text">
                {t.symbol}
                {t.name ? <span className="text-base font-normal text-desk-secondary"> · {t.name}</span> : null}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold ${
                  t.earnings.in_blackout
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                    : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                }`}
              >
                {t.earnings.in_blackout
                  ? `Pre-Earnings Blackout (${t.earnings.days_to_earnings} Days to Earnings)`
                  : `Earnings Clear · ${t.earnings.next_date} (${t.earnings.days_to_earnings} Days)`}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="font-mono text-2xl font-bold text-desk-text">${t.spot.toFixed(2)}</span>
              <span className={`font-mono text-xs font-semibold ${isUp ? "text-emerald-400" : "text-rose-400"}`}>
                {isUp ? "+" : ""}
                {t.day_chg_pct.toFixed(2)}% today
              </span>
              <span className="font-mono text-xs text-desk-secondary">
                20-Day Historical Volatility: <strong className="text-desk-text">{t.hv20_pct.toFixed(1)}%</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Moving-Average Parameters Strip */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          {Object.entries(t.ma_levels).map(([k, v]) => {
            const above = t.spot > v;
            const diffPct = ((t.spot / v) - 1) * 100;
            return (
              <div key={k} className="rounded-control border border-desk-border bg-desk-bg px-3 py-1.5">
                <span className="text-desk-tertiary mr-1.5">{fmtMaLabel(k)}</span>
                <span className="font-semibold text-desk-text">${v.toFixed(2)}</span>
                <span className={`ml-1.5 text-[11px] ${above ? "text-emerald-400" : "text-rose-400"}`}>
                  ({diffPct >= 0 ? "+" : ""}
                  {diffPct.toFixed(1)}%)
                </span>
              </div>
            );
          })}
        </div>

        {/* Actionable Directives Inside Top Card: IF IN CASH & IF HOLDING SHARES (Tabular) */}
        <div className="grid grid-cols-1 gap-4 border-t border-desk-border/70 pt-4 lg:grid-cols-2">
          {/* IF IN CASH */}
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                If In Cash — Put / Re-Entry Directive
              </span>
              {dirCash?.option && dirCash.action === "SELL_PUT" && (
                <span className="rounded bg-desk-bg px-2 py-0.5 font-mono text-[10px] text-desk-secondary border border-desk-border">
                  {dirCash.option.source}
                </span>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="border-b border-desk-border/70 text-[10px] uppercase text-desk-tertiary">
                  <tr>
                    <th className="py-1.5 pr-3">Current Price</th>
                    <th className="py-1.5 pr-3">Put Strike</th>
                    <th className="py-1.5 pr-3">Expiration</th>
                    <th className="py-1.5 pr-3">Limit Price</th>
                    <th className="py-1.5 text-right">Target Delta</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-2 pr-3 font-semibold text-desk-text">${t.spot.toFixed(2)}</td>
                    <td className="py-2 pr-3 font-bold text-desk-text">
                      {dirCash?.action === "INSTANT_BUY"
                        ? "Buy Shares Immediately"
                        : dirCash?.option
                        ? `$${dirCash.option.strike.toFixed(2)}`
                        : "—"}
                    </td>
                    <td className="py-2 pr-3 text-desk-secondary">
                      {dirCash?.action === "INSTANT_BUY"
                        ? "Spot"
                        : dirCash?.option
                        ? `${dirCash.option.expiry} (${dirCash.option.dte}d)`
                        : "—"}
                    </td>
                    <td className="py-2 pr-3 font-semibold text-emerald-400">
                      {dirCash?.action === "INSTANT_BUY"
                        ? `$${t.spot.toFixed(2)}`
                        : dirCash?.option
                        ? `$${dirCash.option.mid.toFixed(2)}`
                        : "—"}
                    </td>
                    <td className="py-2 text-right font-semibold text-sky-300">
                      {dirCash?.target_delta_label ||
                        (dirCash?.action === "INSTANT_BUY" ? "100% (Spot)" : dirCash?.option ? `${Math.round(dirCash.option.delta * 100)}Δ` : "—")}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* IF HOLDING SHARES */}
          <div
            className={`rounded-lg border p-4 space-y-3 ${
              isCallPaused
                ? "border-amber-500/40 bg-amber-500/10"
                : "border-emerald-500/30 bg-emerald-500/5"
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`text-[11px] font-bold uppercase tracking-wider ${
                  isCallPaused ? "text-amber-300" : "text-emerald-300"
                }`}
              >
                {dirShares?.action === "FLUSH_GUARD"
                  ? "If Holding Shares — Oversold Flush Guard Active"
                  : dirShares?.action === "SURGE_GUARD"
                  ? "If Holding Shares — Surge Guard Active"
                  : dirShares?.action === "LOWVOL_GUARD"
                  ? "If Holding Shares — Low-Volatility Guard Active"
                  : dirShares?.action === "BLACKOUT"
                  ? "If Holding Shares — Pre-Earnings Blackout"
                  : "If Holding Shares — Covered Call Directive"}
              </span>
              {dirShares?.option ? (
                <span className="rounded bg-desk-bg px-2 py-0.5 font-mono text-[10px] text-desk-secondary border border-desk-border">
                  {dirShares.option.source}
                </span>
              ) : isCallPaused ? (
                <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300 border border-amber-500/40">
                  PAUSE 0Δ
                </span>
              ) : null}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="border-b border-desk-border/70 text-[10px] uppercase text-desk-tertiary">
                  <tr>
                    <th className="py-1.5 pr-3">Current Price</th>
                    <th className="py-1.5 pr-3">Call Strike</th>
                    <th className="py-1.5 pr-3">Expiration</th>
                    <th className="py-1.5 pr-3">Limit Price</th>
                    <th className="py-1.5 text-right">Target Delta</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-2 pr-3 font-semibold text-desk-text">${t.spot.toFixed(2)}</td>
                    <td className="py-2 pr-3 font-bold text-desk-text">
                      {dirShares?.action === "SELL_CALL" && dirShares.option
                        ? `$${dirShares.option.strike.toFixed(2)}`
                        : isCallPaused
                        ? "Pause Calls"
                        : "Hold Uncapped"}
                    </td>
                    <td className="py-2 pr-3 text-desk-secondary">
                      {dirShares?.action === "SELL_CALL" && dirShares.option
                        ? `${dirShares.option.expiry} (${dirShares.option.dte}d)`
                        : "—"}
                    </td>
                    <td className="py-2 pr-3 font-semibold text-emerald-400">
                      {dirShares?.action === "SELL_CALL" && dirShares.option
                        ? `$${dirShares.option.mid.toFixed(2)}`
                        : "—"}
                    </td>
                    <td className="py-2 text-right font-semibold text-emerald-300">
                      {dirShares?.target_delta_label ||
                        (dirShares?.action === "SELL_CALL" && dirShares.option
                          ? `${Math.round(dirShares.option.delta * 100)}Δ`
                          : "0Δ")}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* CARD 2: STOCK & OPTION POSITIONS (UNIFIED TABULAR CARD)               */}
      {/* ===================================================================== */}
      {pos && (
        <section className="rounded-card border border-desk-border bg-desk-card p-5 space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-desk-text">
            Current Positions — Stock &amp; Open Option
          </h2>

          {/* Stock vs Buy & Hold Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-desk-border text-[11px] uppercase text-desk-tertiary">
                <tr>
                  <th className="py-2 pr-4">Shares</th>
                  <th className="py-2 pr-4 text-right">Market Value</th>
                  <th className="py-2 pr-4 text-right">Cash Balance</th>
                  <th className="py-2 pr-4 text-right">Buy &amp; Hold Shares</th>
                  <th className="py-2 text-right">Buy &amp; Hold Market Value</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="py-2.5 pr-4 font-bold text-desk-text">
                    {pos.stock.shares.toLocaleString("en-US", { maximumFractionDigits: 2 })} {t.symbol}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-bold text-emerald-400">
                    {fmtUsd(pos.stock.market_value)}
                  </td>
                  <td className="py-2.5 pr-4 text-right text-desk-secondary">
                    {fmtUsd(pos.cash_usd)}
                  </td>
                  <td className="py-2.5 pr-4 text-right text-desk-secondary">
                    {bhShares.toLocaleString("en-US", { maximumFractionDigits: 2 })} {t.symbol}
                  </td>
                  <td className="py-2.5 text-right font-semibold text-desk-text">
                    {fmtUsd(bhMarketValue)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Open Option Position Table (Inside the Same Card) */}
          <div className="border-t border-desk-border/70 pt-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-desk-tertiary mb-2">
              Open Option Position
            </div>
            {pos.option ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="border-b border-desk-border text-[11px] uppercase text-desk-tertiary">
                    <tr>
                      <th className="py-2 pr-4">Contract</th>
                      <th className="py-2 pr-4">OCC Symbol</th>
                      <th className="py-2 pr-4">Expiration</th>
                      <th className="py-2 pr-4 text-right">Sold Price</th>
                      <th className="py-2 pr-4 text-right">Mark Price</th>
                      <th className="py-2 text-right">Option Unrealized P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-2.5 pr-4 font-bold text-desk-text">
                        -{pos.option.contracts}x ${pos.option.strike.toFixed(2)} {pos.option.type}
                      </td>
                      <td className="py-2.5 pr-4 text-desk-secondary">{pos.option.occ}</td>
                      <td className="py-2.5 pr-4 text-desk-secondary">{pos.option.expiry}</td>
                      <td className="py-2.5 pr-4 text-right text-desk-text">${pos.option.entry_px.toFixed(2)}</td>
                      <td className="py-2.5 pr-4 text-right text-desk-secondary">${pos.option.mark_px.toFixed(2)}</td>
                      <td
                        className={`py-2.5 text-right font-bold ${
                          pos.option.pnl_usd >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {fmtUsd(pos.option.pnl_usd, true)} ({pos.option.pnl_pct >= 0 ? "+" : ""}
                        {pos.option.pnl_pct.toFixed(1)}%)
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-desk-secondary py-1">
                No open short option right now (holding shares uncapped or awaiting next roll window).
              </p>
            )}
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* CARD 3: RECENT TRANSACTIONS (LATEST 10) + CURRENT EQUITY COLUMN       */}
      {/* ===================================================================== */}
      <section className="rounded-card border border-desk-border bg-desk-card overflow-hidden">
        <div className="border-b border-desk-border bg-desk-raised/60 px-5 py-3.5 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-desk-text">
              Recent Transactions (Latest 10)
            </h2>
            <p className="text-xs text-desk-secondary mt-0.5">Most recent completed option cycles on {t.symbol}</p>
          </div>
          <span className="font-mono text-xs text-desk-tertiary">{(t.recent_transactions || []).length} shown</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-desk-border bg-desk-bg/60 text-[11px] uppercase text-desk-tertiary">
              <tr>
                <th className="px-4 py-2.5">Entry</th>
                <th className="px-4 py-2.5">Expiry</th>
                <th className="px-4 py-2.5">Leg</th>
                <th className="px-4 py-2.5">Regime</th>
                <th className="px-4 py-2.5 text-right">Strike</th>
                <th className="px-4 py-2.5 text-right">Real Price</th>
                <th className="px-4 py-2.5 text-right">Exit Spot</th>
                <th className="px-4 py-2.5">Outcome</th>
                <th className="px-4 py-2.5 text-right">Credit / Debit</th>
                <th className="px-4 py-2.5 text-right">Current Equity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-desk-border/60 font-mono">
              {(t.recent_transactions || []).map((tr, i) => (
                <tr key={`${tr.occ}-${i}`} className="hover:bg-desk-raised/30">
                  <td className="px-4 py-2 text-desk-secondary">{tr.entry_date}</td>
                  <td className="px-4 py-2 text-desk-secondary">{tr.expiry}</td>
                  <td className="px-4 py-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        tr.type === "BUY_SHARES"
                          ? "bg-violet-500/20 text-violet-300"
                          : tr.type === "CALL"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-sky-500/15 text-sky-300"
                      }`}
                    >
                      {tr.type === "BUY_SHARES" ? "BUY SHARES" : `${tr.type} ${tr.delta_target}Δ`}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-desk-tertiary">R{tr.regime}</td>
                  <td className="px-4 py-2 text-right text-desk-text">
                    {tr.type === "BUY_SHARES" ? `${tr.contracts.toLocaleString()} sh` : `$${tr.strike.toFixed(2)}`}
                  </td>
                  <td className="px-4 py-2 text-right text-desk-text">${tr.entry_px.toFixed(2)}</td>
                  <td className="px-4 py-2 text-right text-desk-secondary">
                    {tr.type === "BUY_SHARES" ? "—" : typeof tr.exit_spot === "number" ? `$${tr.exit_spot.toFixed(2)}` : "—"}
                  </td>
                  <td className="px-4 py-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        tr.type === "BUY_SHARES"
                          ? "bg-violet-500/15 text-violet-300"
                          : tr.assigned
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-emerald-500/10 text-emerald-300"
                      }`}
                    >
                      {tr.outcome || (tr.assigned ? "ASSIGNED" : "EXPIRED OTM")}
                    </span>
                  </td>
                  <td
                    className={`px-4 py-2 text-right font-semibold ${
                      (tr.cash_flow_usd ?? tr.prem_usd ?? 0) >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {fmtUsd(tr.cash_flow_usd ?? tr.prem_usd ?? 0, true)}
                  </td>
                  <td className="px-4 py-2 text-right font-semibold text-desk-text">
                    {typeof tr.equity_after_usd === "number" ? fmtUsd(tr.equity_after_usd) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* CARD 4: EQUITY CURVE WITH INTERACTIVE DATE-RANGE SLIDER               */}
      {/* ===================================================================== */}
      {t.equity_curve && t.equity_metrics && (
        <WheelEquityChart symbol={t.symbol} curve={t.equity_curve} metrics={t.equity_metrics} />
      )}

      {/* ===================================================================== */}
      {/* CARD 5: HISTORICAL TRADES + CURRENT EQUITY COLUMN                     */}
      {/* ===================================================================== */}
      <section className="rounded-card border border-desk-border bg-desk-card overflow-hidden">
        <div className="border-b border-desk-border bg-desk-raised/60 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-desk-text">
              Historical Trades — Real Alpaca Option Bars (2024–2026)
            </h2>
            <p className="text-xs text-desk-secondary mt-0.5">
              Matched{" "}
              <strong className="font-mono text-emerald-400">
                {pos?.alpaca_matched ?? 0}/{pos?.total_closed_trades ?? allTrades.length}
              </strong>{" "}
              real OCC option contracts directly from Alpaca Historical Data API
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(["ALL", "CALL", "PUT", "BUY_SHARES", "ASSIGNED", "EXPIRED"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setTradeFilter(f)}
                className={`rounded-control px-2.5 py-1 text-[11px] font-semibold border transition-colors ${
                  tradeFilter === f
                    ? "border-desk-accent bg-desk-accent/15 text-desk-accent"
                    : "border-desk-border bg-desk-bg text-desk-secondary hover:text-desk-text"
                }`}
              >
                {f === "ALL" ? `All (${allTrades.length})` : f === "BUY_SHARES" ? "BUY SHARES" : f}
              </button>
            ))}
          </div>
        </div>
        <div className="max-h-[460px] overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 border-b border-desk-border bg-desk-bg text-[11px] uppercase text-desk-tertiary">
              <tr>
                <th className="px-4 py-2.5">Entry</th>
                <th className="px-4 py-2.5">OCC Contract</th>
                <th className="px-4 py-2.5">Leg</th>
                <th className="px-4 py-2.5">Regime</th>
                <th className="px-4 py-2.5 text-right">Entry Spot</th>
                <th className="px-4 py-2.5 text-right">Strike</th>
                <th className="px-4 py-2.5 text-right">Real Price</th>
                <th className="px-4 py-2.5 text-right">BS Price</th>
                <th className="px-4 py-2.5 text-right">Exit Spot</th>
                <th className="px-4 py-2.5">Outcome</th>
                <th className="px-4 py-2.5 text-right">Credit / Debit</th>
                <th className="px-4 py-2.5">Feed</th>
                <th className="px-4 py-2.5 text-right">Current Equity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-desk-border/60 font-mono">
              {filteredTrades.map((tr, i) => (
                <tr key={`${tr.occ}-${tr.entry_date}-${i}`} className="hover:bg-desk-raised/30">
                  <td className="px-4 py-2 text-desk-secondary whitespace-nowrap">{tr.entry_date}</td>
                  <td className="px-4 py-2 text-[11px] text-desk-tertiary whitespace-nowrap">{tr.occ}</td>
                  <td className="px-4 py-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        tr.type === "BUY_SHARES"
                          ? "bg-violet-500/20 text-violet-300"
                          : tr.type === "CALL"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-sky-500/15 text-sky-300"
                      }`}
                    >
                      {tr.type === "BUY_SHARES" ? "BUY SHARES" : `${tr.type} ${tr.delta_target}Δ`}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-desk-tertiary">R{tr.regime}</td>
                  <td className="px-4 py-2 text-right text-desk-secondary">${tr.entry_spot.toFixed(2)}</td>
                  <td className="px-4 py-2 text-right text-desk-text">
                    {tr.type === "BUY_SHARES" ? `${tr.contracts.toLocaleString()} sh` : `$${tr.strike.toFixed(2)}`}
                  </td>
                  <td className="px-4 py-2 text-right font-semibold text-desk-text">${tr.entry_px.toFixed(2)}</td>
                  <td className="px-4 py-2 text-right text-desk-tertiary">
                    {tr.type === "BUY_SHARES" ? "—" : `$${tr.bs_px.toFixed(2)}`}
                  </td>
                  <td className="px-4 py-2 text-right text-desk-secondary">
                    {tr.type === "BUY_SHARES" ? "—" : typeof tr.exit_spot === "number" ? `$${tr.exit_spot.toFixed(2)}` : "—"}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        tr.type === "BUY_SHARES"
                          ? "bg-violet-500/15 text-violet-300"
                          : tr.assigned
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-emerald-500/10 text-emerald-300"
                      }`}
                    >
                      {tr.outcome}
                    </span>
                  </td>
                  <td
                    className={`px-4 py-2 text-right font-semibold ${
                      (tr.cash_flow_usd ?? tr.prem_usd ?? 0) >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {fmtUsd(tr.cash_flow_usd ?? tr.prem_usd ?? 0, true)}
                  </td>
                  <td className="px-4 py-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        tr.source === "ALPACA"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : tr.source === "SPOT"
                          ? "bg-violet-500/15 text-violet-300"
                          : "bg-desk-raised text-desk-tertiary"
                      }`}
                    >
                      {tr.source}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right font-semibold text-desk-text">
                    {typeof tr.equity_after_usd === "number" ? fmtUsd(tr.equity_after_usd) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* CARD 6 (LAST CARD): STRATEGY RULES (CLEAN TABLE ONLY)                 */}
      {/* ===================================================================== */}
      {t.rules && (
        <section className="rounded-card border border-desk-border bg-desk-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-desk-border/70 pb-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-desk-text">
              {t.symbol} Strategy Rules ({t.ma_engine})
            </h2>
            <a
              href={`https://github.com/amitra123456/wheel-strategy/blob/main/${t.manual_path}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-control border border-desk-border bg-desk-bg px-3 py-1.5 text-xs font-semibold text-sky-400 hover:border-sky-400 transition-colors"
            >
              Full Strategy Manual ↗
            </a>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-desk-border text-[11px] uppercase text-desk-tertiary">
                <tr>
                  <th className="py-2 pr-4">Regime</th>
                  <th className="py-2 pr-4">Qualifying Condition</th>
                  <th className="py-2 pr-4">Covered Call Rule</th>
                  <th className="py-2">Cash Re-Entry Rule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-desk-border/60">
                {t.rules.regime_table.map((row) => (
                  <tr key={row.regime}>
                    <td className="py-2.5 pr-4 font-semibold text-desk-text">{row.regime}</td>
                    <td className="py-2.5 pr-4 font-mono text-desk-secondary">{row.condition}</td>
                    <td className="py-2.5 pr-4 font-mono text-emerald-300">{row.call_delta}</td>
                    <td className="py-2.5 font-mono text-sky-300">{row.cash_action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* CARD 7: KEY METRICS EXPLAINED (HV20 & 5-DAY RETURN — 3-COLUMN TABLE)  */}
      {/* ===================================================================== */}
      <section className="rounded-card border border-desk-border bg-desk-card p-5 space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-desk-text">
          Key Guard Metrics Explained
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-desk-border text-[11px] uppercase text-desk-tertiary">
              <tr>
                <th className="py-2 pr-4">Metric</th>
                <th className="py-2 pr-4">What It Means</th>
                <th className="py-2">Why It Is Important</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-desk-border/60">
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-desk-text whitespace-nowrap">
                  20-Day Historical Volatility (HV20)
                </td>
                <td className="py-2.5 pr-4 text-desk-secondary">
                  Measures how much the stock has actually moved day-to-day over the past 20 trading days (~1 month), expressed as an annualized percentage.
                </td>
                <td className="py-2.5 text-desk-secondary">
                  When volatility compresses too low (e.g. below 20% on GOOG/AMZN or 15% on JPM), option premiums shrink and call strikes sit too close to the stock price — pausing calls avoids getting assigned for pennies right before volatility expands.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-desk-text whitespace-nowrap">
                  5-Day Return (5D Ret)
                </td>
                <td className="py-2.5 pr-4 text-desk-secondary">
                  The stock&apos;s percentage price change over the past 5 trading days (~1 calendar week): (Today&apos;s Close / Close 5 Days Ago − 1) × 100%.
                </td>
                <td className="py-2.5 text-desk-secondary">
                  Detects sudden short-term extremes: pauses calls during sharp selloffs (Oversold Flush Guard, e.g. ≤ -5% or -6%) so you don&apos;t sell calls at a panic bottom, and pauses R3 calls on sharp rebounds (Surge Guard, ≥ +3% on GOOG) so you don&apos;t cap a V-bottom breakout.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
