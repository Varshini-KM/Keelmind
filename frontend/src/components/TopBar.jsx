import React, { useState } from 'react'
import {
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  RotateCcw,
  GitBranch,
  Layers,
  BarChart3,
  Cpu,
  Loader2,
} from 'lucide-react'

export const MODEL_OPTIONS = [
  { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite (Fast)', provider: 'gemini' },
  { id: 'gemini-3.8-flash', label: 'gemini-3.8-flash', provider: 'gemini' },
  { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen', provider: 'gemini' },
  { id: 'gemini-3.5-flash', label: 'gemini-3.5-flash', provider: 'gemini' },
  { id: 'gemini-4-carbon', label: 'gemini-4-carbon', provider: 'gemini' },
  { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro', provider: 'gemini' },
  { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B (Groq)', provider: 'groq' },
  { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B (Groq)', provider: 'groq' },
]

export default function TopBar({
  activeBranch,
  activeVersionId,
  activeView,
  onChangeView,
  model,
  onChangeModel,
  auditEnabled,
  onToggleAudit,
  onCompact,
  onReset,
  busyAction,
}) {
  const [showCompactModal, setShowCompactModal] = useState(false)
  const [compactTopic, setCompactTopic] = useState('Session Compaction')

  const handleCompactSubmit = async (e) => {
    e.preventDefault()
    setShowCompactModal(false)
    await onCompact(compactTopic.trim() || 'Session Compaction')
  }

  return (
    <header className="relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#080B14]/90 px-4 py-2.5 backdrop-blur-md">
      {/* Left: Brand + Active Pointer + Segmented View Tabs */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2.5">
          <div className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 via-sky-500 to-indigo-600 shadow-[0_0_18px_rgba(34,211,238,0.28)]">
            <svg
              viewBox="0 0 24 24"
              className="h-4.5 w-4.5 text-[#06080F]"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v18M5 8l7-5 7 5M5 16l7 5 7-5" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-white">Keelmind</span>
              <span className="inline-flex items-center gap-1 rounded-md border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-cyan-300">
                <GitBranch className="h-3 w-3 text-cyan-400" />
                {activeBranch} @ {activeVersionId}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Audited, Versioned Context Memory</p>
          </div>
        </div>

        {/* Segmented View Tabs */}
        <nav className="ml-1 flex items-center rounded-lg border border-white/10 bg-[#06080F] p-0.5">
          <button
            type="button"
            onClick={() => onChangeView('studio')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              activeView === 'studio'
                ? 'bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 text-white shadow-inner ring-1 ring-white/10'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-cyan-400" />
            Memory Studio
          </button>
          <button
            type="button"
            onClick={() => onChangeView('benchmarks')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              activeView === 'benchmarks'
                ? 'bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 text-white shadow-inner ring-1 ring-white/10'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5 text-indigo-400" />
            Evaluation Benchmarks
          </button>
        </nav>
      </div>

      {/* Right: Model Switcher + Audit Toggle + Compact + Reset */}
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Model Switcher */}
        <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0D1220] px-2.5 py-1.5">
          <Cpu className="h-3.5 w-3.5 text-cyan-400/80" />
          <label htmlFor="model-select" className="text-[11px] font-medium text-slate-400">
            Model
          </label>
          <select
            id="model-select"
            value={model}
            onChange={(e) => onChangeModel(e.target.value)}
            className="cursor-pointer bg-transparent font-mono text-xs text-slate-100 focus:outline-none"
          >
            {MODEL_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-[#0D1220] text-slate-100">
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Audit Mode Pill Toggle */}
        <button
          type="button"
          onClick={onToggleAudit}
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
            auditEnabled
              ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300 shadow-[0_0_18px_rgba(16,185,129,0.2)]'
              : 'border-rose-500/50 bg-rose-500/15 text-rose-300 shadow-[0_0_18px_rgba(244,63,94,0.2)]'
          }`}
          title="Toggle Constraint Auditor on compaction and chat checks"
        >
          {auditEnabled ? (
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
          )}
          <span>Audit Mode: {auditEnabled ? 'ON' : 'OFF'}</span>
          <span
            className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition ${
              auditEnabled ? 'justify-end bg-emerald-500' : 'justify-start bg-rose-500/70'
            }`}
          >
            <span className="h-3 w-3 rounded-full bg-white shadow" />
          </span>
        </button>

        {/* Compact Now */}
        <div className="relative">
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => setShowCompactModal((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-600 px-3 py-1.5 text-xs font-semibold text-white shadow-[0_0_16px_rgba(99,102,241,0.3)] transition hover:from-indigo-500 hover:to-cyan-500 disabled:opacity-50"
          >
            {busyAction === 'compact' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Compact Now
          </button>

          {showCompactModal && (
            <form
              onSubmit={handleCompactSubmit}
              className="absolute right-0 mt-2 w-72 rounded-xl border border-white/15 bg-[#0D1220]/95 p-3.5 shadow-2xl backdrop-blur-xl"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Create Compacted Snapshot</span>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    auditEnabled
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  Audit {auditEnabled ? 'ON' : 'OFF'}
                </span>
              </div>
              <input
                type="text"
                value={compactTopic}
                onChange={(e) => setCompactTopic(e.target.value)}
                placeholder="Snapshot topic label..."
                className="mb-3 w-full rounded-lg border border-white/10 bg-[#06080F] px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCompactModal(false)}
                  className="rounded-md px-2.5 py-1 text-xs text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  Run Compaction
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Reset Demo */}
        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={onReset}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0D1220] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/[0.06] disabled:opacity-50"
        >
          {busyAction === 'reset' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RotateCcw className="h-3.5 w-3.5 text-slate-400" />
          )}
          Reset Demo
        </button>
      </div>
    </header>
  )
}
