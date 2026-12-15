'use client';

import React, { useEffect, useState } from 'react';
import type { Backtest } from '@/types/snapshot';
import {
  Shield,
  Target,
  AlertOctagon,
  Zap,
  Filter,
  Flame,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowDown,
  RefreshCw,
  Layers,
  DollarSign,
  XCircle,
  Award,
  Sparkles,
  GitBranch,
  TrendingDown,
  TrendingUp,
  Percent,
  Briefcase,
  HelpCircle,
  Calculator,
  Scale
} from 'lucide-react';

export default function RulesPage() {
  const [activePreset, setActivePreset] = useState<'conservative' | 'core' | 'aggressive'>('core');
  // The worked example below uses the simulator's own numbers from the latest snapshot (nothing hard-coded).
  const [bt, setBt] = useState<Backtest | null>(null);
  useEffect(() => {
    fetch('/api/snapshot')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setBt(d?.backtest ?? null))
      .catch(() => setBt(null));
  }, []);
  const money = (v: number) =>
    `${v < 0 ? '-' : '+'}$${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
  const ex = bt && bt.trades > 0 ? (() => {
    const wins = Math.round((bt.trades * bt.win_rate) / 100);
    const losses = bt.trades - wins;
    const avgWin = bt.avg_win;
    const avgLoss = Math.abs(bt.avg_loss);
    const wr = bt.win_rate / 100;
    const breakeven = avgWin + avgLoss > 0 ? (avgLoss / (avgWin + avgLoss)) * 100 : 0;
    return {
      trades: bt.trades, wins, losses, avgWin, avgLoss,
      grossWin: wins * avgWin, grossLoss: losses * avgLoss,
      payoff: avgWin > 0 ? avgLoss / avgWin : 0,
      breakeven, edge: bt.win_rate - breakeven,
      ev: wr * avgWin - (1 - wr) * avgLoss,
      winRate: bt.win_rate,
    };
  })() : null;

  const presets = {
    conservative: {
      name: 'Conservative',
      desc: 'High cushion capital preservation. Tailored for larger accounts seeking consistent monthly yield with low assignment probability.',
      targetDte: 45,
      cushionMin: 18,
      deltaMax: -0.15,
      minCredit: 2.0,
      minRocCycle: 1.5,
      blackoutStrictness: 'Absolute 14-day pre-earnings lock out',
    },
    core: {
      name: 'Core',
      desc: 'Optimal risk-adjusted sweet spot. Balanced theta decay curve with institutional S/R support and pullback confirmation.',
      targetDte: 35,
      cushionMin: 12,
      deltaMax: -0.20,
      minCredit: 1.5,
      minRocCycle: 1.8,
      blackoutStrictness: 'No expiry inside 7 days of earnings; flags 14-day window',
    },
    aggressive: {
      name: 'Aggressive',
      desc: 'Maximum yield acceleration. Captures high IV spikes on pullbacks with tighter cushion and faster cycles.',
      targetDte: 28,
      cushionMin: 8,
      deltaMax: -0.28,
      minCredit: 1.2,
      minRocCycle: 2.5,
      blackoutStrictness: 'Warning only on earnings; user discretion',
    },
  };

  const current = presets[activePreset];

  return (
    <div className="space-y-10 py-2">
      {/* Title Header */}
      <div className="border-b border-border-subtle pb-6">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">Strategy Rules, Scoring & Execution Protocols</h1>
          <span className="px-2.5 py-0.5 rounded text-xs font-mono font-semibold uppercase bg-bg-raised border border-border-strong text-accent-favorable">
            Institutional Quantitative Creed
          </span>
        </div>
        <p className="mt-1 text-sm text-text-muted">
          Complete mathematical criteria: 7-Factor Nirvana Composite Scoring Engine followed by the operational Assignment vs. Taking the Loss Triage Protocol.
        </p>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 1: NIRVANA COMPOSITE SCORING CRITERIA (0 - 100 SCALE) */}
      {/* ========================================================================= */}
      <div className="bg-bg-card border border-border-subtle rounded-xl p-6 space-y-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border-subtle pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-accent-favorable" />
              <h2 className="text-lg font-bold text-text-primary">1. Real-Data Composite Scoring Model (0–100 Scale)</h2>
            </div>
            <p className="text-xs text-text-muted mt-1">
              100% computed from real Alpaca bars, live option chains, and filed 4-quarter cash-flow statements across 5 real pillars (zero hardcoded constants or synthetic dark pool inputs).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-lg bg-bg-raised border border-border-strong text-xs font-mono text-text-secondary">
              Core preset shows: <strong className="text-accent-favorable">Score ≥ 65</strong>
            </span>
            <span className="px-3 py-1 rounded-lg bg-bg-raised border border-border-strong text-xs font-mono text-text-secondary">
              Sizing: <strong className="text-text-primary">Strict 1X (1 Contract)</strong>
            </span>
          </div>
        </div>

        {/* 5 Real Scoring Factor Cards + Hard Gates Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Factor 1: Cushion */}
          <div className="p-4 rounded-lg bg-bg-raised border border-border-subtle space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-text-muted uppercase">Factor 1 · Cushion</span>
              <span className="text-xs font-mono font-bold text-accent-favorable">Max 25 pts</span>
            </div>
            <div className="text-sm font-bold text-text-primary">Beta-Adaptive Cushion</div>
            <p className="text-xs text-text-muted leading-relaxed">
              Normalized against asset beta: Target = <code>12% × √Beta</code>. Rewards strikes sitting safely below current spot relative to stock volatility.
            </p>
            <div className="text-[11px] font-mono text-text-secondary pt-1 border-t border-border-subtle">
              Score = min(25, (Cushion / Target) × 20.0)
            </div>
          </div>

          {/* Factor 2: Technical Levels */}
          <div className="p-4 rounded-lg bg-bg-raised border border-border-subtle space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-text-muted uppercase">Factor 2 · Proven Levels</span>
              <span className="text-xs font-mono font-bold text-accent-favorable">Max 25 pts</span>
            </div>
            <div className="text-sm font-bold text-text-primary">Backtest-Verified Support Shelves</div>
            <p className="text-xs text-text-muted leading-relaxed">
              Base 13.0 pts. <strong>+5 pts</strong> Strike ≤ 252d Macro VPOC (cut 63% OOS losers), <strong>+4 pts</strong> Strike ≤ 60d OTE 0.618 (cut 40% OOS losers), <strong>+3 pts</strong> Strike ≤ Macro Support. <strong>-4 pts</strong> High-Beta unshielded strike (β ≥ 1.30).
            </p>
            <div className="text-[11px] font-mono text-text-secondary pt-1 border-t border-border-subtle">
              Selectable as hard checkboxes on Signals page
            </div>
          </div>

          {/* Factor 3: Valuation */}
          <div className="p-4 rounded-lg bg-bg-raised border border-border-subtle space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-text-muted uppercase">Factor 3 · Valuation</span>
              <span className="text-xs font-mono font-bold text-accent-favorable">Max 20 pts</span>
            </div>
            <div className="text-sm font-bold text-text-primary">4-Quarter Cash-Flow FCF Yield</div>
            <p className="text-xs text-text-muted leading-relaxed">
              Computed directly from the last 4 quarterly cash-flow statements (<code>Operating Cash Flow − CapEx</code>). Analyst targets are shown separately and never trigger safety ratings.
            </p>
            <div className="text-[11px] font-mono text-text-secondary pt-1 border-t border-border-subtle">
              Score = min(20, TTM FCF Yield % × 2.5)
            </div>
          </div>

          {/* Factor 4: Statistical PoS */}
          <div className="p-4 rounded-lg bg-bg-raised border border-border-subtle space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-text-muted uppercase">Factor 4 · Probability</span>
              <span className="text-xs font-mono font-bold text-accent-favorable">Max 15 pts</span>
            </div>
            <div className="text-sm font-bold text-text-primary">Market-Implied OTM Probability</div>
            <p className="text-xs text-text-muted leading-relaxed">
              Derived directly from the live option chain delta: <code>(1 − |Δ|) × 100</code>. Measures market-priced odds of expiring out of the money.
            </p>
            <div className="text-[11px] font-mono text-text-secondary pt-1 border-t border-border-subtle">
              Score = min(15, OTM Odds % × 0.15)
            </div>
          </div>

          {/* Factor 5: Cycle ROC */}
          <div className="p-4 rounded-lg bg-bg-raised border border-border-subtle space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-text-muted uppercase">Factor 5 · Yield</span>
              <span className="text-xs font-mono font-bold text-accent-favorable">Max 15 pts</span>
            </div>
            <div className="text-sm font-bold text-text-primary">Cycle Return on Collateral (ROC)</div>
            <p className="text-xs text-text-muted leading-relaxed">
              Return on cash-secured capital using the live bid (<code>Bid / Strike × 100</code>). Minimum 1.2% per cycle and $1.50 bid credit required.
            </p>
            <div className="text-[11px] font-mono text-text-secondary pt-1 border-t border-border-subtle">
              Score = min(15, Cycle ROC % × 4.0)
            </div>
          </div>

          {/* Hard Screening Gates */}
          <div className="p-4 rounded-lg bg-bg-raised border border-accent-risk/30 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-accent-risk uppercase">Hard Screening Gates</span>
              <span className="text-xs font-mono font-bold text-accent-risk">Auto-Blocked</span>
            </div>
            <div className="text-sm font-bold text-accent-risk">Earnings, Liquidity &amp; Re-Entry</div>
            <p className="text-xs text-text-muted leading-relaxed">
              <strong>Earnings Blackout:</strong> Hard-blocked 14 days before to 7 days after earnings.<br />
              <strong>Liquidity:</strong> Bid &gt; $0, Spread ≤ 25% of mid, Open Interest <strong>≥ 25</strong>.<br />
              <strong>FINRA TRF:</strong> 15m-delayed SIP Exchange D prints shown for context (0 score weight).
            </p>
            <div className="text-[11px] font-mono text-accent-risk pt-1 border-t border-border-subtle">
              Failing candidates move to Held Back ledger
            </div>
          </div>
        </div>

        {/* Sizing & Conviction Matrix Table */}
        <div className="rounded-lg border border-border-subtle overflow-hidden">
          <div className="bg-bg-raised px-4 py-2.5 border-b border-border-subtle text-xs font-mono font-bold uppercase tracking-wider text-text-muted flex items-center justify-between">
            <span>Position Sizing &amp; Re-Entry Rules</span>
            <span>Strict 1-Contract Discipline</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border-subtle text-xs font-mono">
            <div className="p-4 space-y-1.5 bg-accent-favorable/5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-accent-favorable">Qualified: Score ≥ 65.0</span>
                <span className="px-2 py-0.5 rounded bg-accent-favorable/20 text-accent-favorable font-bold">1X (1 Contract)</span>
              </div>
              <p className="text-text-muted text-[11px]">
                Every qualified setup is sized at strictly <strong>1 cash-secured contract</strong> (zero margin, no unproven 2X multipliers).
              </p>
            </div>
            <div className="p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-text-primary">2nd Concurrent Entry</span>
                <span className="px-2 py-0.5 rounded bg-bg-raised text-text-secondary font-bold border border-border-strong">≥ 14d &amp; Lower Spot</span>
              </div>
              <p className="text-text-muted text-[11px]">
                Never open a 2nd put on an already-open ticker unless the 1st trade has been open <strong>≥ 14 days AND spot is lower</strong> than original entry.
              </p>
            </div>
            <div className="p-4 space-y-1.5 bg-accent-risk/5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-accent-risk">Score &lt; 65.0 or Blocked</span>
                <span className="px-2 py-0.5 rounded bg-accent-risk/20 text-accent-risk font-bold">Held Back</span>
              </div>
              <p className="text-text-muted text-[11px]">
                Insufficient cushion, earnings blackout, OI &lt; 25, or wide spread. Omitted from daily picks and logged in Held Back.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 2: OPERATIONAL EXECUTION: PROFIT EXIT, ROLLING & WHEEL PROTOCOL */}
      {/* ========================================================================= */}
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-text-primary">2. Operational Execution: Profit Exit, 1-Roll Defense &amp; Wheel Protocol</h2>
          <p className="text-xs text-text-muted mt-1">
            Walk-forward backtest-verified management rules (Year 1 IS → Year 2 OOS across 160 stocks): hybrid velocity profit-taking, strict 1-roll-down defense, and regime-aware Covered Calls on assignment.
          </p>
        </div>

        {/* ----------------------------------------------------------------------- */}
        {/* CARD A: PROFIT EXIT & 1-ROLL DEFENSIVE CAP */}
        {/* ----------------------------------------------------------------------- */}
        <div className="bg-bg-card border border-border-subtle rounded-xl p-6 space-y-6 shadow-sm">
          <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
            <div className="p-2 rounded-lg bg-bg-raised text-accent-favorable">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-text-primary">Hybrid Profit Exit &amp; Strict 1-Roll Down Cap</h3>
              <p className="text-xs text-text-muted">Outperformed 50% TP / 2-roll baseline across 0%, 5%, and 10% slippage stress tests</p>
            </div>
          </div>

          <div className="space-y-4 font-mono text-xs">
            {/* The 3 Hard Guardrails */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-3.5 rounded-lg bg-bg-raised border border-border-subtle space-y-1.5">
                <span className="text-[11px] font-bold text-accent-favorable uppercase">Exit · Hybrid Profit Target</span>
                <div className="text-sm font-bold text-text-primary">40% Ann. ROC or 60% Max Profit</div>
                <p className="text-[11px] text-text-muted font-sans leading-relaxed">
                  Close when realized annualized ROC hits <strong>≥ 40%</strong> (after ≥ 5 days &amp; ≥ 20% credit), <strong>OR</strong> at <strong>60% of max profit</strong> (GTC limit at <code>0.40 × credit</code>) — whichever comes first.
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-bg-raised border border-border-subtle space-y-1.5">
                <span className="text-[11px] font-bold text-accent-favorable uppercase">Roll · Trigger &amp; Credit</span>
                <div className="text-sm font-bold text-text-primary">Spot ≤ Strike × 1.02 · Credit ≥ $0.10</div>
                <p className="text-[11px] text-text-muted font-sans leading-relaxed">
                  When spot drops within <strong>2% of strike</strong>, roll <strong>down 1 strike &amp; out +28 days</strong> if net credit ≥ <strong>$0.10</strong> (else same strike out +28d for ≥ $0.10 credit). <strong>Never pay a debit.</strong>
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-accent-favorable/5 border border-accent-favorable/30 space-y-1.5">
                <span className="text-[11px] font-bold text-accent-favorable uppercase">Ceiling · Hard Cap</span>
                <div className="text-sm font-bold text-emerald-400">Strict Cap: Max 1 Roll (No Stop-Loss)</div>
                <p className="text-[11px] text-text-muted font-sans leading-relaxed">
                  Maximum <strong>1 roll per trade</strong>. Do <strong>not</strong> use mechanical % ITM or credit-multiple stop-losses (proven to whipsaw OOS). After 1 roll, take assignment and transition to the <strong>Covered Calls</strong> playbook.
                </p>
              </div>
            </div>

            {/* Why Indefinite Rolling Fails Callout */}
            <div className="p-4 rounded-lg bg-bg-canvas border border-border-strong space-y-2">
              <div className="text-xs font-bold text-accent-caution uppercase flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                Why You Should NOT Roll Indefinitely ("As Long as Rolling Works")
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px] text-text-secondary font-sans leading-relaxed">
                <div>
                  <strong className="text-text-primary block font-mono">1. Extrinsic Collapse:</strong>
                  Deep ITM options become pure intrinsic value. Rolling out 6–9 months to find $0.20 credit destroys annualized ROC.
                </div>
                <div>
                  <strong className="text-text-primary block font-mono">2. ROC Opportunity Cost:</strong>
                  Locking collateral for 6+ months defending one loser forfeits 4 fresh Tier-1 candidates generating 24%+ annualized returns.
                </div>
                <div>
                  <strong className="text-text-primary block font-mono">3. Secular Breakdown:</strong>
                  A quality stock that fails to stabilize after 70–90 days is in a secular bear trend, not an intermediate pullback.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ----------------------------------------------------------------------- */}
        {/* CARD B: ASSIGNMENT OR TAKE THE LOSS CRITERIA PROTOCOL */}
        {/* ----------------------------------------------------------------------- */}
        <div className="bg-bg-card border border-border-subtle rounded-xl p-6 space-y-6 shadow-sm">
          <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
            <div className="p-2 rounded-lg bg-bg-raised text-accent-risk">
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-text-primary">Assignment vs. Taking the Loss Triage Protocol</h3>
              <p className="text-xs text-text-muted">Decision tree when Roll #1 has completed, rolling requires a debit, or expiration arrives ITM</p>
            </div>
          </div>

          <div className="space-y-4 font-mono text-xs">
            {/* Condition Header */}
            <div className="p-3.5 rounded-lg bg-bg-raised border border-border-subtle">
              <div className="flex items-center justify-between">
                <span className="font-bold text-text-primary">TRIGGER CONDITION: Roll #1 Completed, Debit Roll Required, or Expiration ITM</span>
                <span className="text-accent-risk text-[11px] font-bold">Rolling Prohibited</span>
              </div>
              <p className="text-text-muted text-[11px] mt-1 font-sans">
                Once your 1 allowed roll completes or a net-credit roll (≥ $0.10) is unavailable, paying a debit to roll is forbidden. Execute one of two disciplined choices:
              </p>
            </div>

            {/* Decision Fork: Wheel Assignment vs Stop-Out Loss */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Option 1: Planned Assignment & The Wheel */}
              <div className="p-5 rounded-lg bg-bg-raised border-2 border-accent-favorable/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-accent-favorable font-bold text-sm">
                    <Layers className="w-4 h-4" />
                    <span>OPTION A: Planned Assignment (The Wheel Pivot)</span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-accent-favorable/20 text-accent-favorable text-[11px] font-bold">
                    Primary Protocol (90%+)
                  </span>
                </div>

                <div className="text-[11px] text-text-secondary space-y-2 leading-relaxed">
                  <p>
                    <strong>Pre-Condition:</strong> You entered the CSP with the primary discipline of wanting to own this quality business at an institutional discount.
                  </p>
                  <div className="p-3 rounded bg-bg-canvas border border-border-subtle space-y-1.5 font-sans">
                    <span className="font-bold text-text-primary uppercase text-[11px] font-mono">Mechanical Steps:</span>
                    <ol className="list-decimal pl-4 space-y-1 text-text-muted">
                      <li><strong>Take Physical Delivery:</strong> Accept assignment of 100 shares per contract at Strike $K.</li>
                      <li><strong>Zero Margin Borrow:</strong> Position is funded 100% with cash collateral already held in the account. Zero risk of liquidation.</li>
                      <li><strong>Calculate Net Cost Basis:</strong> <code>Basis = Strike - Total Cumulative Credits Collected</code>.</li>
                      <li><strong>Regime-Aware Covered Calls:</strong> Hold shares uncovered in Bull, Bear, or Low-IV regimes. Only in <strong>Sideways + High IV</strong>, sell <strong>0.20Δ / 21 DTE</strong> calls at <code>Strike ≥ Net Basis</code> (50% TP; Taxable rolls up &amp; out at 2% OTM for ≤ $0.50 debit to maintain 0% call-away). See the <strong>Covered Calls</strong> tab for full IRA vs. Taxable rules.</li>
                      <li><strong>Reinvest Credits:</strong> Sweep net call income into additional shares to compound long-term share count.</li>
                    </ol>
                  </div>
                </div>
              </div>

              {/* Option 2: Taking the Loss */}
              <div className="p-5 rounded-lg bg-bg-raised border-2 border-accent-risk/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-accent-risk font-bold text-sm">
                    <XCircle className="w-4 h-4" />
                    <span>OPTION B: Taking the Loss (Buy Back to Close)</span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-accent-risk/20 text-accent-risk text-[11px] font-bold">
                    Exception Protocol (&lt;10%)
                  </span>
                </div>

                <div className="text-[11px] text-text-secondary space-y-2 leading-relaxed">
                  <p>
                    <strong>When should you take the loss instead of taking assignment?</strong>
                  </p>
                  <div className="p-3 rounded bg-bg-canvas border border-border-subtle space-y-2 font-sans">
                    <span className="font-bold text-text-primary uppercase text-[11px] font-mono">Strict Exit Triggers:</span>
                    <ul className="list-disc pl-4 space-y-1 text-text-muted">
                      <li>
                        <strong>1. Fundamental Thesis Invalidation:</strong> Severe corporate deterioration (fraud, SEC investigation, loss of moat, permanent impairment).
                      </li>
                      <li>
                        <strong>2. Structural Breakdown with Whale Volume:</strong> Stock breaks definitively below 2-year macro support shelf on massive institutional liquidation volume.
                      </li>
                      <li>
                        <strong>3. Collateral Re-Allocation:</strong> Reclaiming capital to deploy into a fresh Tier 1 (Score ≥ 82) candidate yielding 24%+ annualized.
                      </li>
                    </ul>
                    <div className="text-accent-risk font-bold pt-1 border-t border-border-subtle font-mono">
                      Action: Buy to close at the market. There is no fixed loss cap: the loss is the buy-back price minus all credits collected.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Summary Comparison Callout */}
            <div className="p-4 rounded-lg bg-bg-canvas border border-border-subtle flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <HelpCircle className="w-5 h-5 text-accent-favorable shrink-0" />
                <span className="text-text-secondary font-sans">
                  <strong>Decision Rule of Thumb:</strong> If you still believe in the company’s 2-year horizon → <strong>Take Assignment &amp; Sell Covered Calls</strong>. If the fundamental thesis is dead → <strong>Cut the loss cleanly and redeploy</strong>.
                </span>
              </div>
              <span className="px-3 py-1 rounded bg-bg-raised text-text-primary font-bold border border-border-strong shrink-0">
                Judgement call
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 3: WORKED EXAMPLE - HOW WIN RATE, AVG WIN/LOSS & BREAK-EVEN ARE CALCULATED */}
      {/* ========================================================================= */}
      <div className="bg-bg-card border border-border-subtle rounded-xl p-6 space-y-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border-subtle pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Calculator className="w-5 h-5 text-text-muted" />
              <h2 className="text-lg font-bold text-text-primary">How Win Rate, Average Win/Loss &amp; Break-even Are Calculated</h2>
            </div>
            <p className="text-xs text-text-muted mt-1">
              Worked example using the simulator&apos;s latest results. Rolls extend a trade; a trade is a loss only if it is assigned below its net cost basis.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded text-xs font-mono font-semibold bg-accent-caution/10 text-accent-caution border border-accent-caution/30 self-start md:self-auto">
            Simulated · model prices
          </span>
        </div>

        {!ex ? (
          <div className="p-4 rounded-lg bg-bg-raised border border-border-subtle text-xs text-text-muted font-mono">
            Backtest figures are not available in the current snapshot.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-xs">
            <div className="p-3.5 rounded-lg bg-bg-canvas border border-border-subtle space-y-1.5">
              <span className="text-[11px] text-text-muted uppercase">1. Win rate</span>
              <div className="text-base font-bold text-text-primary">{ex.winRate.toFixed(1)}%</div>
              <div className="text-[11px] text-text-secondary pt-1 border-t border-border-subtle">
                Wins ÷ Trades = {ex.wins.toLocaleString()} ÷ {ex.trades.toLocaleString()}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-bg-canvas border border-border-subtle space-y-1.5">
              <span className="text-[11px] text-text-muted uppercase">2. Average win / average loss</span>
              <div className="text-base font-bold">
                <span className="text-accent-favorable">{money(ex.avgWin)}</span>
                <span className="text-text-muted mx-1">/</span>
                <span className="text-rose-400">{money(-ex.avgLoss)}</span>
              </div>
              <div className="text-[11px] text-text-secondary pt-1 border-t border-border-subtle">
                {ex.wins.toLocaleString()} wins total {money(ex.grossWin)}; {ex.losses.toLocaleString()} losses total {money(-ex.grossLoss)}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-bg-canvas border border-border-subtle space-y-1.5">
              <span className="text-[11px] text-text-muted uppercase">3. Loss size vs win size</span>
              <div className="text-base font-bold text-text-primary">{ex.payoff.toFixed(1)}×</div>
              <div className="text-[11px] text-text-secondary pt-1 border-t border-border-subtle">
                |Avg loss| ÷ Avg win: one average loss erases about {Math.round(ex.payoff)} average wins
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-bg-canvas border border-border-subtle space-y-1.5">
              <span className="text-[11px] text-text-muted uppercase">4. Break-even win rate</span>
              <div className="text-base font-bold text-text-primary">{ex.breakeven.toFixed(1)}%</div>
              <div className="text-[11px] text-text-secondary pt-1 border-t border-border-subtle">
                |Avg loss| ÷ (|Avg loss| + Avg win): the win rate needed just to break even
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-bg-canvas border border-border-subtle space-y-1.5">
              <span className="text-[11px] text-text-muted uppercase">5. Win rate minus break-even</span>
              <div className={`text-base font-bold ${ex.edge >= 0 ? 'text-accent-favorable' : 'text-rose-400'}`}>
                {ex.edge >= 0 ? '+' : ''}{ex.edge.toFixed(1)} pts
              </div>
              <div className="text-[11px] text-text-secondary pt-1 border-t border-border-subtle">
                {ex.winRate.toFixed(1)}% − {ex.breakeven.toFixed(1)}%. A small margin means a few extra losses remove the profit.
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-bg-canvas border border-border-subtle space-y-1.5">
              <span className="text-[11px] text-text-muted uppercase">6. Expected P&amp;L per trade</span>
              <div className={`text-base font-bold ${ex.ev >= 0 ? 'text-accent-favorable' : 'text-rose-400'}`}>{money(ex.ev)}</div>
              <div className="text-[11px] text-text-secondary pt-1 border-t border-border-subtle">
                Win rate × Avg win − (1 − Win rate) × |Avg loss|
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* SECTION 4: KIRSTEN'S 4 CORE OPERATIONAL PILLARS (PRESET REFERENCE) */}
      {/* ========================================================================= */}
      <div className="bg-bg-card border border-border-subtle rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-text-primary">4. Execution Presets &amp; Operational Thresholds</h2>
            <p className="text-xs text-text-muted">Select a preset to inspect default gating criteria</p>
          </div>
          <div className="flex bg-bg-raised p-1 rounded-lg border border-border-strong self-start font-mono text-xs">
            {(['conservative', 'core', 'aggressive'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setActivePreset(p)}
                className={`px-4 py-1.5 uppercase tracking-wider rounded-md font-semibold transition-colors ${
                  activePreset === p
                    ? 'bg-accent-favorable text-bg-canvas'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
          <div className="p-4 rounded-lg bg-bg-canvas border border-border-subtle space-y-1">
            <span className="text-xs font-mono uppercase text-text-muted">Target Expiry (DTE)</span>
            <div className="text-xl font-bold font-mono text-text-primary">{current.targetDte} Days</div>
            <p className="text-xs text-text-muted">Peak theta acceleration zone</p>
          </div>

          <div className="p-4 rounded-lg bg-bg-canvas border border-border-subtle space-y-1">
            <span className="text-xs font-mono uppercase text-text-muted">Minimum Cushion Gate</span>
            <div className="text-xl font-bold font-mono text-accent-favorable">{current.cushionMin}%</div>
            <p className="text-xs text-text-muted">Distance from spot to strike</p>
          </div>

          <div className="p-4 rounded-lg bg-bg-canvas border border-border-subtle space-y-1">
            <span className="text-xs font-mono uppercase text-text-muted">Target Max Delta</span>
            <div className="text-xl font-bold font-mono text-text-primary">{current.deltaMax}</div>
            <p className="text-xs text-text-muted">Implied probability threshold</p>
          </div>

          <div className="p-4 rounded-lg bg-bg-canvas border border-border-subtle space-y-1">
            <span className="text-xs font-mono uppercase text-text-muted">Minimum Bid Credit</span>
            <div className="text-xl font-bold font-mono text-text-primary">${current.minCredit.toFixed(2)}</div>
            <p className="text-xs text-text-muted">Guarantees contract viability</p>
          </div>

          <div className="p-4 rounded-lg bg-bg-canvas border border-border-subtle space-y-1">
            <span className="text-xs font-mono uppercase text-text-muted">Target Return on Capital</span>
            <div className="text-xl font-bold font-mono text-accent-favorable">{current.minRocCycle}% / cycle</div>
            <p className="text-xs text-text-muted">&gt;{((current.minRocCycle * 365) / current.targetDte).toFixed(1)}% annualized rate</p>
          </div>

          <div className="p-4 rounded-lg bg-bg-canvas border border-border-subtle space-y-1">
            <span className="text-xs font-mono uppercase text-text-muted">Earnings Policy</span>
            <div className="text-sm font-semibold text-accent-caution">{current.blackoutStrictness}</div>
            <p className="text-xs text-text-muted">Blackout gating protection</p>
          </div>
        </div>
      </div>
    </div>
  );
}
