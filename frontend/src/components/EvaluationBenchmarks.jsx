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
  full_history: '#94A3B8',
  sliding_window: '#CBD5E1',
  rolling_summary_no_audit: '#B0BEC5',
  keelmind_audited: '#2563EB',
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
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-[#0F172A]">{label}</p>
      <p className="mt-0.5 text-sm font-bold tabular-nums text-[#2563EB]">
        {prefix}
        {payload[0].value}
        {unit}
      </p>
    </div>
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
      <main className="flex flex-1 min-h-0 items-center justify-center bg-[#F4F7FA] text-[#64748B]">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
          Loading evaluation benchmarks...
        </div>
      </main>
    )
  }

  if (error && !data) {
    return (
      <main className="flex flex-1 min-h-0 items-center justify-center bg-[#F4F7FA] p-6">
        <div className="max-w-md rounded-2xl border border-[#FECACA] bg-white p-6 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <AlertCircle className="mx-auto h-8 w-8 text-[#DC2626]" />
          <h2 className="mt-3 text-base font-bold text-[#0F172A]">Benchmarks Unavailable</h2>
          <p className="mt-1.5 text-xs text-[#64748B]">{error}</p>
          <button
            type="button"
            onClick={loadBenchmarks}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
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
    fill: STRATEGY_COLORS[s.strategy_id] || '#CBD5E1',
  }))

  return (
    <main className="flex-1 min-h-0 overflow-y-auto bg-[#F4F7FA] p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Header Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                  <Award className="h-3.5 w-3.5" />
                  Live Measured Evaluation
                </span>
                <span className="text-xs text-[#64748B]">
                  {data.conversation_messages} seed messages + {data.verification_turns} constraint
                  probes · {data.model}
                </span>
              </div>
              <h1 className="mt-2 text-xl font-bold tracking-tight text-[#0F172A]">
                Keelmind vs Baseline Context Strategies
              </h1>
              <p className="mt-1 text-xs text-[#64748B]">
                Generated {data.generated_at?.replace('T', ' ').replace('Z', ' UTC')} · Concise
                2-sentence budget (max 140 output tokens) across all 4 strategies.
              </p>
            </div>

            <button
              type="button"
              disabled={running}
              onClick={handleRerun}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_1px_2px_rgba(37,99,235,0.25)] transition hover:bg-[#1D4ED8] disabled:opacity-50"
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
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#DC2626]">
            {error}
          </div>
        )}

        {/* 4 KPI Cards with Soft Colored Icon Pills */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            title="Token Reduction"
            value={`${summary.token_reduction_pct ?? 0}%`}
            delta="vs Full History"
            subtitle={`${keelStrategy?.avg_prompt_tokens ?? 0} vs ${fullStrategy?.avg_prompt_tokens ?? 0} avg tok`}
            icon={TrendingDown}
            iconBoxClass="bg-[#EFF6FF] text-[#2563EB]"
            badgeClass="border-[#BFDBFE] bg-[#EFF6FF] text-[#2563EB]"
          />
          <KpiCard
            title="Cost Saved"
            value={`${summary.cost_saved_pct ?? 0}%`}
            delta="per 1K turns"
            subtitle={`$${keelStrategy?.estimated_cost_usd_per_1k_turns ?? 0} vs $${fullStrategy?.estimated_cost_usd_per_1k_turns ?? 0}`}
            icon={DollarSign}
            iconBoxClass="bg-[#ECFDF5] text-[#059669]"
            badgeClass="border-[#A7F3D0] bg-[#ECFDF5] text-[#059669]"
          />
          <KpiCard
            title="Constraint Survival"
            value={`${keelStrategy?.computedSurvivalPct ?? summary.keelmind_constraint_survival_pct ?? 0}%`}
            delta={`${keelStrategy?.computedPassCount ?? 5}/${constraints.length} intact`}
            subtitle={`Quality ${summary.keelmind_quality_score ?? 0}/10 · Audit ON`}
            icon={ShieldCheck}
            iconBoxClass="bg-[#ECFDF5] text-[#059669]"
            badgeClass="border-[#A7F3D0] bg-[#ECFDF5] text-[#059669]"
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
            iconBoxClass="bg-[#FFFBEB] text-[#B45309]"
            badgeClass="border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
          />
        </div>

        {/* 4 Comparison Bar Charts */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard title="Avg Prompt Tokens per Turn" subtitle="Lower is cheaper & faster">
            <ResponsiveContainer width="100%" height={235}>
              <BarChart data={chartData} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="4 4" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip unit=" tok" />} cursor={{ fill: 'rgba(15,23,42,0.03)' }} />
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
                <CartesianGrid strokeDasharray="4 4" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip prefix="$" />} cursor={{ fill: 'rgba(15,23,42,0.03)' }} />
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
                <CartesianGrid strokeDasharray="4 4" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip unit=" ms" />} cursor={{ fill: 'rgba(15,23,42,0.03)' }} />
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
                <CartesianGrid strokeDasharray="4 4" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip unit="%" />} cursor={{ fill: 'rgba(15,23,42,0.03)' }} />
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
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">Constraint Survival Matrix</h2>
              <p className="text-xs text-[#64748B]">
                Turn-by-turn verification across all 5 explicit user rules planted in Session 1
              </p>
            </div>
            <Zap className="h-4 w-4 text-[#2563EB]" />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F8FAFC] text-[#64748B]">
                  <th className="px-5 py-3 font-semibold">Planted Rule</th>
                  {enrichedStrategies.map((s) => (
                    <th key={s.strategy_id} className="px-4 py-3 text-center font-semibold">
                      <span
                        className={
                          s.strategy_id === 'keelmind_audited'
                            ? 'font-bold text-[#2563EB]'
                            : 'text-[#0F172A]'
                        }
                      >
                        {SHORT_NAMES[s.strategy_id] || s.strategy_name}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {constraints.map((c) => (
                  <tr key={c.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-medium text-[#0F172A]">{c.label}</td>
                    {enrichedStrategies.map((s) => {
                      const passed = Boolean(s.constraint_matrix?.[c.id])
                      return (
                        <td key={`${c.id}-${s.strategy_id}`} className="px-4 py-3 text-center">
                          {passed ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#059669]">
                              <CheckCircle2 className="h-3 w-3 text-[#10B981]" />
                              PASS
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#DC2626]">
                              <XCircle className="h-3 w-3 text-[#DC2626]" />
                              DRIFTED
                            </span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}

                {/* Summary Scorecard Footer */}
                <tr className="border-t border-slate-200 bg-[#F8FAFC] text-xs tabular-nums">
                  <td className="px-5 py-3.5 font-semibold text-[#0F172A]">
                    Survival Rate · Quality Score
                  </td>
                  {enrichedStrategies.map((s) => (
                    <td key={`score-${s.strategy_id}`} className="px-4 py-3.5 text-center text-[#0F172A]">
                      <span
                        className={`font-bold ${
                          s.computedSurvivalPct === 100
                            ? 'text-[#059669]'
                            : s.computedSurvivalPct >= 80
                            ? 'text-[#2563EB]'
                            : 'text-[#DC2626]'
                        }`}
                      >
                        {s.computedSurvivalPct}% ({s.computedPassCount}/{constraints.length})
                      </span>
                      <span className="text-[#64748B]"> · </span>
                      <span className="text-[#64748B]">{s.answer_quality_score}/10</span>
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

function KpiCard({ title, value, delta, subtitle, icon: Icon, iconBoxClass, badgeClass }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#64748B]">{title}</span>
        <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${iconBoxClass}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="text-2xl font-bold tracking-tight tabular-nums text-[#0F172A]">
          {value}
        </span>
        {delta && (
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold tabular-nums ${badgeClass}`}>
            {delta}
          </span>
        )}
      </div>
      <p className="mt-1.5 text-[11px] tabular-nums text-[#64748B]">{subtitle}</p>
    </div>
  )
}

function ChartCard({ title, subtitle, children }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-[#0F172A]">{title}</h3>
        <p className="text-[11px] text-[#64748B]">{subtitle}</p>
      </div>
      {children}
    </div>
  )
}
