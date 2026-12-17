import React, { useState } from 'react'
import {
  Pin,
  PinOff,
  Scissors,
  Maximize2,
  RotateCcw,
  Lock,
  CheckCircle2,
  AlertTriangle,
  PanelRightClose,
} from 'lucide-react'
import { formatMemoryLabel, formatMessageLabel } from '../utils/formatLabels'

function getConstraintStatus(constraint, activeVersion) {
  const kept = activeVersion?.items?.kept_verbatim || []
  const lossReport = activeVersion?.loss_report || []

  const reportEntry = lossReport.find((lr) => lr.constraint_id === constraint.id)
  if (reportEntry) {
    if (reportEntry.status === 'silently_dropped') {
      return { status: 'silently_dropped', label: 'Missing', entry: reportEntry }
    }
    if (reportEntry.status === 'auto_restored') {
      return { status: 'auto_restored', label: 'Auto-Restored', entry: reportEntry }
    }
    if (reportEntry.status === 'manually_restored') {
      return { status: 'verified', label: 'Protected', entry: reportEntry }
    }
  }

  const inKept = kept.some((kv) => kv.constraint_id === constraint.id)
  if (inKept) {
    return { status: 'verified', label: 'Protected', entry: null }
  }

  const needle = constraint.text.toLowerCase()
  const searchable = [
    ...kept.map((kv) => kv.text?.toLowerCase() || ''),
    ...(activeVersion?.items?.summarized || []).map((sm) => sm.summary?.toLowerCase() || ''),
  ]
  if (searchable.some((txt) => txt.includes(needle))) {
    return { status: 'verified', label: 'Protected', entry: null }
  }

  return { status: 'silently_dropped', label: 'Missing', entry: null }
}

function formatShortRef(mid) {
  const m = String(mid).match(/^msg_0*(\d+)$/i)
  return m ? `#${m[1]}` : formatMessageLabel(mid)
}

function SourceLinks({ ids, onJumpToMessage }) {
  if (!ids || ids.length === 0) return null
  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-[11px] text-[#64748B]">
      <span>Source:</span>
      {ids.map((mid, idx) => (
        <React.Fragment key={mid}>
          <button
            type="button"
            onClick={() => onJumpToMessage(mid)}
            className="font-medium text-[#2563EB] hover:underline"
            title={`Jump to ${mid} in chat`}
          >
            {formatShortRef(mid)}
          </button>
          {idx < ids.length - 1 && <span>,</span>}
        </React.Fragment>
      ))}
    </span>
  )
}

export default function InspectorPanel({
  activeVersion,
  constraintLedger,
  onEditContext,
  onJumpToMessage,
  busyAction,
  onCollapse,
}) {
  const [activeTab, setActiveTab] = useState('kept')
  const [showAllRules, setShowAllRules] = useState(false)

  const items = activeVersion?.items || { kept_verbatim: [], summarized: [], discarded: [] }
  const lossReport = activeVersion?.loss_report || []

  const constraintStatuses = (constraintLedger || []).map((c) => ({
    constraint: c,
    ...getConstraintStatus(c, activeVersion),
  }))

  const missingRules = constraintStatuses.filter((c) => c.status === 'silently_dropped')
  const healthyRules = constraintStatuses.filter((c) => c.status !== 'silently_dropped')
  const visibleRules = showAllRules
    ? [...missingRules, ...healthyRules]
    : [...missingRules, ...healthyRules.slice(0, 2)]

  const droppedCount = missingRules.length

  const tabs = [
    { id: 'kept', label: 'Kept', count: items.kept_verbatim.length },
    { id: 'summarized', label: 'Summary', count: items.summarized.length },
    { id: 'discarded', label: 'Dropped', count: items.discarded.length },
    { id: 'loss', label: 'Loss Report', count: lossReport.length, alert: droppedCount > 0 },
  ]

  return (
    <aside className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      {/* Saved Rules Section */}
      <div className="shrink-0 border-b border-slate-100 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
              CONSTRAINT LEDGER ({constraintLedger.length})
            </h2>
            {droppedCount > 0 ? (
              <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
                {droppedCount} Missing
              </span>
            ) : (
              <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#059669]">
                All Protected
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {constraintStatuses.length > visibleRules.length || showAllRules ? (
              <button
                type="button"
                onClick={() => setShowAllRules((v) => !v)}
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                {showAllRules ? 'Show less' : `Show all (${constraintStatuses.length})`}
              </button>
            ) : null}
            {onCollapse && (
              <button
                type="button"
                onClick={onCollapse}
                title="Collapse Constraint Ledger"
                aria-label="Collapse Constraint Ledger"
                className="rounded-md p-1 text-[#64748B] transition hover:bg-slate-100 hover:text-[#0F172A]"
              >
                <PanelRightClose className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
          {visibleRules.map(({ constraint, status, label }) => (
            <div
              key={constraint.id}
              className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-xs transition ${
                status === 'silently_dropped'
                  ? 'border-[#FECACA] bg-[#FEF2F2]/60'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-[#0F172A]">{constraint.text}</p>
                <div className="mt-1">
                  <SourceLinks
                    ids={constraint.source_message_ids}
                    onJumpToMessage={onJumpToMessage}
                  />
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {status === 'silently_dropped' && (
                  <>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-semibold text-[#B45309]">
                      <AlertTriangle className="h-2.5 w-2.5 text-[#F59E0B]" />
                      Missing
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
                      className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#B91C1C] disabled:opacity-50"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restore
                    </button>
                  </>
                )}

                {status === 'auto_restored' && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-semibold text-[#B45309]">
                    {label}
                  </span>
                )}

                {status === 'verified' && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#059669]">
                    <CheckCircle2 className="h-3 w-3 text-[#10B981]" />
                    Protected
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Underline Tab Bar */}
      <div className="grid shrink-0 grid-cols-4 border-b border-slate-200 px-3">
        {tabs.map((t) => {
          const isActive = activeTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 text-xs transition ${
                isActive
                  ? 'border-[#2563EB] font-semibold text-[#2563EB]'
                  : 'border-transparent font-medium text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <span className="truncate">{t.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                  t.alert
                    ? 'bg-[#FEF2F2] font-semibold text-[#DC2626]'
                    : isActive
                    ? 'bg-[#EFF6FF] font-semibold text-[#2563EB]'
                    : 'bg-slate-100 text-[#64748B]'
                }`}
              >
                {t.count}
              </span>
            </button>
          )
        })}
      </div>

      {/* Tab Content */}
      <div className="flex-1 min-h-0 space-y-2.5 overflow-y-auto p-4">
        {activeTab === 'kept' && (
          <>
            {items.kept_verbatim.length === 0 && (
              <EmptyBucket message="No verbatim items in this snapshot." />
            )}
            {items.kept_verbatim.map((kv) => (
              <div
                key={kv.id}
                className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span title={kv.id} className="text-xs font-semibold text-[#0F172A]">
                      {formatMemoryLabel(kv.id)}
                    </span>
                    {kv.pinned && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#059669]">
                        <Lock className="h-2.5 w-2.5" />
                        Pinned
                      </span>
                    )}
                    {kv.restored_by_audit && (
                      <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-medium text-[#B45309]">
                        Auto-Restored
                      </span>
                    )}
                    {kv.restored_by_user && (
                      <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-medium text-[#2563EB]">
                        Restored
                      </span>
                    )}
                  </div>
                </div>

                <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#334155]">
                  {kv.text}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <SourceLinks
                    ids={kv.source_message_ids}
                    onJumpToMessage={onJumpToMessage}
                  />

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => onEditContext({ action: 'pin', item_id: kv.id })}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#64748B] transition hover:bg-slate-100 hover:text-[#0F172A] disabled:opacity-50"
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
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#64748B] transition hover:bg-[#FEF2F2] hover:text-[#DC2626] disabled:opacity-50"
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
                className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span title={sm.id} className="text-xs font-semibold text-[#0F172A]">
                    {sm.topic || formatMemoryLabel(sm.id)}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-[#334155]">{sm.summary}</p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <SourceLinks
                    ids={sm.source_message_ids}
                    onJumpToMessage={onJumpToMessage}
                  />

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => onEditContext({ action: 'expand', item_id: sm.id })}
                      className="inline-flex items-center gap-1 rounded-md bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] transition hover:bg-[#DBEAFE] disabled:opacity-50"
                    >
                      <Maximize2 className="h-3 w-3" />
                      Expand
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
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#64748B] transition hover:bg-[#FEF2F2] hover:text-[#DC2626] disabled:opacity-50"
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
              <EmptyBucket message="No dropped items recorded in this snapshot." />
            )}
            {items.discarded.map((disc) => (
              <div
                key={disc.id}
                className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span title={disc.id} className="text-xs font-semibold text-[#0F172A]">
                    {disc.label}
                  </span>
                </div>

                <div className="rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs text-[#334155]">
                  <span className="font-semibold text-[#64748B]">Reason: </span>
                  {disc.reason}
                </div>

                <div className="mt-2.5">
                  <SourceLinks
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
              <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-5 text-center">
                <CheckCircle2 className="mx-auto h-6 w-6 text-[#10B981]" />
                <p className="mt-2 text-xs font-semibold text-[#059669]">
                  Zero Rule Loss Detected
                </p>
                <p className="mt-1 text-[11px] text-[#059669]/80">
                  Every protected rule is preserved in {activeVersion?.version_id}.
                </p>
              </div>
            ) : (
              lossReport.map((entry, idx) => {
                const isDropped = entry.status === 'silently_dropped'
                const isAuto = entry.status === 'auto_restored'
                return (
                  <div
                    key={`${entry.constraint_id}-${idx}`}
                    className={`rounded-xl border p-3.5 ${
                      isDropped
                        ? 'border-[#FECACA] bg-[#FEF2F2]'
                        : isAuto
                        ? 'border-[#FDE68A] bg-[#FFFBEB]'
                        : 'border-[#A7F3D0] bg-[#ECFDF5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F172A]">
                        {entry.constraint_text}
                      </span>

                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          isDropped
                            ? 'border-[#FECACA] bg-white text-[#DC2626]'
                            : isAuto
                            ? 'border-[#FDE68A] bg-white text-[#B45309]'
                            : 'border-[#A7F3D0] bg-white text-[#059669]'
                        }`}
                      >
                        {isDropped ? 'Silently Dropped' : isAuto ? 'Auto-Restored' : 'Restored'}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs leading-relaxed text-[#334155]">{entry.detail}</p>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-black/5 pt-2">
                      <SourceLinks
                        ids={entry.source_message_ids}
                        onJumpToMessage={onJumpToMessage}
                      />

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
                          className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#B91C1C] disabled:opacity-50"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restore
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
    <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B]">
      {message}
    </div>
  )
}
