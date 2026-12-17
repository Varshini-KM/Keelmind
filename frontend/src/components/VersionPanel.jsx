import React, { useEffect, useState } from 'react'
import {
  GitBranch,
  GitMerge,
  RotateCcw,
  AlertTriangle,
  X,
  PanelLeftClose,
} from 'lucide-react'
import { formatMemoryLabel } from '../utils/formatLabels'

function shortenTopic(topic) {
  if (!topic) return 'Snapshot'
  return String(topic).replace(/^Session\s+\d+\s*-\s*/i, '')
}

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
  onCollapse,
}) {
  const [selectedVersionId, setSelectedVersionId] = useState(activeVersionId)
  const [showBranchForm, setShowBranchForm] = useState(false)
  const [branchName, setBranchName] = useState('')

  useEffect(() => {
    setSelectedVersionId(activeVersionId)
  }, [activeVersionId])

  const branchNames = Object.keys(branches || {})
  const mergeableSources = branchNames.filter((b) => b !== activeBranch)
  const [sourceBranch, setSourceBranch] = useState('')

  const effectiveSource =
    sourceBranch && mergeableSources.includes(sourceBranch)
      ? sourceBranch
      : mergeableSources[0] || ''

  const targetVersionId = selectedVersionId || activeVersionId

  const submitBranch = async (e) => {
    e.preventDefault()
    if (!branchName.trim()) return
    await onBranch(targetVersionId, branchName.trim())
    setBranchName('')
    setShowBranchForm(false)
  }

  return (
    <aside className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      {/* Header */}
      <div className="shrink-0 border-b border-slate-100 px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
            VERSION COMMIT RAIL
          </h2>
          <div className="flex items-center gap-1.5">
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#64748B]">
              {versions.length} snapshots
            </span>
            {onCollapse && (
              <button
                type="button"
                onClick={onCollapse}
                title="Collapse Version Commit Rail"
                aria-label="Collapse Version Commit Rail"
                className="rounded-md p-1 text-[#64748B] transition hover:bg-slate-100 hover:text-[#0F172A]"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-medium text-[#2563EB]">
            <GitBranch className="h-3 w-3" />
            {activeBranch} @{activeVersionId}
          </span>
          {branchNames
            .filter((bName) => bName !== activeBranch)
            .map((bName) => (
              <button
                key={bName}
                type="button"
                onClick={() => onRollback(branches[bName])}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-[#64748B] transition hover:text-[#0F172A]"
                title={`Switch to ${bName} (${branches[bName]})`}
              >
                <GitBranch className="h-3 w-3" />
                {bName} @{branches[bName]}
              </button>
            ))}
        </div>
      </div>

      {/* Conflict Alert Banner */}
      {mergeConflicts && mergeConflicts.length > 0 && (
        <div className="mx-3 mt-3 max-h-44 shrink-0 overflow-y-auto rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-[#B45309]">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" />
              <span>Merge Conflicts ({mergeConflicts.length})</span>
            </div>
            <button
              type="button"
              onClick={onDismissConflicts}
              className="rounded p-0.5 text-[#B45309]/70 hover:bg-[#B45309]/10 hover:text-[#B45309]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-2 space-y-1.5">
            {mergeConflicts.map((c) => (
              <div
                key={c.conflict_id}
                className="rounded-lg border border-[#FDE68A] bg-white p-2 text-[11px]"
              >
                <div className="flex items-center justify-between font-medium text-[#B45309]">
                  <span>{c.type}</span>
                  <span title={c.item_id}>{formatMemoryLabel(c.item_id)}</span>
                </div>
                <p className="mt-1 text-[#334155]">{c.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Airy Vertical Timeline */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5">
        <div className="relative space-y-1">
          {versions.map((ver, index) => {
            const isActive = ver.version_id === activeVersionId
            const isSelected = ver.version_id === targetVersionId
            const isLast = index === versions.length - 1
            const isForked = ver.branch_name !== 'main'

            const silentlyDropped = (ver.loss_report || []).filter(
              (lr) => lr.status === 'silently_dropped'
            )
            const hasSilentLoss = silentlyDropped.length > 0

            const dotClass = isActive
              ? 'bg-[#2563EB] ring-4 ring-[#DBEAFE]'
              : hasSilentLoss
              ? 'bg-[#DC2626] ring-4 ring-[#FEE2E2]'
              : 'bg-[#10B981] ring-4 ring-[#ECFDF5]'

            return (
              <button
                key={ver.version_id}
                type="button"
                onClick={() => setSelectedVersionId(ver.version_id)}
                className={`group relative flex w-full items-start gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${
                  isSelected
                    ? 'bg-[#F8FAFC] ring-1 ring-slate-200'
                    : 'hover:bg-slate-50/80'
                }`}
              >
                {/* Vertical Line + Dot */}
                <div className="relative flex w-5 shrink-0 flex-col items-center pt-1">
                  <span className={`relative z-10 h-2.5 w-2.5 rounded-full ${dotClass}`} />
                  {!isLast && (
                    <span className="mt-1.5 h-10 w-px bg-[#E2E8F0]" />
                  )}
                </div>

                {/* Version Summary */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] font-semibold text-[#0F172A]">
                      {ver.version_id} · {shortenTopic(ver.topic)}
                    </span>
                    {hasSilentLoss && (
                      <span className="shrink-0 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-semibold text-[#B45309]">
                        {silentlyDropped.length} missing
                      </span>
                    )}
                  </div>

                  <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
                    <span className="truncate">
                      {isForked ? `${ver.branch_name} · ` : ''}
                      {ver.audit_enabled ? 'Audit ON' : 'Audit OFF'}
                      {isActive ? ' · Active' : ''}
                    </span>
                    <span className="shrink-0 tabular-nums opacity-75 transition group-hover:opacity-100">
                      {ver.token_counts?.compressed_tokens ?? 0} tok
                    </span>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Single Clean Action Bar at Bottom */}
      <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3">
        <div className="mb-2 flex items-center justify-between text-[11px] text-[#64748B]">
          <span>
            Selected: <strong className="font-semibold text-[#0F172A]">{targetVersionId}</strong>
          </span>
          {targetVersionId === activeVersionId && (
            <span className="font-medium text-[#2563EB]">Active snapshot</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={targetVersionId === activeVersionId || Boolean(busyAction)}
            onClick={() => onRollback(targetVersionId)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] transition hover:bg-slate-50 disabled:cursor-default disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#64748B]" />
            Rollback
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => {
              setShowBranchForm((v) => !v)
              setBranchName(`fix-${targetVersionId}`)
            }}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#2563EB] transition hover:bg-[#DBEAFE] disabled:opacity-40"
          >
            <GitBranch className="h-3.5 w-3.5" />
            Branch
          </button>
        </div>

        {showBranchForm && (
          <form onSubmit={submitBranch} className="mt-2 flex items-center gap-1.5">
            <input
              type="text"
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              placeholder="branch-name"
              className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-xs text-[#0F172A] placeholder-[#64748B] focus:border-[#2563EB] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#2563EB] px-3 py-1 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
            >
              Fork
            </button>
          </form>
        )}

        {/* Subtle Merge Branch Control */}
        <div className="mt-2.5 border-t border-slate-100 pt-2.5">
          {mergeableSources.length === 0 ? (
            <p className="text-center text-[11px] text-[#64748B]">
              Branch from any version to merge changes into <span className="font-medium text-[#334155]">{activeBranch}</span>
            </p>
          ) : (
            <div className="flex items-center gap-2">
              <select
                value={effectiveSource}
                onChange={(e) => setSourceBranch(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              >
                {mergeableSources.map((b) => (
                  <option key={b} value={b}>
                    {b} ({branches[b]})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!effectiveSource || Boolean(busyAction)}
                onClick={() => onMerge(effectiveSource, activeBranch)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                <GitMerge className="h-3.5 w-3.5" />
                Merge Branch
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}
