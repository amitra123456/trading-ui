"use client";

import { useMemo, useState, useEffect } from "react";
import {
  Area,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import type { WheelEquityPoint, WheelEquityMetrics } from "@/lib/wheel-data";

function formatCompactUsd(v: number): string {
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `$${Math.round(v / 1_000)}K`;
  return `$${Math.round(v)}`;
}

export function WheelEquityChart({
  symbol,
  curve,
  metrics,
}: {
  symbol: string;
  curve: WheelEquityPoint[];
  metrics: WheelEquityMetrics;
}) {
  const maxIdx = Math.max(0, curve.length - 1);
  const [startIdx, setStartIdx] = useState(0);
  const [endIdx, setEndIdx] = useState(maxIdx);

  // Reset slider bounds when switching stock tabs
  useEffect(() => {
    setStartIdx(0);
    setEndIdx(Math.max(0, curve.length - 1));
  }, [symbol, curve.length]);

  const sliced = useMemo(() => {
    const s = Math.min(startIdx, Math.max(0, endIdx - 1));
    const e = Math.max(endIdx, s + 1);
    const sub = curve.slice(s, e + 1);
    if (!sub.length) return [];
    const baseW = sub[0].wheel || 250000;
    const baseB = sub[0].bh || 250000;
    // Re-normalize to $250K at the slider start date for clean apples-to-apples comparison
    return sub.map((pt) => ({
      date: pt.date,
      wheel: Math.round((pt.wheel / baseW) * 250000),
      bh: Math.round((pt.bh / baseB) * 250000),
    }));
  }, [curve, startIdx, endIdx]);

  const stats = useMemo(() => {
    if (sliced.length < 2) {
      return { wheelRet: 0, bhRet: 0, alpha: 0, wheelDd: 0, bhDd: 0, wheelEnd: 250000, bhEnd: 250000 };
    }
    const w0 = sliced[0].wheel;
    const w1 = sliced[sliced.length - 1].wheel;
    const b0 = sliced[0].bh;
    const b1 = sliced[sliced.length - 1].bh;
    const wheelRet = ((w1 / w0) - 1) * 100;
    const bhRet = ((b1 / b0) - 1) * 100;

    let pkW = w0, ddW = 0, pkB = b0, ddB = 0;
    for (const pt of sliced) {
      if (pt.wheel > pkW) pkW = pt.wheel;
      if (pt.bh > pkB) pkB = pt.bh;
      const curW = ((pt.wheel / pkW) - 1) * 100;
      const curB = ((pt.bh / pkB) - 1) * 100;
      if (curW < ddW) ddW = curW;
      if (curB < ddB) ddB = curB;
    }
    return {
      wheelRet,
      bhRet,
      alpha: wheelRet - bhRet,
      wheelDd: ddW,
      bhDd: ddB,
      wheelEnd: w1,
      bhEnd: b1,
    };
  }, [sliced]);

  if (!curve || curve.length === 0) return null;

  const setPresetWindow = (months: number | null) => {
    if (months === null) {
      setStartIdx(0);
      setEndIdx(maxIdx);
      return;
    }
    const lastDate = new Date(curve[maxIdx].date);
    const cutoff = new Date(lastDate);
    cutoff.setMonth(cutoff.getMonth() - months);
    const idx = curve.findIndex((p) => new Date(p.date) >= cutoff);
    setStartIdx(idx >= 0 ? idx : 0);
    setEndIdx(maxIdx);
  };

  const gradId = `wheelGrad_${symbol}`;

  return (
    <div className="rounded-card border border-desk-border bg-desk-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-desk-text">
            📈 Equity Curve — {metrics.window} ($250K Normalized)
          </h2>
          <p className="text-xs text-desk-secondary mt-0.5">
            Adaptive Wheel (emerald) vs. Buy &amp; Hold (dashed) · Range:{" "}
            <span className="font-mono text-desk-text">
              {sliced[0]?.date} → {sliced[sliced.length - 1]?.date}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {[
            { label: "6M", months: 6 },
            { label: "1Y", months: 12 },
            { label: "2Y", months: 24 },
            { label: "All", months: null },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={() => setPresetWindow(btn.months)}
              className="rounded-control border border-desk-border bg-desk-bg px-2.5 py-1 text-xs font-semibold text-desk-secondary hover:border-desk-accent hover:text-desk-text transition-colors"
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* Dynamic KPI Strip for selected slider range */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-control border border-desk-border bg-desk-bg/70 p-3">
          <div className="text-[10px] uppercase tracking-wider text-desk-tertiary">Wheel Return (Window)</div>
          <div className={`mt-1 font-mono text-base font-bold ${stats.wheelRet >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
            {stats.wheelRet >= 0 ? "+" : ""}
            {stats.wheelRet.toFixed(1)}%
          </div>
          <div className="font-mono text-[11px] text-desk-secondary">{formatCompactUsd(stats.wheelEnd)}</div>
        </div>
        <div className="rounded-control border border-desk-border bg-desk-bg/70 p-3">
          <div className="text-[10px] uppercase tracking-wider text-desk-tertiary">Buy &amp; Hold (Window)</div>
          <div className="mt-1 font-mono text-base font-bold text-desk-text">
            {stats.bhRet >= 0 ? "+" : ""}
            {stats.bhRet.toFixed(1)}%
          </div>
          <div className="font-mono text-[11px] text-desk-secondary">{formatCompactUsd(stats.bhEnd)}</div>
        </div>
        <div className="rounded-control border border-desk-border bg-desk-bg/70 p-3">
          <div className="text-[10px] uppercase tracking-wider text-desk-tertiary">Wheel Alpha vs B&amp;H</div>
          <div className={`mt-1 font-mono text-base font-bold ${stats.alpha >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
            {stats.alpha >= 0 ? "+" : ""}
            {stats.alpha.toFixed(1)}%
          </div>
          <div className="font-mono text-[11px] text-desk-secondary">
            Full CAGR {metrics.wheel_cagr_pct.toFixed(1)}% · Shp {metrics.wheel_sharpe.toFixed(2)}
          </div>
        </div>
        <div className="rounded-control border border-desk-border bg-desk-bg/70 p-3">
          <div className="text-[10px] uppercase tracking-wider text-desk-tertiary">Max Drawdown (Window)</div>
          <div className="mt-1 font-mono text-base font-bold text-amber-300">{stats.wheelDd.toFixed(1)}%</div>
          <div className="font-mono text-[11px] text-desk-secondary">vs {stats.bhDd.toFixed(1)}% B&amp;H</div>
        </div>
      </div>

      {/* Interactive Recharts Area/Line Chart */}
      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={sliced} margin={{ top: 8, right: 12, left: -6, bottom: 0 }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
            <XAxis
              dataKey="date"
              tick={{ fill: "#64748b", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              minTickGap={48}
            />
            <YAxis
              tick={{ fill: "#64748b", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={formatCompactUsd}
              width={60}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#0f172a",
                border: "1px solid #334155",
                borderRadius: "8px",
                fontSize: "12px",
              }}
              labelStyle={{ color: "#94a3b8", marginBottom: "4px" }}
              formatter={(value: number, name: string) => [
                `$${Math.round(value).toLocaleString()}`,
                name === "wheel" ? "Adaptive Wheel" : "Buy & Hold",
              ]}
            />
            <Area
              type="monotone"
              dataKey="wheel"
              stroke="#10b981"
              strokeWidth={2.2}
              fill={`url(#${gradId})`}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="bh"
              stroke="#94a3b8"
              strokeWidth={1.6}
              strokeDasharray="4 3"
              dot={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Dual Date-Range Sliders */}
      <div className="grid grid-cols-1 gap-3 border-t border-desk-border/70 pt-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs">
          <span className="flex justify-between text-desk-secondary">
            <span>Start Date</span>
            <span className="font-mono text-desk-text">{curve[startIdx]?.date}</span>
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0, endIdx - 2)}
            value={startIdx}
            onChange={(e) => setStartIdx(Number(e.target.value))}
            className="w-full accent-emerald-400 cursor-pointer"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="flex justify-between text-desk-secondary">
            <span>End Date</span>
            <span className="font-mono text-desk-text">{curve[endIdx]?.date}</span>
          </span>
          <input
            type="range"
            min={Math.min(maxIdx, startIdx + 2)}
            max={maxIdx}
            value={endIdx}
            onChange={(e) => setEndIdx(Number(e.target.value))}
            className="w-full accent-sky-400 cursor-pointer"
          />
        </label>
      </div>
    </div>
  );
}
