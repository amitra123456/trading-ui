"use client";

import React from "react";

export interface SectorRankItem {
  etf: string;
  rs_3m: number;
  trend: string;
  rs_rank: number;
  tier: string;
}

export interface MarketRegimeData {
  as_of?: string;
  vix?: number;
  gauge?: {
    score: number;
    regime: string;
    smart_score?: number;
    smart_regime?: string;
    telemetry?: {
      SPY?: number;
      SPY_EMA200?: number;
      QQQ?: number;
      QQQ_EMA200?: number;
      VIX?: number;
      VIX_RATIO?: number;
      VRP?: number;
    };
  };
  sector_sentiment?: Record<string, SectorRankItem>;
}

interface Props {
  data: MarketRegimeData | null;
  topSectorsOnly: boolean;
  topSectorsN: number;
  onSelectTopN?: (rank: number) => void;
}

export function MarketRegimeCard({ data, topSectorsOnly, topSectorsN, onSelectTopN }: Props) {
  if (!data) {
    return (
      <section className="rounded-card border border-desk-border bg-desk-card p-4 animate-pulse">
        <div className="h-5 w-40 rounded bg-desk-raised mb-3" />
        <div className="h-14 w-full rounded bg-desk-raised/60" />
      </section>
    );
  }

  const g = data.gauge;
  const score = typeof g?.smart_score === "number" ? g.smart_score : typeof g?.score === "number" ? g.score : 3.0;
  const regimeName = g?.smart_regime || g?.regime || "Neutral";
  const pct = Math.max(0, Math.min(100, (score / 6.0) * 100));
  const tel = g?.telemetry || {};

  const rankedSectors = Object.entries(data.sector_sentiment || {})
    .map(([name, info]) => ({ name, ...info }))
    .sort((a, b) => a.rs_rank - b.rs_rank);

  const regimeColor =
    score < 1.5
      ? "text-rose-400"
      : score < 2.5
      ? "text-amber-300"
      : score < 3.5
      ? "text-sky-300"
      : "text-emerald-400";

  return (
    <section
      className="rounded-card border border-desk-border bg-desk-card p-4 space-y-4"
      aria-label="Market regime and sector rankings"
    >
      {/* Top row: Market Sentiment Gauge + Telemetry Facts */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-[260px] flex-1 max-w-md space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="uppercase tracking-wider font-semibold text-desk-tertiary">Market sentiment</span>
            <span className="font-mono text-desk-secondary">
              {score.toFixed(1)} <span className="text-desk-tertiary">/ 6.0</span>
            </span>
          </div>
          <div className={`text-lg font-bold tracking-tight ${regimeColor}`}>{regimeName}</div>
          <div className="relative h-2.5 w-full rounded-full overflow-hidden bg-gradient-to-r from-rose-500 via-amber-400 via-sky-400 to-emerald-400">
            <div
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3.5 w-3.5 rounded-full border-2 border-desk-bg bg-white shadow"
              style={{ left: `${pct}%` }}
              title={`Score ${score.toFixed(1)} / 6.0 (${regimeName})`}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          {typeof tel.SPY === "number" && (
            <div className="rounded-control border border-desk-border bg-desk-bg px-3 py-1.5">
              <span className="text-desk-tertiary block text-[10px] uppercase">SPY</span>
              <span className="font-semibold text-desk-text">${tel.SPY.toFixed(2)}</span>
              {typeof tel.SPY_EMA200 === "number" && (
                <span className={`ml-1.5 text-[10px] ${tel.SPY >= tel.SPY_EMA200 ? "text-emerald-400" : "text-rose-400"}`}>
                  {tel.SPY >= tel.SPY_EMA200 ? "≥200" : "<200"}
                </span>
              )}
            </div>
          )}
          {typeof tel.QQQ === "number" && (
            <div className="rounded-control border border-desk-border bg-desk-bg px-3 py-1.5">
              <span className="text-desk-tertiary block text-[10px] uppercase">QQQ</span>
              <span className="font-semibold text-desk-text">${tel.QQQ.toFixed(2)}</span>
              {typeof tel.QQQ_EMA200 === "number" && (
                <span className={`ml-1.5 text-[10px] ${tel.QQQ >= tel.QQQ_EMA200 ? "text-emerald-400" : "text-rose-400"}`}>
                  {tel.QQQ >= tel.QQQ_EMA200 ? "≥200" : "<200"}
                </span>
              )}
            </div>
          )}
          {typeof tel.VIX === "number" && (
            <div className="rounded-control border border-desk-border bg-desk-bg px-3 py-1.5">
              <span className="text-desk-tertiary block text-[10px] uppercase">VIX</span>
              <span className={`font-semibold ${tel.VIX >= 22 ? "text-amber-300" : "text-desk-text"}`}>
                {tel.VIX.toFixed(2)}
              </span>
            </div>
          )}
          {typeof tel.VIX_RATIO === "number" && (
            <div className="rounded-control border border-desk-border bg-desk-bg px-3 py-1.5">
              <span className="text-desk-tertiary block text-[10px] uppercase">VIX/3M</span>
              <span className={`font-semibold ${tel.VIX_RATIO >= 1.0 ? "text-rose-400" : "text-emerald-400"}`}>
                {tel.VIX_RATIO.toFixed(2)}
              </span>
            </div>
          )}
          {typeof tel.VRP === "number" && (
            <div className="rounded-control border border-desk-border bg-desk-bg px-3 py-1.5">
              <span className="text-desk-tertiary block text-[10px] uppercase">VRP</span>
              <span className={`font-semibold ${tel.VRP >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                {tel.VRP >= 0 ? "+" : ""}
                {tel.VRP.toFixed(1)}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom row: Sector Rankings (3M RS vs SPY) */}
      <div className="space-y-2 border-t border-desk-border/70 pt-3">
        <div className="flex items-center justify-between text-xs">
          <span className="uppercase tracking-wider font-semibold text-desk-tertiary">
            Sector rankings (3M RS vs SPY)
          </span>
          {data.as_of && <span className="font-mono text-[11px] text-desk-tertiary">As of {data.as_of}</span>}
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-11">
          {rankedSectors.map((sec) => {
            const isHighlighted = topSectorsOnly && sec.rs_rank <= topSectorsN;
            const isDimmed = topSectorsOnly && sec.rs_rank > topSectorsN;
            const rsPos = sec.rs_3m >= 0;
            return (
              <button
                key={sec.name}
                type="button"
                onClick={() => onSelectTopN && sec.rs_rank <= 8 && onSelectTopN(sec.rs_rank)}
                title={`${sec.name} (${sec.etf}) · #${sec.rs_rank}/11 · 3M RS ${rsPos ? "+" : ""}${sec.rs_3m.toFixed(1)}% · ${sec.trend}`}
                className={`rounded-control border p-2 text-left transition-all ${
                  isHighlighted
                    ? "border-desk-accent/70 bg-desk-accent/15 shadow-sm"
                    : isDimmed
                    ? "border-desk-border/50 bg-desk-bg/40 opacity-40 hover:opacity-75"
                    : "border-desk-border bg-desk-bg/80 hover:border-desk-borderHover"
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-desk-tertiary">#{sec.rs_rank}</span>
                  <span className="font-bold text-desk-text">{sec.etf}</span>
                </div>
                <div className={`mt-1 font-mono text-xs font-semibold ${rsPos ? "text-emerald-400" : "text-rose-400"}`}>
                  {rsPos ? "+" : ""}
                  {sec.rs_3m.toFixed(1)}%
                </div>
                <div className="truncate text-[10px] text-desk-tertiary">{sec.trend}</div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default MarketRegimeCard;
