import React, { useState } from 'react'
import {
  ShieldCheck,
  ShieldAlert,
  Pin,
  PinOff,
  Scissors,
  Maximize2,
  Trash2,
  FileWarning,
  RotateCcw,
  Lock,
  Layers,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
} from 'lucide-react'
import { formatMemoryLabel, formatMessageLabel } from '../utils/formatLabels'

function getConstraintStatus(constraint, activeVersion) {
  const kept = activeVersion?.items?.kept_verbatim || []
  const lossReport = activeVersion?.loss_report || []

  const reportEntry = lossReport.find((lr) => lr.constraint_id === constraint.id)
  if (reportEntry) {
    if (reportEntry.status === 'silently_dropped') {
      return { status: 'silently_dropped', label: 'Silently Dropped', entry: reportEntry }
    }
    if (reportEntry.status === 'auto_restored') {
      return { status: 'auto_restored', label: 'Auto-Restored', entry: reportEntry }
    }
    if (reportEntry.status === 'manually_restored') {
      return { status: 'verified', label: 'Restored & Verified', entry: reportEntry }
    }
  }

  const inKept = kept.some((kv) => kv.constraint_id === constraint.id)
  if (inKept) {
    return { status: 'verified', label: 'Verified', entry: null }
  }

  const needle = constraint.text.toLowerCase()
  const searchable = [
    ...kept.map((kv) => kv.text?.toLowerCase() || ''),
    ...(activeVersion?.items?.summarized || []).map((sm) => sm.summary?.toLowerCase() || ''),
  ]
  if (searchable.some((txt) => txt.includes(needle))) {
    return { status: 'verified', label: 'Verified', entry: null }
  }

  return { status: 'silently_dropped', label: 'Silently Dropped', entry: null }
}

function SourceIdChips({ ids, onJumpToMessage }) {
  if (!ids || ids.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-1">
      {ids.map((mid) => (
        <button
          key={mid}
          type="button"
          onClick={() => onJumpToMessage(mid)}
          className="inline-flex items-center gap-1 rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-cyan-300 transition hover:border-cyan-400/60 hover:bg-cyan-500/15"
          title={`Jump to ${mid} in conversation log`}
        >
          {formatMessageLabel(mid)}
          <ExternalLink className="h-2.5 w-2.5 opacity-70" />
        </button>
      ))}
    </div>
  )
}

export default function InspectorPanel({
  activeVersion,
  constraintLedger,
  onEditContext,
  onJumpToMessage,
  busyAction,
}) {
  const [activeTab, setActiveTab] = useState('kept')

  const items = activeVersion?.items || { kept_verbatim: [], summarized: [], discarded: [] }
  const lossReport = activeVersion?.loss_report || []

  const constraintStatuses = (constraintLedger || []).map((c) => ({
    constraint: c,
    ...getConstraintStatus(c, activeVersion),
  }))

  const droppedCount = constraintStatuses.filter((c) => c.status === 'silently_dropped').length

  const tabs = [
    { id: 'kept', label: 'Kept Verbatim', count: items.kept_verbatim.length },
    { id: 'summarized', label: 'Summarized', count: items.summarized.length },
    { id: 'discarded', label: 'Discarded', count: items.discarded.length },
    { id: 'loss', label: 'Audit Loss Report', count: lossReport.length, alert: droppedCount > 0 },
  ]

  return (
    <aside className="flex h-full min-h-0 flex-col overflow-hidden border-l border-white/10 bg-[#080B14]">
      {/* Constraint Ledger Banner */}
      <div className="shrink-0 border-b border-white/10 bg-[#0B101D] p-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {droppedCount > 0 ? (
              <ShieldAlert className="h-4 w-4 text-rose-400" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
            )}
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Protected Rules ({constraintLedger.length})
            </h2>
          </div>

          {droppedCount > 0 ? (
            <span className="rounded-full border border-rose-500/45 bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-rose-300 shadow-[0_0_12px_rgba(244,63,94,0.25)]">
              {droppedCount} Missing
            </span>
          ) : (
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
              All Intact
            </span>
          )}
        </div>

        <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
          {constraintStatuses.map(({ constraint, status, label }) => (
            <div
              key={constraint.id}
              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                status === 'silently_dropped'
                  ? 'border-rose-500/50 bg-rose-500/10 shadow-[0_0_16px_rgba(244,63,94,0.16)]'
                  : status === 'auto_restored'
                  ? 'border-amber-500/40 bg-amber-500/10'
                  : 'border-white/10 bg-[#06080F]/90'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-medium text-slate-100">{constraint.text}</span>
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <SourceIdChips
                    ids={constraint.source_message_ids}
                    onJumpToMessage={onJumpToMessage}
                  />
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {status === 'silently_dropped' && (
                  <>
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                      <AlertTriangle className="h-2.5 w-2.5 text-rose-400" />
                      {label}
                    </span>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() =>
                        onEditContext({
                          action: 'restore_constraint',
                          item_id: constraint.id,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-1 text-[10px] font-semibold text-white shadow-sm transition hover:bg-rose-500 disabled:opacity-50"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      Restore
                    </button>
                  </>
                )}

                {status === 'auto_restored' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                    <ShieldCheck className="h-2.5 w-2.5" />
                    {label}
                  </span>
                )}

                {status === 'verified' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    <CheckCircle2 className="h-2.5 w-2.5" />
                    {label}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4 Inspector Tabs */}
      <div className="grid shrink-0 grid-cols-4 border-b border-white/10 bg-[#070A12] px-2 pt-2">
        {tabs.map((t) => {
          const isActive = activeTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex flex-col items-center justify-center gap-0.5 border-b-2 px-1.5 pb-2 pt-1 text-[11px] font-medium transition ${
                isActive
                  ? 'border-cyan-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="max-w-full truncate">{t.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                  t.alert
                    ? 'bg-rose-500/25 text-rose-300'
                    : isActive
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'bg-white/[0.06] text-slate-400'
                }`}
              >
                {t.count}
              </span>
            </button>
          )
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 min-h-0 space-y-2.5 overflow-y-auto p-3.5">
        {activeTab === 'kept' && (
          <>
            {items.kept_verbatim.length === 0 && (
              <EmptyBucket message="No verbatim items in this snapshot." />
            )}
            {items.kept_verbatim.map((kv) => (
              <div
                key={kv.id}
                className={`rounded-xl border p-3 transition ${
                  kv.pinned
                    ? 'border-emerald-500/35 bg-[#0C1720]'
                    : 'border-white/10 bg-[#0D1220]'
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span title={kv.id} className="text-[11px] font-semibold text-slate-300">
                      {formatMemoryLabel(kv.id)}
                    </span>
                    {kv.pinned && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                        <Lock className="h-2.5 w-2.5" />
                        Pinned
                      </span>
                    )}
                    {kv.restored_by_audit && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                        Audit Restored
                      </span>
                    )}
                    {kv.restored_by_user && (
                      <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300">
                        Restored
                      </span>
                    )}
                  </div>
                </div>

                <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-100">
                  {kv.text}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <SourceIdChips
                    ids={kv.source_message_ids}
                    onJumpToMessage={onJumpToMessage}
                  />

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => onEditContext({ action: 'pin', item_id: kv.id })}
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300 disabled:opacity-50"
                    >
                      {kv.pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
                      {kv.pinned ? 'Unpin' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() =>
                        onEditContext({
                          action: 'trim',
                          item_id: kv.id,
                          reason: 'Trimmed from Kept Verbatim by user',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-medium text-slate-300 transition hover:border-rose-500/50 hover:text-rose-300 disabled:opacity-50"
                    >
                      <Scissors className="h-3 w-3" />
                      Trim
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </>
        )}

        {activeTab === 'summarized' && (
          <>
            {items.summarized.length === 0 && (
              <EmptyBucket message="No summarized items in this snapshot." />
            )}
            {items.summarized.map((sm) => (
              <div
                key={sm.id}
                className="rounded-xl border border-white/10 bg-[#0D1220] p-3"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                    <Layers className="h-3 w-3" />
                    {sm.topic || formatMemoryLabel(sm.id)}
                  </span>
                  <span title={sm.id} className="text-[10px] text-slate-400">
                    {formatMemoryLabel(sm.id)}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-slate-200">{sm.summary}</p>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <SourceIdChips
                    ids={sm.source_message_ids}
                    onJumpToMessage={onJumpToMessage}
                  />

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => onEditContext({ action: 'expand', item_id: sm.id })}
                      className="inline-flex items-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-500/10 px-2 py-1 text-[10px] font-semibold text-cyan-200 transition hover:bg-cyan-500/20 disabled:opacity-50"
                    >
                      <Maximize2 className="h-3 w-3" />
                      Expand to Raw Source
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() =>
                        onEditContext({
                          action: 'trim',
                          item_id: sm.id,
                          reason: 'Trimmed from Summarized by user',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-medium text-slate-300 transition hover:border-rose-500/50 hover:text-rose-300 disabled:opacity-50"
                    >
                      <Scissors className="h-3 w-3" />
                      Trim
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </>
        )}

        {activeTab === 'discarded' && (
          <>
            {items.discarded.length === 0 && (
              <EmptyBucket message="No discarded items recorded in this snapshot." />
            )}
            {items.discarded.map((disc) => (
              <div
                key={disc.id}
                className="rounded-xl border border-white/10 bg-[#0B0F1B] p-3"
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <Trash2 className="h-3.5 w-3.5 text-slate-400" />
                    {disc.label}
                  </span>
                  <span title={disc.id} className="text-[10px] text-slate-400">
                    {formatMemoryLabel(disc.id)}
                  </span>
                </div>

                <div className="mt-1.5 rounded-lg border border-white/10 bg-[#06080F] px-2.5 py-2 text-[11px] text-slate-300">
                  <span className="font-semibold text-slate-400">Reason: </span>
                  {disc.reason}
                </div>

                <div className="mt-2">
                  <SourceIdChips
                    ids={disc.source_message_ids}
                    onJumpToMessage={onJumpToMessage}
                  />
                </div>
              </div>
            ))}
          </>
        )}

        {activeTab === 'loss' && (
          <>
            {lossReport.length === 0 ? (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-center">
                <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-400" />
                <p className="mt-2 text-xs font-semibold text-emerald-300">
                  Zero Constraint Loss Detected
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Every constraint in the ledger is preserved in {activeVersion?.version_id}.
                </p>
              </div>
            ) : (
              lossReport.map((entry, idx) => {
                const isDropped = entry.status === 'silently_dropped'
                const isAuto = entry.status === 'auto_restored'
                return (
                  <div
                    key={`${entry.constraint_id}-${idx}`}
                    className={`rounded-xl border p-3 ${
                      isDropped
                        ? 'border-rose-500/50 bg-rose-500/10 shadow-[0_0_18px_rgba(244,63,94,0.16)]'
                        : isAuto
                        ? 'border-amber-500/40 bg-amber-500/10'
                        : 'border-emerald-500/35 bg-emerald-500/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                        <FileWarning
                          className={`h-4 w-4 ${
                            isDropped
                              ? 'text-rose-400'
                              : isAuto
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                          }`}
                        />
                        {entry.constraint_text}
                      </span>

                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          isDropped
                            ? 'bg-rose-500/25 text-rose-200'
                            : isAuto
                            ? 'bg-amber-500/25 text-amber-200'
                            : 'bg-emerald-500/20 text-emerald-200'
                        }`}
                      >
                        {entry.status}
                      </span>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-slate-200">{entry.detail}</p>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-slate-400">Trace to Session 1:</span>
                        <SourceIdChips
                          ids={entry.source_message_ids}
                          onJumpToMessage={onJumpToMessage}
                        />
                      </div>

                      {isDropped && (
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() =>
                            onEditContext({
                              action: 'restore_constraint',
                              item_id: entry.constraint_id,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-[10px] font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Recover Live
                        </button>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </>
        )}
      </div>
    </aside>
  )
}

function EmptyBucket({ message }) {
  return (
    <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-500">
      {message}
    </div>
  )
}
