import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  GitBranch,
  GitMerge,
  RotateCcw,
  AlertTriangle,
  X,
  PanelLeftClose,
  Search,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react'
import { formatMemoryLabel } from '../utils/formatLabels'
import { getVersionMissingCount } from '../utils/constraintStatus'

function shortenTopic(topic) {
  if (!topic) return 'Snapshot'
  return String(topic).replace(/^Session\s+\d+\s*-\s*/i, '')
}

const SEARCH_FILLER_WORDS = new Set(['and', 'or'])

function collectSearchStrings(value, out) {
  if (value == null) return
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed) out.push(trimmed)
    return
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    out.push(String(value))
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectSearchStrings(item, out)
    }
    return
  }
  if (typeof value === 'object') {
    for (const [key, val] of Object.entries(value)) {
      collectSearchStrings(val, out)
      if ((key === 'id' || key === 'constraint_id') && typeof val === 'string' && val.trim()) {
        const readable = formatMemoryLabel(val)
        if (readable) out.push(readable)
      }
    }
  }
}

function buildVersionSearchBlob(ver) {
  if (!ver) return ''
  const parts = [
    ver.version_id,
    ver.topic,
    shortenTopic(ver.topic),
    ver.branch_name,
    ver.created_at,
    ver.audit_enabled ? 'audit on' : 'audit off',
  ]
  collectSearchStrings(ver.loss_report, parts)
  collectSearchStrings(ver.items, parts)
  return parts.filter(Boolean).join(' ').toLowerCase()
}

function versionMatchesQuery(ver, rawQuery, searchBlobById) {
  const trimmed = String(rawQuery || '').trim().toLowerCase()
  if (!trimmed) return true

  const keywords = trimmed
    .split(/\s+/)
    .filter((token) => token && !SEARCH_FILLER_WORDS.has(token))

  if (keywords.length === 0) return true

  const blob = searchBlobById?.get(ver.version_id) ?? buildVersionSearchBlob(ver)
  return keywords.every((kw) => blob.includes(kw))
}

function findLastHealthyAncestor(startVersionId, versionsById, missingCountById) {
  if (!startVersionId) return null
  const startVer = versionsById.get(startVersionId)
  if (!startVer || (missingCountById.get(startVersionId) || 0) === 0) {
    return null
  }

  const visited = new Set([startVersionId])
  let currentParentId = startVer.parent_id

  while (currentParentId && !visited.has(currentParentId)) {
    visited.add(currentParentId)
    const candidate = versionsById.get(currentParentId)
    if (!candidate) break
    if ((missingCountById.get(candidate.version_id) || 0) === 0) {
      return candidate
    }
    currentParentId = candidate.parent_id
  }

  return null
}

export default function VersionPanel({
  versions,
  branches,
  constraintLedger,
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
  const [searchQuery, setSearchQuery] = useState('')
  const [driftOnly, setDriftOnly] = useState(false)
  const [foldHealthy, setFoldHealthy] = useState(true)
  const [expandedFoldKeys, setExpandedFoldKeys] = useState({})
  const [flashedVersionId, setFlashedVersionId] = useState(null)
  const [pendingScrollId, setPendingScrollId] = useState(null)
  const cardRefs = useRef({})

  useEffect(() => {
    setSelectedVersionId(activeVersionId)
  }, [activeVersionId])

  useEffect(() => {
    if (!flashedVersionId) return
    const timer = setTimeout(() => setFlashedVersionId(null), 1500)
    return () => clearTimeout(timer)
  }, [flashedVersionId])

  const branchNames = Object.keys(branches || {})
  const mergeableSources = branchNames.filter((b) => b !== activeBranch)
  const [sourceBranch, setSourceBranch] = useState('')

  const effectiveSource =
    sourceBranch && mergeableSources.includes(sourceBranch)
      ? sourceBranch
      : mergeableSources[0] || ''

  const targetVersionId = selectedVersionId || activeVersionId

  const { versionsById, missingCountById, driftCount, searchBlobById } = useMemo(() => {
    const byId = new Map()
    const missingById = new Map()
    const blobById = new Map()
    let totalDrift = 0
    for (const ver of versions || []) {
      byId.set(ver.version_id, ver)
      const count = getVersionMissingCount(ver, constraintLedger)
      missingById.set(ver.version_id, count)
      blobById.set(ver.version_id, buildVersionSearchBlob(ver))
      if (count > 0) totalDrift += 1
    }
    return {
      versionsById: byId,
      missingCountById: missingById,
      driftCount: totalDrift,
      searchBlobById: blobById,
    }
  }, [versions, constraintLedger])

  const lastHealthyAncestor = useMemo(
    () => findLastHealthyAncestor(targetVersionId, versionsById, missingCountById),
    [targetVersionId, versionsById, missingCountById]
  )

  const hasActiveFilter = Boolean(searchQuery.trim()) || driftOnly
  const canAutoFold = (versions?.length || 0) > 6 && !hasActiveFilter

  const filteredVersions = useMemo(() => {
    return (versions || []).filter((ver) => {
      if (driftOnly && (missingCountById.get(ver.version_id) || 0) === 0) {
        return false
      }
      if (!versionMatchesQuery(ver, searchQuery, searchBlobById)) {
        return false
      }
      return true
    })
  }, [versions, driftOnly, searchQuery, missingCountById, searchBlobById])

  const displayEntries = useMemo(() => {
    if (!canAutoFold || !foldHealthy) {
      return filteredVersions.map((ver) => ({ type: 'version', version: ver }))
    }

    const branchTipIds = new Set(Object.values(branches || {}))
    const isProtected = (ver, idx) =>
      idx === 0 ||
      idx === filteredVersions.length - 1 ||
      ver.version_id === activeVersionId ||
      ver.version_id === targetVersionId ||
      ver.version_id === flashedVersionId ||
      branchTipIds.has(ver.version_id) ||
      (missingCountById.get(ver.version_id) || 0) > 0

    const entries = []
    let buffer = []

    const flushBuffer = () => {
      if (buffer.length === 0) return
      const groupKey = `${buffer[0].version_id}__${buffer[buffer.length - 1].version_id}`
      if (buffer.length >= 2 && !expandedFoldKeys[groupKey]) {
        entries.push({
          type: 'folded',
          key: groupKey,
          versions: buffer,
        })
      } else {
        for (const item of buffer) {
          entries.push({ type: 'version', version: item })
        }
      }
      buffer = []
    }

    filteredVersions.forEach((ver, idx) => {
      if (isProtected(ver, idx)) {
        flushBuffer()
        entries.push({ type: 'version', version: ver })
      } else {
        buffer.push(ver)
      }
    })
    flushBuffer()

    return entries
  }, [
    canAutoFold,
    foldHealthy,
    filteredVersions,
    branches,
    activeVersionId,
    targetVersionId,
    flashedVersionId,
    missingCountById,
    expandedFoldKeys,
  ])

  useEffect(() => {
    if (!pendingScrollId) return
    const el = cardRefs.current[pendingScrollId]
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      setPendingScrollId(null)
    }
  }, [pendingScrollId, displayEntries])

  const clearFilters = () => {
    setSearchQuery('')
    setDriftOnly(false)
  }

  const handleJumpToLastHealthy = () => {
    if (!lastHealthyAncestor) return
    const healthyId = lastHealthyAncestor.version_id
    if (hasActiveFilter) {
      clearFilters()
    }
    setSelectedVersionId(healthyId)
    setFlashedVersionId(healthyId)
    setPendingScrollId(healthyId)
  }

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

        {/* Compact Search & Filter Controls */}
        <div className="mt-2.5 space-y-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search rule, topic, branch, or date..."
              aria-label="Search versions"
              className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-1.5 pl-8 pr-7 text-xs text-[#0F172A] placeholder-[#64748B] transition focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                title="Clear search"
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#64748B] hover:bg-slate-200/70 hover:text-[#0F172A]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => setDriftOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                driftOnly
                  ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                  : 'border-slate-200 bg-white text-[#64748B] hover:bg-slate-50 hover:text-[#0F172A]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  driftOnly || driftCount > 0 ? 'bg-[#DC2626]' : 'bg-slate-300'
                }`}
              />
              Drift only
              {driftCount > 0 && (
                <span className="tabular-nums opacity-80">({driftCount})</span>
              )}
            </button>

            {(versions?.length || 0) > 6 && !hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setFoldHealthy((prev) => !prev)
                  setExpandedFoldKeys({})
                }}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                  foldHealthy
                    ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#2563EB]'
                    : 'border-slate-200 bg-white text-[#64748B] hover:bg-slate-50 hover:text-[#0F172A]'
                }`}
                title="Collapse consecutive middle healthy snapshots"
              >
                Fold healthy
              </button>
            )}
          </div>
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
        {displayEntries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-6 text-center">
            <p className="text-xs font-medium text-[#334155]">
              No matching snapshots found.
            </p>
            <p className="mt-1 text-[11px] text-[#64748B]">
              Try adjusting your search query or drift filter.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-3 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-[#2563EB] transition hover:border-[#BFDBFE] hover:bg-[#EFF6FF]"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="relative space-y-1">
            {displayEntries.map((entry, index) => {
              const isLast = index === displayEntries.length - 1

              if (entry.type === 'folded') {
                const count = entry.versions.length
                return (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={() =>
                      setExpandedFoldKeys((prev) => ({
                        ...prev,
                        [entry.key]: true,
                      }))
                    }
                    className="group relative flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-slate-50"
                  >
                    <div className="relative flex w-5 shrink-0 flex-col items-center">
                      <span className="h-2 w-2 rounded-full border border-slate-300 bg-white" />
                      {!isLast && (
                        <span className="mt-1 h-4 w-px bg-[#E2E8F0]" />
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] group-hover:text-[#2563EB]">
                      <ChevronRight className="h-3 w-3" />
                      {count} healthy snapshot{count === 1 ? '' : 's'} hidden
                    </span>
                  </button>
                )
              }

              const ver = entry.version
              const isActive = ver.version_id === activeVersionId
              const isSelected = ver.version_id === targetVersionId
              const isFlashed = ver.version_id === flashedVersionId
              const isForked = ver.branch_name !== 'main'

              const missingCount = missingCountById.get(ver.version_id) || 0
              const hasSilentLoss = missingCount > 0

              const dotClass = isActive
                ? 'bg-[#2563EB] ring-4 ring-[#DBEAFE]'
                : hasSilentLoss
                ? 'bg-[#DC2626] ring-4 ring-[#FEE2E2]'
                : 'bg-[#10B981] ring-4 ring-[#ECFDF5]'

              return (
                <button
                  key={ver.version_id}
                  ref={(el) => {
                    if (el) {
                      cardRefs.current[ver.version_id] = el
                    } else {
                      delete cardRefs.current[ver.version_id]
                    }
                  }}
                  type="button"
                  onClick={() => setSelectedVersionId(ver.version_id)}
                  className={`group relative flex w-full items-start gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${
                    isFlashed
                      ? 'bg-[#ECFDF5] ring-2 ring-[#10B981]'
                      : isSelected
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
                          {missingCount} missing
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
        )}
      </div>

      {/* Single Clean Action Bar at Bottom */}
      <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3">
        <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
          <span>
            Selected: <strong className="font-semibold text-[#0F172A]">{targetVersionId}</strong>
          </span>
          {lastHealthyAncestor ? (
            <button
              type="button"
              onClick={handleJumpToLastHealthy}
              className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#059669] transition hover:bg-[#D1FAE5]"
              title={`Select nearest healthy ancestor (${lastHealthyAncestor.version_id})`}
            >
              <ShieldCheck className="h-3 w-3" />
              Last healthy: {lastHealthyAncestor.version_id}
            </button>
          ) : (
            targetVersionId === activeVersionId && (
              <span className="font-medium text-[#2563EB]">Active snapshot</span>
            )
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
