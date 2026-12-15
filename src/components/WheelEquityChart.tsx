"use client";

import {
  Area,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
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
  if (!curve || curve.length === 0) return null;

  const alphaCagr = metrics.wheel_cagr_pct - metrics.bh_cagr_pct;
  const gradId = `wheelGrad_${symbol}`;

  return (
    <div className="rounded-lg border border-desk-border/70 bg-desk-bg/70 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="uppercase tracking-wider text-[10px] text-desk-tertiary">
            {metrics.window} Equity ($250K)
          </span>
          <span className="font-mono font-semibold text-emerald-300">
            Wheel {metrics.wheel_cagr_pct.toFixed(1)}%
          </span>
          <span className="font-mono text-desk-secondary">
            vs B&amp;H {metrics.bh_cagr_pct.toFixed(1)}%
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">
            {alphaCagr >= 0 ? "+" : ""}
            {alphaCagr.toFixed(1)}% α
          </span>
          <span className="text-desk-secondary">{metrics.share_mult.toFixed(2)}x sh</span>
          <span className="text-desk-tertiary">Shp {metrics.wheel_sharpe.toFixed(2)}</span>
        </div>
      </div>

      <div className="h-[155px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={curve} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="date"
              tick={{ fill: "#64748b", fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              minTickGap={42}
              tickFormatter={(d: string) => d.slice(0, 4)}
            />
            <YAxis
              tick={{ fill: "#64748b", fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={formatCompactUsd}
              width={56}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#0f172a",
                border: "1px solid #334155",
                borderRadius: "8px",
                fontSize: "11px",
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
              strokeWidth={2}
              fill={`url(#${gradId})`}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="bh"
              stroke="#94a3b8"
              strokeWidth={1.5}
              strokeDasharray="4 3"
              dot={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-desk-tertiary">
        <span>
          Final: <strong className="text-emerald-300">{formatCompactUsd(metrics.wheel_final)}</strong> vs{" "}
          {formatCompactUsd(metrics.bh_final)} B&amp;H
        </span>
        <span>
          MaxDD: <strong className="text-desk-secondary">{metrics.wheel_dd_pct.toFixed(1)}%</strong> vs{" "}
          {metrics.bh_dd_pct.toFixed(1)}%
        </span>
      </div>
    </div>
  );
}
