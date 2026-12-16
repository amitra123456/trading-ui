"use client";

import React, { useMemo, useState } from "react";
import { WheelDashboardState, WheelTickerState } from "@/lib/wheel-data";
import { WheelEquityChart } from "@/components/WheelEquityChart";

function regimeBadgeClasses(regime: number): string {
  switch (regime) {
    case 1:
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    case 2:
      return "bg-sky-500/15 text-sky-300 border-sky-500/30";
    case 3:
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    default:
      return "bg-rose-500/15 text-rose-300 border-rose-500/30";
  }
}

function fmtUsd(v: number, signed = false): string {
  const abs = Math.abs(v);
  const str = `$${abs.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  if (!signed) return v < 0 ? `-${str}` : str;
  return v >= 0 ? `+${str}` : `-${str}`;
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

  return (
    <div className="space-y-6 pb-12">
      {/* Page Title & Metadata */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-desk-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-desk-text">Adaptive Wheel Desk</h1>
          <p className="mt-1 text-xs text-desk-secondary">
            100% Real Alpaca Historical Option Bars (2024–2026) · Live Strike Recommendations · Dynamic 0–14d Pre-Earnings Blackout
          </p>
        </div>
        <div className="font-mono text-xs text-desk-tertiary">
          Updated: <span className="text-desk-secondary">{data.generated_at_utc}</span> · {data.ticker_count} Tickers
        </div>
      </div>

      {/* Per-Stock Tab Bar */}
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
              className={`inline-flex items-center gap-2 rounded-control px-4 py-2 text-xs font-bold transition-all ${
                active
                  ? "bg-desk-accent text-desk-bg shadow-sm"
                  : "text-desk-secondary hover:bg-desk-raised hover:text-desk-text"
              }`}
            >
              <span>{tk.symbol}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                  active ? "bg-desk-bg/20 text-desk-bg" : "bg-desk-raised text-desk-secondary"
                }`}
              >
                R{tk.regime}
              </span>
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* CARD 1 (TOP CARD): REGIME + PARAMETERS + IF IN CASH / IF IN SHARES   */}
      {/* ===================================================================== */}
      <section className="rounded-card border border-desk-border bg-desk-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-2xl font-bold tracking-tight text-desk-text">
                {t.symbol} {t.name ? <span className="text-base font-normal text-desk-secondary">· {t.name}</span> : null}
              </span>
              <span className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${regimeBadgeClasses(t.regime)}`}>
                {t.regime_label}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold ${
                  t.earnings.in_blackout
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                    : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                }`}
              >
                {t.earnings.in_blackout
                  ? `⏸️ Blackout (T-${t.earnings.days_to_earnings}d)`
                  : `Earnings Clear · ${t.earnings.next_date} (T-${t.earnings.days_to_earnings}d)`}
              </span>
            </div>
            <p className="text-xs text-desk-secondary">
              {t.sector} · Engine: <span className="font-mono text-desk-text">{t.ma_engine}</span> · Cadence:{" "}
              <span className="text-desk-text">{t.active_tranche}</span>
            </p>
            {t.regime_reason && (
              <p className="font-mono text-xs text-sky-300">
                Qualifying Condition: {t.regime_reason}
              </p>
            )}
          </div>

          <div className="text-right">
            <div className="font-mono text-2xl font-bold text-desk-text">${t.spot.toFixed(2)}</div>
            <div className={`font-mono text-xs font-semibold ${isUp ? "text-emerald-400" : "text-rose-400"}`}>
              {isUp ? "+" : ""}
              {t.day_chg_pct.toFixed(2)}% today · HV20 {t.hv20_pct.toFixed(1)}%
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
                <span className="text-desk-tertiary mr-1.5">{k}</span>
                <span className="font-semibold text-desk-text">${v.toFixed(2)}</span>
                <span className={`ml-1.5 text-[11px] ${above ? "text-emerald-400" : "text-rose-400"}`}>
                  ({diffPct >= 0 ? "+" : ""}
                  {diffPct.toFixed(1)}%)
                </span>
              </div>
            );
          })}
        </div>

        {/* Actionable Directives Inside Top Card: IF IN CASH vs IF IN SHARES */}
        <div className="grid grid-cols-1 gap-4 border-t border-desk-border/70 pt-4 md:grid-cols-2">
          {/* IF IN CASH */}
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                💵 If In Cash — Put / Re-Entry Directive
              </span>
              {dirCash?.option && (
                <span className="rounded bg-desk-bg px-2 py-0.5 font-mono text-[10px] text-desk-secondary border border-desk-border">
                  {dirCash.option.source}
                </span>
              )}
            </div>
            <div className="font-mono text-sm font-bold text-desk-text">
              {dirCash?.headline || t.cash_reentry_rule}
            </div>
            <p className="text-xs text-desk-secondary">{dirCash?.detail || t.cash_reentry_rule}</p>
            {dirCash?.option && dirCash.action === "SELL_PUT" && (
              <div className="flex flex-wrap gap-3 pt-1 font-mono text-[11px] text-desk-secondary">
                <span>Strike: <strong className="text-desk-text">${dirCash.option.strike.toFixed(2)}</strong></span>
                <span>Exp: <strong className="text-desk-text">{dirCash.option.expiry}</strong> ({dirCash.option.dte}d)</span>
                <span>Bid/Ask: <strong className="text-desk-text">${dirCash.option.bid.toFixed(2)} / ${dirCash.option.ask.toFixed(2)}</strong></span>
                <span>Delta: <strong className="text-desk-text">{dirCash.option.delta.toFixed(2)}</strong></span>
                <span>Ann Yield: <strong className="text-emerald-400">{dirCash.option.ann_yield_pct.toFixed(1)}%</strong></span>
              </div>
            )}
          </div>

          {/* IF IN SHARES */}
          <div
            className={`rounded-lg border p-4 space-y-2 ${
              dirShares?.action === "FLUSH_GUARD" ||
              dirShares?.action === "SURGE_GUARD" ||
              dirShares?.action === "LOWVOL_GUARD" ||
              dirShares?.action === "BLACKOUT"
                ? "border-amber-500/40 bg-amber-500/10"
                : "border-emerald-500/30 bg-emerald-500/5"
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`text-[11px] font-bold uppercase tracking-wider ${
                  dirShares?.action === "FLUSH_GUARD" ||
                  dirShares?.action === "SURGE_GUARD" ||
                  dirShares?.action === "LOWVOL_GUARD" ||
                  dirShares?.action === "BLACKOUT"
                    ? "text-amber-300"
                    : "text-emerald-300"
                }`}
              >
                {dirShares?.action === "FLUSH_GUARD"
                  ? "🛡️ If Holding Shares — Oversold Flush Guard Active"
                  : dirShares?.action === "SURGE_GUARD"
                  ? "🚀 If Holding Shares — R3 Surge Guard Active"
                  : dirShares?.action === "LOWVOL_GUARD"
                  ? "📉 If Holding Shares — R1 Low-Vol Compression Guard Active"
                  : dirShares?.action === "BLACKOUT"
                  ? "⏸️ If Holding Shares — Pre-Earnings Blackout"
                  : "📈 If Holding Shares — Covered Call Directive"}
              </span>
              {dirShares?.option ? (
                <span className="rounded bg-desk-bg px-2 py-0.5 font-mono text-[10px] text-desk-secondary border border-desk-border">
                  {dirShares.option.source}
                </span>
              ) : dirShares?.action === "FLUSH_GUARD" ||
                dirShares?.action === "SURGE_GUARD" ||
                dirShares?.action === "LOWVOL_GUARD" ? (
                <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300 border border-amber-500/40">
                  PAUSE 0Δ
                </span>
              ) : null}
            </div>
            <div className="font-mono text-sm font-bold text-desk-text">
              {dirShares?.headline || t.active_call_label}
            </div>
            <p className="text-xs text-desk-secondary">{dirShares?.detail || t.cadence}</p>
            {dirShares?.option && dirShares.action === "SELL_CALL" && (
              <div className="flex flex-wrap gap-3 pt-1 font-mono text-[11px] text-desk-secondary">
                <span>Strike: <strong className="text-desk-text">${dirShares.option.strike.toFixed(2)}</strong></span>
                <span>Exp: <strong className="text-desk-text">{dirShares.option.expiry}</strong> ({dirShares.option.dte}d)</span>
                <span>Bid/Ask: <strong className="text-desk-text">${dirShares.option.bid.toFixed(2)} / ${dirShares.option.ask.toFixed(2)}</strong></span>
                <span>Delta: <strong className="text-desk-text">{dirShares.option.delta.toFixed(2)}</strong></span>
                <span>Ann Yield: <strong className="text-emerald-400">{dirShares.option.ann_yield_pct.toFixed(1)}%</strong></span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* CARD 2: CURRENT POSITIONS (STOCK & OPTIONS + PROFIT/LOSS FOR EACH)    */}
      {/* ===================================================================== */}
      {pos && (
        <section className="rounded-card border border-desk-border bg-desk-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-desk-text">
                💼 Current Positions — Stock &amp; Open Option
              </h2>
              <p className="text-xs text-desk-secondary mt-0.5">
                Tracked on $250K Real Alpaca Wheel Ledger · State: <strong className="text-desk-text">{pos.state}</strong> · Total Premium Collected:{" "}
                <strong className="font-mono text-emerald-400">{fmtUsd(pos.total_premium_collected)}</strong>
              </p>
            </div>
            <div className="text-right font-mono">
              <div className="text-sm font-bold text-desk-text">Total Equity: {fmtUsd(pos.total_equity)}</div>
              <div className={`text-xs font-semibold ${pos.total_pnl_usd >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                {fmtUsd(pos.total_pnl_usd, true)} ({pos.total_pnl_pct >= 0 ? "+" : ""}
                {pos.total_pnl_pct.toFixed(1)}%)
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Stock Position */}
            <div className="rounded-lg border border-desk-border bg-desk-bg/60 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-desk-secondary">Stock Position</span>
                <span className="font-mono text-xs text-desk-tertiary">Cash: {fmtUsd(pos.cash_usd)}</span>
              </div>
              {pos.stock.shares > 0 ? (
                <div className="grid grid-cols-2 gap-3 font-mono text-xs pt-1">
                  <div>
                    <span className="text-[10px] uppercase text-desk-tertiary block">Shares Held</span>
                    <span className="text-sm font-bold text-desk-text">{pos.stock.shares.toLocaleString()} {t.symbol}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-desk-tertiary block">Market Value</span>
                    <span className="text-sm font-bold text-desk-text">{fmtUsd(pos.stock.market_value)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-desk-tertiary block">Avg Cost / Spot</span>
                    <span className="text-desk-secondary">${pos.stock.avg_cost.toFixed(2)} → ${pos.stock.spot.toFixed(2)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-desk-tertiary block">Stock Unrealized P&amp;L</span>
                    <span className={`font-bold ${pos.stock.pnl_usd >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                      {fmtUsd(pos.stock.pnl_usd, true)} ({pos.stock.pnl_pct >= 0 ? "+" : ""}
                      {pos.stock.pnl_pct.toFixed(1)}%)
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-desk-secondary py-2">
                  Currently in <strong>CASH ({fmtUsd(pos.cash_usd)})</strong> awaiting Put assignment / re-entry.
                </p>
              )}
            </div>

            {/* Open Option Position */}
            <div className="rounded-lg border border-desk-border bg-desk-bg/60 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-desk-secondary">Open Option Leg</span>
                {pos.option && (
                  <span className="rounded bg-desk-raised px-2 py-0.5 font-mono text-[10px] text-desk-secondary">
                    {pos.option.occ}
                  </span>
                )}
              </div>
              {pos.option ? (
                <div className="grid grid-cols-2 gap-3 font-mono text-xs pt-1">
                  <div>
                    <span className="text-[10px] uppercase text-desk-tertiary block">Contract</span>
                    <span className="text-sm font-bold text-desk-text">
                      -{pos.option.contracts}x ${pos.option.strike.toFixed(2)} {pos.option.type}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-desk-tertiary block">Expiry / Opened</span>
                    <span className="text-desk-secondary">{pos.option.expiry} ({pos.option.entry_date})</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-desk-tertiary block">Sold Mid → Mark</span>
                    <span className="text-desk-secondary">
                      ${pos.option.entry_px.toFixed(2)} → ${pos.option.mark_px.toFixed(2)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-desk-tertiary block">Option Unrealized P&amp;L</span>
                    <span className={`font-bold ${pos.option.pnl_usd >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                      {fmtUsd(pos.option.pnl_usd, true)} ({pos.option.pnl_pct >= 0 ? "+" : ""}
                      {pos.option.pnl_pct.toFixed(1)}%)
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-desk-secondary py-2">
                  No open short option right now (holding shares uncapped or awaiting next roll window).
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* CARD 3: RECENT TRANSACTIONS (LAST 10 REAL ALPACA TRADES)              */}
      {/* ===================================================================== */}
      <section className="rounded-card border border-desk-border bg-desk-card overflow-hidden">
        <div className="border-b border-desk-border bg-desk-raised/60 px-5 py-3.5 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-desk-text">
              🧾 Recent Transactions (Latest 10)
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
                <th className="px-4 py-2.5 text-right">Real Px</th>
                <th className="px-4 py-2.5 text-right">Exit Spot</th>
                <th className="px-4 py-2.5">Outcome</th>
                <th className="px-4 py-2.5 text-right">Credit / Debit</th>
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
      {/* CARD 5: HISTORICAL TRADES (100% REAL ALPACA OPTION BARS LEDGER)       */}
      {/* ===================================================================== */}
      <section className="rounded-card border border-desk-border bg-desk-card overflow-hidden">
        <div className="border-b border-desk-border bg-desk-raised/60 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-desk-text">
              📚 Historical Trades — 100% Real Alpaca Option Bars (2024–2026)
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
                <th className="px-4 py-2.5 text-right">Real Px</th>
                <th className="px-4 py-2.5 text-right">BS Px</th>
                <th className="px-4 py-2.5 text-right">Exit Spot</th>
                <th className="px-4 py-2.5">Outcome</th>
                <th className="px-4 py-2.5 text-right">Credit / Debit</th>
                <th className="px-4 py-2.5">Feed</th>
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* CARD 6 (LAST CARD): STRATEGY RULES                                    */}
      {/* ===================================================================== */}
      {t.rules && (
        <section className="rounded-card border border-desk-border bg-desk-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-desk-border/70 pb-3">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-desk-text">
                📘 {t.symbol} Strategy Rules ({t.ma_engine})
              </h2>
              <p className="text-xs text-desk-secondary mt-1">{t.rules.thesis}</p>
            </div>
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

          <div className="grid grid-cols-1 gap-3 border-t border-desk-border/70 pt-3 text-xs md:grid-cols-3">
            <div className="rounded-control border border-desk-border bg-desk-bg/60 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-desk-tertiary">Cadence / Sizing</div>
              <p className="mt-1 text-desk-secondary">{t.cadence}</p>
            </div>
            <div className="rounded-control border border-desk-border bg-desk-bg/60 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-desk-tertiary">Pre-Earnings Blackout</div>
              <p className="mt-1 text-desk-secondary">{t.rules.blackout}</p>
            </div>
            <div className="rounded-control border border-desk-border bg-desk-bg/60 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-desk-tertiary">Execution &amp; Compounding</div>
              <p className="mt-1 text-desk-secondary">{t.rules.execution}</p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export default WheelDeskClient;
