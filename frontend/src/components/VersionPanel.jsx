import React, { useState } from 'react'
import {
  GitCommit,
  GitBranch,
  GitMerge,
  RotateCcw,
  AlertTriangle,
  ShieldCheck,
  ShieldOff,
  X,
} from 'lucide-react'
import { formatMemoryLabel } from '../utils/formatLabels'

export default function VersionPanel({
  versions,
  branches,
  activeVersionId,
  activeBranch,
  onRollback,
  onBranch,
  onMerge,
  mergeConflicts,
  onDismissConflicts,
  busyAction,
}) {
  const [branchingFromId, setBranchingFromId] = useState(null)
  const [branchName, setBranchName] = useState('')
  const branchNames = Object.keys(branches || {})
  const mergeableSources = branchNames.filter((b) => b !== activeBranch)
  const [sourceBranch, setSourceBranch] = useState('')

  const effectiveSource =
    sourceBranch && mergeableSources.includes(sourceBranch)
      ? sourceBranch
      : mergeableSources[0] || ''

  const submitBranch = async (e, versionId) => {
    e.preventDefault()
    if (!branchName.trim()) return
    await onBranch(versionId, branchName.trim())
    setBranchName('')
    setBranchingFromId(null)
  }

  return (
    <aside className="flex h-full min-h-0 flex-col overflow-hidden border-r border-white/10 bg-[#080B14]">
      {/* Header */}
      <div className="shrink-0 border-b border-white/10 px-4 py-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <GitCommit className="h-4 w-4 text-cyan-400" />
            Memory History
          </h2>
          <span className="rounded-md border border-white/10 bg-[#0D1220] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-400">
            {versions.length} snapshots
          </span>
        </div>

        {/* Active Branch Pills */}
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {branchNames.map((bName) => {
            const isActive = bName === activeBranch
            return (
              <button
                key={bName}
                type="button"
                onClick={() => onRollback(branches[bName])}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] tabular-nums transition ${
                  isActive
                    ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.18)]'
                    : 'border-white/10 bg-[#0D1220] text-slate-400 hover:border-white/20 hover:text-slate-200'
                }`}
                title={`Jump to head of ${bName} (${branches[bName]})`}
              >
                <GitBranch className="h-3 w-3" />
                {bName}
                <span className="text-[10px] opacity-75">@{branches[bName]}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Conflict Alert Banner */}
      {mergeConflicts && mergeConflicts.length > 0 && (
        <div className="mx-3 mt-3 max-h-48 shrink-0 overflow-y-auto rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 text-xs shadow-[0_0_20px_rgba(245,158,11,0.15)]">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>Merge Conflicts Detected ({mergeConflicts.length})</span>
            </div>
            <button
              type="button"
              onClick={onDismissConflicts}
              className="rounded p-0.5 text-amber-300/70 hover:bg-amber-500/20 hover:text-amber-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-2 space-y-2">
            {mergeConflicts.map((c) => (
              <div
                key={c.conflict_id}
                className="rounded-lg border border-amber-500/30 bg-[#06080F]/90 p-2 text-[11px]"
              >
                <div className="flex items-center justify-between font-mono text-[10px] text-amber-300">
                  <span>{c.type}</span>
                  <span title={c.item_id}>{formatMemoryLabel(c.item_id)}</span>
                </div>
                <p className="mt-1 text-slate-200">{c.reason}</p>
                <p className="mt-1 text-[10px] text-amber-200/80">{c.resolution}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Interactive SVG Commit Rail Timeline */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3">
        <div className="space-y-2.5">
          {versions.map((ver, index) => {
            const isActive = ver.version_id === activeVersionId
            const isFirst = index === 0
            const isLast = index === versions.length - 1
            const isForkedBranch = ver.branch_name !== 'main'
            const isMerge = Boolean(ver.second_parent_id)

            const silentlyDropped = (ver.loss_report || []).filter(
              (lr) => lr.status === 'silently_dropped'
            )
            const autoRestored = (ver.loss_report || []).filter(
              (lr) => lr.status === 'auto_restored'
            )
            const hasSilentLoss = silentlyDropped.length > 0
            const hasAutoRestore = autoRestored.length > 0

            const nodeColor = hasSilentLoss
              ? '#F43F5E'
              : isActive
              ? '#22D3EE'
              : isForkedBranch
              ? '#818CF8'
              : '#475569'

            const railX = isForkedBranch ? 22 : 10

            return (
              <div key={ver.version_id} className="relative flex items-stretch gap-2">
                {/* SVG Commit Rail Column */}
                <div className="relative w-7 shrink-0">
                  <svg
                    className="h-full w-7 overflow-visible"
                    viewBox="0 0 28 100"
                    preserveAspectRatio="none"
                  >
                    {/* Main Trunk Vertical Line */}
                    <line
                      x1="10"
                      y1={isFirst ? '22' : '0'}
                      x2="10"
                      y2={isLast && !isForkedBranch ? '22' : '100'}
                      stroke="rgba(148, 163, 184, 0.25)"
                      strokeWidth="2"
                    />
                    {/* Branch Curve from Main Rail to Indented Branch Rail */}
                    {isForkedBranch && (
                      <path
                        d="M 10 0 C 10 14, 22 10, 22 22 L 22 100"
                        fill="none"
                        stroke="rgba(99, 102, 241, 0.55)"
                        strokeWidth="2"
                      />
                    )}
                    {/* Merge Return Curve */}
                    {isMerge && (
                      <path
                        d="M 22 0 C 22 14, 10 10, 10 22"
                        fill="none"
                        stroke="rgba(34, 211, 238, 0.65)"
                        strokeWidth="2"
                        strokeDasharray="3 2"
                      />
                    )}
                  </svg>

                  {/* Glowing Commit Node Dot */}
                  <div
                    style={{ left: `${railX}px`, top: '16px' }}
                    className="absolute -translate-x-1/2"
                  >
                    {isActive && (
                      <span className="absolute -inset-1.5 animate-ping rounded-full bg-cyan-400/40" />
                    )}
                    {hasSilentLoss && !isActive && (
                      <span className="absolute -inset-1 animate-pulse rounded-full bg-rose-500/35" />
                    )}
                    <span
                      style={{ backgroundColor: nodeColor }}
                      className={`relative block h-3 w-3 rounded-full ring-4 ring-[#080B14] ${
                        hasSilentLoss
                          ? 'shadow-[0_0_12px_rgba(244,63,94,0.85)]'
                          : isActive
                          ? 'shadow-[0_0_12px_rgba(34,211,238,0.9)]'
                          : ''
                      }`}
                    />
                  </div>
                </div>

                {/* Version Snapshot Card */}
                <div
                  className={`min-w-0 flex-1 rounded-xl border p-3 transition ${
                    isActive
                      ? 'border-cyan-400/50 bg-[#0D1426] shadow-[0_0_20px_rgba(34,211,238,0.1)]'
                      : hasSilentLoss
                      ? 'border-rose-500/35 bg-[#120E19] shadow-[0_0_16px_rgba(244,63,94,0.1)] hover:border-rose-500/60'
                      : 'border-white/10 bg-[#0D1220] hover:border-white/20'
                  }`}
                >
                  {/* Top Row */}
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-bold tabular-nums text-white">
                        {ver.version_id}
                      </span>
                      <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                        {ver.branch_name}
                      </span>
                      {ver.parent_id && (
                        <span className="font-mono text-[10px] tabular-nums text-slate-500">
                          ← {ver.parent_id}
                          {ver.second_parent_id ? `+${ver.second_parent_id}` : ''}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {hasSilentLoss && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full border border-rose-500/45 bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-rose-200 shadow-[0_0_10px_rgba(244,63,94,0.25)]"
                          title={`${silentlyDropped.length} silently dropped constraint(s)`}
                        >
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />
                          {silentlyDropped.length} lost
                        </span>
                      )}
                      {!hasSilentLoss && hasAutoRestore && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-300">
                          restored
                        </span>
                      )}
                      {isActive && (
                        <span className="rounded-full border border-cyan-400/40 bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-200">
                          Active
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Topic */}
                  <p className="mt-1.5 text-xs font-medium leading-snug text-slate-200">
                    {ver.topic}
                  </p>

                  {/* Meta Row */}
                  <div className="mt-2 flex items-center justify-between text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        ver.audit_enabled ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {ver.audit_enabled ? (
                        <ShieldCheck className="h-3 w-3" />
                      ) : (
                        <ShieldOff className="h-3 w-3" />
                      )}
                      Audit {ver.audit_enabled ? 'ON' : 'OFF'}
                    </span>

                    <span className="font-mono text-[10px] tabular-nums text-slate-400">
                      {ver.token_counts?.compressed_tokens ?? 0} /{' '}
                      {ver.token_counts?.full_history_tokens ?? 0} tok
                    </span>
                  </div>

                  {/* Actions */}
                  <div className="mt-2.5 flex items-center gap-1.5 border-t border-white/10 pt-2">
                    <button
                      type="button"
                      disabled={isActive || Boolean(busyAction)}
                      onClick={() => onRollback(ver.version_id)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/[0.08] disabled:cursor-default disabled:opacity-35"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Rollback
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => {
                        setBranchingFromId(
                          branchingFromId === ver.version_id ? null : ver.version_id
                        )
                        setBranchName(`fix-${ver.version_id}`)
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-indigo-400/50 hover:bg-indigo-500/15 hover:text-indigo-200 disabled:opacity-40"
                    >
                      <GitBranch className="h-3 w-3" />
                      Branch
                    </button>
                  </div>

                  {/* Inline Branch Form */}
                  {branchingFromId === ver.version_id && (
                    <form
                      onSubmit={(e) => submitBranch(e, ver.version_id)}
                      className="mt-2 flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={branchName}
                        onChange={(e) => setBranchName(e.target.value)}
                        placeholder="branch-name"
                        className="min-w-0 flex-1 rounded-md border border-white/15 bg-[#06080F] px-2 py-1 font-mono text-[11px] text-slate-100 focus:border-cyan-400 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
                      >
                        Fork
                      </button>
                    </form>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Merge Branch Control */}
      <div className="shrink-0 border-t border-white/10 bg-[#0A0E1A] p-3">
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-300">
          <span className="flex items-center gap-1.5">
            <GitMerge className="h-3.5 w-3.5 text-cyan-400" />
            Merge Branch
          </span>
          <span className="font-mono text-[10px] text-slate-400">into {activeBranch}</span>
        </div>

        {mergeableSources.length === 0 ? (
          <p className="text-[11px] text-slate-500">
            Fork a branch from any version above to enable merging.
          </p>
        ) : (
          <div className="flex items-center gap-2">
            <select
              value={effectiveSource}
              onChange={(e) => setSourceBranch(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#06080F] px-2 py-1.5 font-mono text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              {mergeableSources.map((b) => (
                <option key={b} value={b} className="bg-[#0D1220]">
                  {b} (@{branches[b]})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!effectiveSource || Boolean(busyAction)}
              onClick={() => onMerge(effectiveSource, activeBranch)}
              className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-cyan-600 to-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:from-cyan-500 hover:to-indigo-500 disabled:opacity-50"
            >
              <GitMerge className="h-3.5 w-3.5" />
              Merge
            </button>
          </div>
        )}
      </div>
    </aside>
  )
}
