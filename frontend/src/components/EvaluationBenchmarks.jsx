import React, { useCallback, useEffect, useState } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts'
import {
  ShieldCheck,
  Zap,
  Clock,
  DollarSign,
  TrendingDown,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Loader2,
  AlertCircle,
  Award,
} from 'lucide-react'
import { api } from '../api'

const STRATEGY_COLORS = {
  full_history: '#64748B',
  sliding_window: '#F59E0B',
  rolling_summary_no_audit: '#F43F5E',
  keelmind_audited: 'url(#keelmindBarGradient)',
}

const SHORT_NAMES = {
  full_history: 'Full History',
  sliding_window: 'Sliding Window',
  rolling_summary_no_audit: 'Rolling (No Audit)',
  keelmind_audited: 'Keelmind (Audited)',
}

function ChartTooltip({ active, payload, label, unit = '', prefix = '' }) {
  if (!active || !payload || !payload.length) return null
  return (
    <div className="rounded-xl border border-white/15 bg-[#0D1220]/95 px-3 py-2 text-xs shadow-2xl backdrop-blur-md">
      <p className="font-semibold text-white">{label}</p>
      <p className="mt-1 font-mono text-sm font-bold tabular-nums text-cyan-300">
        {prefix}
        {payload[0].value}
        {unit}
      </p>
    </div>
  )
}

function BarGradientDefs() {
  return (
    <defs>
      <linearGradient id="keelmindBarGradient" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#22D3EE" stopOpacity={1} />
        <stop offset="100%" stopColor="#6366F1" stopOpacity={0.95} />
      </linearGradient>
    </defs>
  )
}

export default function EvaluationBenchmarks({ model }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')

  const loadBenchmarks = useCallback(async () => {
    try {
      setError('')
      const res = await api.getBenchmarks()
      setData(res)
    } catch (err) {
      setError(err.message || 'Failed to load benchmark results')
    } finally {
      setLoading(false)
    }
  }, [])

  // Only read saved benchmark JSON on mount; never auto-trigger live LLM suite
  useEffect(() => {
    loadBenchmarks()
  }, [loadBenchmarks])

  const handleRerun = async () => {
    setRunning(true)
    setError('')
    try {
      const res = await api.runBenchmarks(model)
      setData(res)
    } catch (err) {
      setError(err.message || 'Benchmark re-run failed')
    } finally {
      setRunning(false)
    }
  }

  if (loading) {
    return (
      <main className="flex flex-1 min-h-0 items-center justify-center bg-[#06080F] text-slate-300">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
          Loading evaluation benchmarks...
        </div>
      </main>
    )
  }

  if (error && !data) {
    return (
      <main className="flex flex-1 min-h-0 items-center justify-center bg-[#06080F] p-6">
        <div className="max-w-md rounded-2xl border border-rose-500/40 bg-[#0D1220] p-6 text-center shadow-[0_0_24px_rgba(244,63,94,0.12)]">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-400" />
          <h2 className="mt-3 text-base font-bold text-white">Benchmarks Unavailable</h2>
          <p className="mt-1.5 text-xs text-slate-400">{error}</p>
          <button
            type="button"
            onClick={loadBenchmarks}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      </main>
    )
  }

  const summary = data?.summary || {}
  const strategies = data?.strategies || []
  const constraints = data?.constraints || []

  // Derive survival % directly from the exact matrix booleans rendered below
  const enrichedStrategies = strategies.map((s) => {
    const passes = constraints.map((c) => Boolean(s.constraint_matrix?.[c.id]))
    const passCount = passes.filter(Boolean).length
    const computedSurvivalPct =
      constraints.length > 0 ? Number(((passCount / constraints.length) * 100).toFixed(1)) : 0
    return {
      ...s,
      computedPassCount: passCount,
      computedSurvivalPct,
    }
  })

  const fullStrategy = enrichedStrategies.find((s) => s.strategy_id === 'full_history')
  const keelStrategy = enrichedStrategies.find((s) => s.strategy_id === 'keelmind_audited')
  const keelLatency = keelStrategy?.median_latency_ms ?? keelStrategy?.avg_latency_ms ?? 0
  const fullLatency = fullStrategy?.median_latency_ms ?? fullStrategy?.avg_latency_ms ?? 0
  const latencyDelta =
    fullLatency > 0 && keelLatency > 0
      ? Math.round(((fullLatency - keelLatency) / fullLatency) * 100)
      : null

  const chartData = enrichedStrategies.map((s) => ({
    id: s.strategy_id,
    name: SHORT_NAMES[s.strategy_id] || s.strategy_name,
    avg_prompt_tokens: s.avg_prompt_tokens,
    cost_1k: s.estimated_cost_usd_per_1k_turns,
    median_latency_ms: s.median_latency_ms ?? s.avg_latency_ms,
    constraint_survival_pct: s.computedSurvivalPct,
    fill: STRATEGY_COLORS[s.strategy_id] || '#6366F1',
  }))

  return (
    <main className="flex-1 min-h-0 overflow-y-auto bg-[#06080F] p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header Banner */}
        <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0D1220] p-5 shadow-2xl">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent" />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-cyan-300">
                  <Award className="h-3.5 w-3.5" />
                  Live Measured Evaluation
                </span>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {data.conversation_messages} seed msgs + {data.verification_turns} constraint
                  probes · {data.model}
                </span>
              </div>
              <h1 className="mt-2 text-xl font-bold tracking-tight text-white">
                Keelmind vs Baseline Context Strategies
              </h1>
              <p className="mt-1 text-xs text-slate-400">
                Generated {data.generated_at?.replace('T', ' ').replace('Z', ' UTC')} · Identical{' '}
                <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[11px] text-slate-300">
                  max_output_tokens=140
                </code>{' '}
                concise 2-sentence turn budget across all 4 strategies.
              </p>
            </div>

            <button
              type="button"
              disabled={running}
              onClick={handleRerun}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_20px_rgba(34,211,238,0.22)] transition hover:from-indigo-500 hover:to-cyan-500 disabled:opacity-50"
            >
              {running ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              {running ? 'Running Live Suite...' : 'Run Live Suite'}
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* 4 Flagship KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            title="Token Reduction"
            value={`${summary.token_reduction_pct ?? 0}%`}
            delta="vs Full History"
            subtitle={`${keelStrategy?.avg_prompt_tokens ?? 0} vs ${fullStrategy?.avg_prompt_tokens ?? 0} avg tok`}
            icon={TrendingDown}
            gradient="from-cyan-400 to-sky-500"
            badgeClass="border-cyan-400/35 bg-cyan-500/10 text-cyan-300"
          />
          <KpiCard
            title="Cost Saved"
            value={`${summary.cost_saved_pct ?? 0}%`}
            delta="per 1K turns"
            subtitle={`$${keelStrategy?.estimated_cost_usd_per_1k_turns ?? 0} vs $${fullStrategy?.estimated_cost_usd_per_1k_turns ?? 0}`}
            icon={DollarSign}
            gradient="from-emerald-400 to-teal-500"
            badgeClass="border-emerald-400/35 bg-emerald-500/10 text-emerald-300"
          />
          <KpiCard
            title="Constraint Survival"
            value={`${keelStrategy?.computedSurvivalPct ?? summary.keelmind_constraint_survival_pct ?? 0}%`}
            delta={`${keelStrategy?.computedPassCount ?? 5}/${constraints.length} intact`}
            subtitle={`Quality ${summary.keelmind_quality_score ?? 0}/10 · Audit ON`}
            icon={ShieldCheck}
            gradient="from-indigo-400 to-cyan-400"
            badgeClass="border-indigo-400/35 bg-indigo-500/10 text-indigo-300"
          />
          <KpiCard
            title="Median Turn Latency"
            value={`${Math.round(summary.keelmind_median_latency_ms ?? keelLatency)} ms`}
            delta={
              latencyDelta !== null
                ? latencyDelta >= 0
                  ? `${latencyDelta}% faster`
                  : `${Math.abs(latencyDelta)}% slower`
                : 'per turn'
            }
            subtitle={`Full History median: ${Math.round(fullLatency)} ms`}
            icon={Clock}
            gradient="from-amber-400 to-orange-500"
            badgeClass="border-amber-400/35 bg-amber-500/10 text-amber-300"
          />
        </div>

        {/* 4 Comparison Bar Charts */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard title="Avg Prompt Tokens per Turn" subtitle="Lower is cheaper & faster">
            <ResponsiveContainer width="100%" height={235}>
              <BarChart data={chartData} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
                <BarGradientDefs />
                <CartesianGrid strokeDasharray="4 4" stroke="rgba(255,255,255,0.07)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip unit=" tok" />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Bar dataKey="avg_prompt_tokens" radius={[8, 8, 0, 0]} maxBarSize={56}>
                  {chartData.map((entry) => (
                    <Cell key={entry.id} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard
            title="Estimated Cost per 1K Turns (USD)"
            subtitle="Computed from measured Gemini input + output tokens"
          >
            <ResponsiveContainer width="100%" height={235}>
              <BarChart data={chartData} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
                <BarGradientDefs />
                <CartesianGrid strokeDasharray="4 4" stroke="rgba(255,255,255,0.07)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip prefix="$" />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Bar dataKey="cost_1k" radius={[8, 8, 0, 0]} maxBarSize={56}>
                  {chartData.map((entry) => (
                    <Cell key={entry.id} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard
            title="Median Turn Latency (ms)"
            subtitle="Median successful-attempt API latency across 5 probes"
          >
            <ResponsiveContainer width="100%" height={235}>
              <BarChart data={chartData} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
                <BarGradientDefs />
                <CartesianGrid strokeDasharray="4 4" stroke="rgba(255,255,255,0.07)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip unit=" ms" />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Bar dataKey="median_latency_ms" radius={[8, 8, 0, 0]} maxBarSize={56}>
                  {chartData.map((entry) => (
                    <Cell key={entry.id} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard
            title="Constraint Survival Rate (%)"
            subtitle="% of 5 Session-1 hard constraints respected"
          >
            <ResponsiveContainer width="100%" height={235}>
              <BarChart data={chartData} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
                <BarGradientDefs />
                <CartesianGrid strokeDasharray="4 4" stroke="rgba(255,255,255,0.07)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip unit="%" />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Bar dataKey="constraint_survival_pct" radius={[8, 8, 0, 0]} maxBarSize={56}>
                  {chartData.map((entry) => (
                    <Cell key={entry.id} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* Constraint Survival Matrix Scorecard */}
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0D1220] shadow-xl">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-bold text-white">Constraint Survival Matrix</h2>
              <p className="text-xs text-slate-400">
                Turn-by-turn verification across all 5 explicit user constraints planted in Session 1
              </p>
            </div>
            <Zap className="h-4 w-4 text-cyan-400" />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-[#080B14] text-slate-400">
                  <th className="px-5 py-3 font-semibold">Planted Constraint</th>
                  {enrichedStrategies.map((s) => (
                    <th key={s.strategy_id} className="px-4 py-3 text-center font-semibold">
                      <span
                        className={
                          s.strategy_id === 'keelmind_audited' ? 'text-cyan-300' : 'text-slate-300'
                        }
                      >
                        {SHORT_NAMES[s.strategy_id] || s.strategy_name}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {constraints.map((c) => (
                  <tr key={c.id} className="transition hover:bg-white/[0.03]">
                    <td className="px-5 py-3 font-medium text-slate-100">{c.label}</td>
                    {enrichedStrategies.map((s) => {
                      const passed = Boolean(s.constraint_matrix?.[c.id])
                      return (
                        <td key={`${c.id}-${s.strategy_id}`} className="px-4 py-3 text-center">
                          {passed ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-emerald-300">
                              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                              PASS
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-rose-300">
                              <XCircle className="h-3 w-3 text-rose-400" />
                              DRIFTED
                            </span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}

                {/* Summary Scorecard Footer */}
                <tr className="border-t border-white/15 bg-[#080B14] font-mono text-[11px] tabular-nums">
                  <td className="px-5 py-3.5 font-sans font-semibold text-slate-300">
                    Survival Rate · Quality Score
                  </td>
                  {enrichedStrategies.map((s) => (
                    <td key={`score-${s.strategy_id}`} className="px-4 py-3.5 text-center text-slate-200">
                      <span
                        className={`font-bold ${
                          s.computedSurvivalPct === 100
                            ? 'text-emerald-300'
                            : s.computedSurvivalPct >= 80
                            ? 'text-cyan-300'
                            : 'text-rose-300'
                        }`}
                      >
                        {s.computedSurvivalPct}% ({s.computedPassCount}/{constraints.length})
                      </span>
                      <span className="text-slate-600"> · </span>
                      <span className="text-indigo-300">{s.answer_quality_score}/10</span>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  )
}

function KpiCard({ title, value, delta, subtitle, icon: Icon, gradient, badgeClass }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0D1220] p-4 shadow-lg">
      <div className={`pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r ${gradient}`} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-400">{title}</span>
        <Icon className="h-4 w-4 text-slate-400" />
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="font-mono text-2xl font-extrabold tracking-tight tabular-nums text-white">
          {value}
        </span>
        {delta && (
          <span className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${badgeClass}`}>
            {delta}
          </span>
        )}
      </div>
      <p className="mt-1.5 text-[11px] tabular-nums text-slate-400">{subtitle}</p>
    </div>
  )
}

function ChartCard({ title, subtitle, children }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#0D1220] p-4 shadow-lg">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <p className="text-[11px] text-slate-400">{subtitle}</p>
      </div>
      {children}
    </div>
  )
}
