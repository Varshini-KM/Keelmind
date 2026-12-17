import React, { useState } from 'react'
import {
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  RotateCcw,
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
    <header className="relative z-30 shrink-0 border-b border-slate-200 bg-white">
      {/* Row 1: Brand + Audit Status + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] shadow-[0_1px_2px_rgba(37,99,235,0.25)]">
            <svg
              viewBox="0 0 24 24"
              className="h-4.5 w-4.5 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v18M5 8l7-5 7 5M5 16l7 5 7-5" />
            </svg>
          </div>
          <div className="flex items-center gap-3">
            <div>
              <span className="text-[15px] font-bold tracking-tight text-[#0F172A]">Keelmind</span>
              <p className="text-[11px] font-medium text-[#64748B]">AI Memory Guard</p>
            </div>

            {/* Audit Status Pill */}
            <button
              type="button"
              onClick={onToggleAudit}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                auditEnabled
                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#059669] hover:bg-[#D1FAE5]'
                  : 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]'
              }`}
              title="Toggle Constraint Auditor on compaction and chat checks"
            >
              {auditEnabled ? (
                <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5 text-[#F59E0B]" />
              )}
              <span>Audit: {auditEnabled ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <Cpu className="h-3.5 w-3.5 text-[#64748B]" />
            <label htmlFor="model-select" className="sr-only">
              Model
            </label>
            <select
              id="model-select"
              value={model}
              onChange={(e) => onChangeModel(e.target.value)}
              className="cursor-pointer bg-transparent text-xs font-medium text-[#0F172A] focus:outline-none"
            >
              {MODEL_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-white text-[#0F172A]">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Compact Button */}
          <div className="relative">
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => setShowCompactModal((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#2563EB] transition hover:bg-[#DBEAFE] disabled:opacity-50"
            >
              {busyAction === 'compact' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              Compact
            </button>

            {showCompactModal && (
              <form
                onSubmit={handleCompactSubmit}
                className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl"
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0F172A]">Create Snapshot</span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      auditEnabled
                        ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#059669]'
                        : 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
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
                  className="mb-3 w-full rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#0F172A] placeholder-[#64748B] focus:border-[#2563EB] focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCompactModal(false)}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium text-[#64748B] hover:text-[#0F172A]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#2563EB] px-3 py-1 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                  >
                    Run Compaction
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Quiet Reset Outline Button */}
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#334155] transition hover:bg-slate-50 disabled:opacity-50"
          >
            {busyAction === 'reset' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5 text-[#64748B]" />
            )}
            Reset
          </button>
        </div>
      </div>

      {/* Row 2: Slim Underline Tabs */}
      <nav className="flex items-center justify-between border-t border-slate-100 px-5">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => onChangeView('studio')}
            className={`inline-flex items-center gap-1.5 border-b-2 py-2 text-xs transition ${
              activeView === 'studio'
                ? 'border-[#2563EB] font-semibold text-[#2563EB]'
                : 'border-transparent font-medium text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Memory Studio
          </button>
          <button
            type="button"
            onClick={() => onChangeView('benchmarks')}
            className={`inline-flex items-center gap-1.5 border-b-2 py-2 text-xs transition ${
              activeView === 'benchmarks'
                ? 'border-[#2563EB] font-semibold text-[#2563EB]'
                : 'border-transparent font-medium text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Benchmarks
          </button>
        </div>

        <span className="text-[11px] font-medium text-[#64748B]">
          {activeBranch} · {activeVersionId}
        </span>
      </nav>
    </header>
  )
}
