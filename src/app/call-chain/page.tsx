"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  RefreshCw,
  Target,
  Shield,
  ArrowUpRight,
  Search,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from "lucide-react";

interface CallQuote {
  occ: string;
  strike: number;
  expiry: string;
  dte: number;
  bid: number;
  ask: number;
  mid: number;
  delta: number | null;
  iv_pct: number | null;
  ann_yield_pct: number;
}

interface CallChainRow {
  ticker: string;
  spot: number;
  is_held: boolean;
  net_basis: number | null;
  expiry: string;
  dte: number;
  delta_10: CallQuote | null;
  delta_20: CallQuote | null;
  delta_30: CallQuote | null;
  roll_expiry: string | null;
  roll_dte: number | null;
  roll_10: CallQuote | null;
}

interface CallChainPayload {
  as_of_et: string;
  source: string;
  count: number;
  rows: CallChainRow[];
}

function DeltaCell({ q, spot, highlight = false }: { q: CallQuote | null; spot: number; highlight?: boolean }) {
  if (!q) {
    return <td className="py-3 px-3 text-center text-desk-tertiary font-mono text-xs">—</td>;
  }
  const otmPct = spot > 0 ? ((q.strike - spot) / spot) * 100 : 0;
  return (
    <td
      className={`py-3 px-3 text-center font-mono text-xs ${
        highlight ? "bg-emerald-500/[0.06] border-x border-emerald-500/20" : ""
      }`}
    >
      <div className="font-bold text-desk-text text-sm">${q.strike.toFixed(2)}C</div>
      <div className="text-[11px] text-emerald-300 font-semibold mt-0.5">
        Bid ${q.bid.toFixed(2)} <span className="text-desk-tertiary">/ Ask ${q.ask.toFixed(2)}</span>
      </div>
      <div className="text-[10px] text-desk-secondary mt-0.5">
        Mid ${q.mid.toFixed(2)} · Δ {q.delta !== null ? q.delta.toFixed(2) : "—"} · +{otmPct.toFixed(1)}% OTM
      </div>
      <div className="text-[10px] text-sky-300 mt-0.5">
        {q.ann_yield_pct.toFixed(1)}% ann.{q.iv_pct ? ` · IV ${q.iv_pct.toFixed(0)}%` : ""}
      </div>
    </td>
  );
}

export default function TwoWeekCallsPage() {
  const [data, setData] = useState<CallChainPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [heldOnly, setHeldOnly] = useState(false);

  useEffect(() => {
    fetch("/api/call-chain", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  const filteredRows = useMemo(() => {
    if (!data?.rows) return [];
    const q = search.trim().toUpperCase();
    return data.rows.filter((r) => {
      if (heldOnly && !r.is_held) return false;
      if (q && !r.ticker.toUpperCase().includes(q)) return false;
      return true;
    });
  }, [data, search, heldOnly]);

  return (
    <div className="space-y-8 pb-12">
      {/* HEADER */}
      <section className="rounded-xl border border-desk-border bg-desk-card p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-300">
              <Clock className="w-3.5 h-3.5" />
              <span>Live Alpaca Call Chains · Nearest ~2-Week Expiration (7–21 DTE)</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-desk-text">
              2-Week Covered Call Execution &amp; Rolling Desk
            </h1>
            <p className="text-sm text-desk-secondary leading-relaxed">
              Exact live strikes, expirations, and bid/ask/mid prices for <strong className="text-emerald-300">10Δ</strong>,{" "}
              <strong className="text-desk-text">20Δ</strong>, and <strong className="text-desk-text">30Δ</strong> calls,
              paired with step-by-step mechanical directions for selling and rolling nearest 2-week 10-delta calls.
            </p>
          </div>
          {data?.as_of_et && (
            <div className="rounded-lg border border-desk-border bg-desk-raised px-4 py-2.5 text-xs font-mono shrink-0">
              <div className="text-[10px] uppercase tracking-wider text-desk-tertiary">Chain Snapshot</div>
              <div className="font-semibold text-desk-text mt-0.5">{data.as_of_et.slice(0, 16).replace("T", " ")} ET</div>
              <div className="text-[10px] text-emerald-400 mt-0.5">{data.count} tickers · {data.source}</div>
            </div>
          )}
        </div>
      </section>

      {/* STEP-BY-STEP DIRECTIONS FOR SELLING & ROLLING NEAREST 2-WEEK 10 DELTA CALLS */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-xl border border-emerald-500/30 bg-desk-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-emerald-300 flex items-center gap-2">
              <Target className="w-4 h-4" /> Step 1 · Selling the 2-Week 10Δ Call
            </h2>
            <span className="font-mono text-[10px] rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">OPEN</span>
          </div>
          <ul className="space-y-2 text-xs text-desk-secondary list-disc pl-4 leading-relaxed">
            <li>
              <strong className="text-desk-text">Expiration:</strong> Pick the nearest Friday expiration{" "}
              <strong className="text-desk-text">10–17 DTE</strong> (closest to 2 weeks).
            </li>
            <li>
              <strong className="text-desk-text">Strike:</strong> Select the <strong className="text-emerald-300">0.10Δ</strong>{" "}
              call from the table below. Verify <strong className="text-desk-text">Strike ≥ Net Cost Basis</strong> so you
              never lock in a loss if called away.
            </li>
            <li>
              <strong className="text-desk-text">Order Price:</strong> Place a <strong className="text-desk-text">Limit Sell-to-Open</strong>{" "}
              at <strong>Mid</strong> (or <code>Bid + 25% of spread</code>). Never sell at market.
            </li>
            <li>
              <strong className="text-desk-text">Profit Target:</strong> Immediately set a GTC Buy-to-Close limit at{" "}
              <strong className="text-desk-text">50% of credit</strong> (or let expire worthless if far OTM on Friday).
            </li>
          </ul>
        </div>

        <div className="rounded-xl border border-sky-500/30 bg-desk-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-sky-300 flex items-center gap-2">
              <RefreshCw className="w-4 h-4" /> Step 2 · Rolling Up &amp; Out (+2 Weeks)
            </h2>
            <span className="font-mono text-[10px] rounded bg-sky-500/15 px-2 py-0.5 text-sky-300">DEFEND</span>
          </div>
          <ul className="space-y-2 text-xs text-desk-secondary list-disc pl-4 leading-relaxed">
            <li>
              <strong className="text-desk-text">Trigger:</strong> Roll as soon as the stock rallies to within{" "}
              <strong className="text-desk-text">2% of your short call strike</strong> (or delta reaches{" "}
              <code>0.35–0.40Δ</code>). Do not wait until it is deep ITM.
            </li>
            <li>
              <strong className="text-desk-text">Target Expiration:</strong> Roll out <strong className="text-desk-text">+14 days</strong>{" "}
              to the next 2-week cycle (shown in the <em>Next Roll (10Δ)</em> column below).
            </li>
            <li>
              <strong className="text-desk-text">Target Strike:</strong> Roll <strong className="text-desk-text">up 1–2 strikes</strong>{" "}
              (back toward ~0.10–0.20Δ) as a single vertical/calendar spread order.
            </li>
            <li>
              <strong className="text-desk-text">Credit / Debit Rule:</strong> Target a <strong className="text-emerald-300">net credit</strong>{" "}
              (or ≤ <strong>$0.50 max debit</strong> in Taxable accounts to protect low-basis shares from capital gains).
            </li>
          </ul>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-desk-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-amber-300 flex items-center gap-2">
              <Shield className="w-4 h-4" /> Step 3 · Expiration &amp; Decision Rule
            </h2>
            <span className="font-mono text-[10px] rounded bg-amber-500/15 px-2 py-0.5 text-amber-300">TRIAGE</span>
          </div>
          <ul className="space-y-2 text-xs text-desk-secondary list-disc pl-4 leading-relaxed">
            <li>
              <strong className="text-desk-text">Taxable (Keep Shares):</strong> If still ITM at{" "}
              <strong className="text-desk-text">2 DTE</strong> and cannot roll within the $0.50 debit cap,{" "}
              <strong className="text-desk-text">Buy-to-Close</strong> the call to prevent taxable call-away, then wait 5 days.
            </li>
            <li>
              <strong className="text-desk-text">IRA (0% Tax):</strong> If called away above Net Basis, accept the gain
              cleanly and recycle cash into shares or the next CSP.
            </li>
            <li>
              <strong className="text-desk-text">Backtest Caution:</strong> Our 2-year walk-forward study showed selling
              10Δ calls continuously in strong <em>Bull</em> breakouts or <em>Bear</em> bottoms caps big rebounds—use the{" "}
              <strong>Covered Calls</strong> tab to check regime rules.
            </li>
          </ul>
        </div>
      </section>

      {/* LIVE 10Δ / 20Δ / 30Δ CALL CHAIN TABLE */}
      <section className="rounded-xl border border-desk-border bg-desk-card overflow-hidden shadow-sm">
        <div className="p-4 border-b border-desk-border bg-desk-raised/60 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-desk-text uppercase tracking-wider flex items-center gap-2">
              <ArrowUpRight className="w-4 h-4 text-emerald-400" />
              Live Nearest 2-Week Call Quotes (10Δ · 20Δ · 30Δ)
            </h2>
            <p className="text-xs text-desk-secondary mt-0.5">
              100% live Alpaca option bids, asks, mids, and deltas — zero Black-Scholes estimates.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-desk-tertiary absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter ticker..."
                className="rounded-control border border-desk-border bg-desk-bg pl-8 pr-3 py-1.5 text-xs text-desk-text placeholder:text-desk-tertiary focus:outline-none focus:border-desk-accent w-36"
              />
            </div>
            <label className="inline-flex items-center gap-2 rounded-control border border-desk-border bg-desk-bg px-3 py-1.5 text-xs font-semibold text-desk-secondary cursor-pointer select-none">
              <input
                type="checkbox"
                checked={heldOnly}
                onChange={(e) => setHeldOnly(e.target.checked)}
                className="h-3.5 w-3.5 accent-sky-400"
              />
              <span>Held positions only</span>
            </label>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs font-mono text-desk-secondary">
            Loading live 2-week call chains...
          </div>
        ) : !filteredRows.length ? (
          <div className="py-12 text-center text-xs text-amber-300 flex items-center justify-center gap-2">
            <AlertTriangle className="w-4 h-4" /> No matching call chain snapshots found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-center border-collapse text-xs">
              <thead className="border-b border-desk-border bg-desk-raised text-[11px] uppercase tracking-wider text-desk-secondary">
                <tr>
                  <th className="py-3 px-3 text-left">Stock</th>
                  <th className="py-3 px-3">Spot / Basis</th>
                  <th className="py-3 px-3">2W Expiration</th>
                  <th className="py-3 px-3 bg-emerald-500/10 text-emerald-300 border-x border-emerald-500/20">
                    10 Delta (Target)
                  </th>
                  <th className="py-3 px-3">20 Delta</th>
                  <th className="py-3 px-3">30 Delta</th>
                  <th className="py-3 px-3">Next Roll (+2W · 10Δ)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-desk-border">
                {filteredRows.map((r) => (
                  <tr key={r.ticker} className="hover:bg-desk-raised/40 transition-colors">
                    <td className="py-3 px-3 text-left font-mono">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-desk-accent">{r.ticker}</span>
                        {r.is_held && (
                          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-300 border border-sky-500/30">
                            HELD
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono">
                      <div className="font-bold text-desk-text">${r.spot.toFixed(2)}</div>
                      {r.net_basis !== null && (
                        <div className="text-[10px] text-sky-300">Basis: ${r.net_basis.toFixed(2)}</div>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono">
                      <div className="font-semibold text-desk-text">{r.expiry}</div>
                      <div className="text-[10px] text-desk-secondary">{r.dte} DTE</div>
                    </td>
                    <DeltaCell q={r.delta_10} spot={r.spot} highlight />
                    <DeltaCell q={r.delta_20} spot={r.spot} />
                    <DeltaCell q={r.delta_30} spot={r.spot} />
                    <td className="py-3 px-3 font-mono text-xs">
                      {r.roll_10 && r.roll_expiry ? (
                        <div>
                          <div className="font-bold text-sky-300">${r.roll_10.strike.toFixed(2)}C</div>
                          <div className="text-[10px] text-desk-text">
                            {r.roll_expiry} ({r.roll_dte}d)
                          </div>
                          <div className="text-[10px] text-emerald-300">
                            Bid ${r.roll_10.bid.toFixed(2)} / Mid ${r.roll_10.mid.toFixed(2)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-desk-tertiary">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="flex items-center gap-2 text-[11px] text-desk-tertiary font-mono">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span>
          All strikes, expirations, bids, asks, and deltas are live Alpaca option chain snapshots refreshed with every scan.
        </span>
      </div>
    </div>
  );
}
