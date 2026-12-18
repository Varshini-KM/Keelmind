import React, { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { API_BASE_URL } from './config'
import TopBar, { MODEL_OPTIONS } from './components/TopBar'
import VersionPanel from './components/VersionPanel'
import ChatPanel from './components/ChatPanel'
import InspectorPanel from './components/InspectorPanel'
import EvaluationBenchmarks from './components/EvaluationBenchmarks'
import { getVersionMissingCount } from './utils/constraintStatus'
import {
  Loader2,
  AlertCircle,
  RefreshCw,
  PanelLeftOpen,
  PanelRightOpen,
} from 'lucide-react'

export default function App() {
  const [state, setState] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [activeView, setActiveView] = useState('studio')
  const [model, setModel] = useState(MODEL_OPTIONS[0].id)
  const [auditEnabled, setAuditEnabled] = useState(false)
  const [busyAction, setBusyAction] = useState('')
  const [chatError, setChatError] = useState('')
  const [latestChatMetrics, setLatestChatMetrics] = useState(null)
  const [mergeConflicts, setMergeConflicts] = useState([])
  const [highlightedMsgId, setHighlightedMsgId] = useState(null)
  const [showVersionRail, setShowVersionRail] = useState(true)
  const [showLedger, setShowLedger] = useState(true)

  const fetchState = useCallback(async (syncAuditFromVersion = false) => {
    try {
      setLoadError('')
      const data = await api.getState()
      setState(data)
      if (syncAuditFromVersion && data?.active_version) {
        setAuditEnabled(Boolean(data.active_version.audit_enabled))
      }
    } catch (err) {
      setLoadError(err.message || `Failed to connect to Keelmind backend at ${API_BASE_URL}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchState(true)
  }, [fetchState])

  const handleSendMessage = async (messageText) => {
    setBusyAction('chat')
    setChatError('')
    try {
      const res = await api.chat({
        message: messageText,
        model,
        audit_enabled: auditEnabled,
      })
      setLatestChatMetrics({
        full_history_tokens: res.full_history_tokens,
        keelmind_tokens: res.keelmind_tokens,
        tokens_saved_pct: res.tokens_saved_pct,
        latency_ms: res.latency_ms,
        model: res.model_used || res.model,
        provider: res.provider || 'gemini',
        used_context_ids: res.used_context_ids || [],
        audit_warnings: res.audit_warnings || [],
      })
      await fetchState(false)
    } catch (err) {
      setChatError(err.message || 'Chat request failed')
    } finally {
      setBusyAction('')
    }
  }

  const handleCompact = async (topic) => {
    setBusyAction('compact')
    setChatError('')
    try {
      const res = await api.compact({
        topic,
        model: 'gemini-3.5-flash-lite',
        audit_enabled: auditEnabled,
      })
      if (res.state) {
        setState(res.state)
      } else {
        await fetchState(false)
      }
      setLatestChatMetrics(null)
    } catch (err) {
      setChatError(err.message || 'Compaction failed')
    } finally {
      setBusyAction('')
    }
  }

  const handleRollback = async (versionId) => {
    setBusyAction('rollback')
    try {
      const res = await api.rollback(versionId)
      if (res.state) {
        setState(res.state)
        if (res.state.active_version) {
          setAuditEnabled(Boolean(res.state.active_version.audit_enabled))
        }
      }
      setLatestChatMetrics(null)
    } catch (err) {
      setChatError(err.message)
    } finally {
      setBusyAction('')
    }
  }

  const handleBranch = async (versionId, branchName) => {
    setBusyAction('branch')
    try {
      const res = await api.branch(versionId, branchName)
      if (res.state) setState(res.state)
      setLatestChatMetrics(null)
    } catch (err) {
      setChatError(err.message)
    } finally {
      setBusyAction('')
    }
  }

  const handleMerge = async (sourceBranch, targetBranch) => {
    setBusyAction('merge')
    try {
      const res = await api.merge(sourceBranch, targetBranch)
      if (res.state) setState(res.state)
      setMergeConflicts(res.conflicts || [])
      setLatestChatMetrics(null)
    } catch (err) {
      setChatError(err.message)
    } finally {
      setBusyAction('')
    }
  }

  const handleEditContext = async (payload) => {
    setBusyAction('edit')
    try {
      const res = await api.editContext(payload)
      if (res.state) setState(res.state)
    } catch (err) {
      setChatError(err.message)
    } finally {
      setBusyAction('')
    }
  }

  const handleReset = async () => {
    setBusyAction('reset')
    setChatError('')
    setMergeConflicts([])
    setLatestChatMetrics(null)
    setHighlightedMsgId(null)
    try {
      const res = await api.reset()
      if (res.state) {
        setState(res.state)
        if (res.state.active_version) {
          setAuditEnabled(Boolean(res.state.active_version.audit_enabled))
        }
      }
    } catch (err) {
      setChatError(err.message)
    } finally {
      setBusyAction('')
    }
  }

  const handleJumpToMessage = (msgId) => {
    setActiveView('studio')
    setHighlightedMsgId(msgId)
    setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === msgId ? null : prev))
    }, 3500)
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#F4F7FA] text-[#64748B]">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
          Connecting to Keelmind backend...
        </div>
      </div>
    )
  }

  if (loadError || !state) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#F4F7FA] p-6">
        <div className="max-w-md rounded-2xl border border-[#FECACA] bg-[#FFFFFF] p-6 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <AlertCircle className="mx-auto h-8 w-8 text-[#DC2626]" />
          <h2 className="mt-3 text-base font-bold text-[#0F172A]">Backend Unreachable</h2>
          <p className="mt-1.5 text-xs text-[#64748B]">{loadError}</p>
          <button
            type="button"
            onClick={() => fetchState(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1D4ED8]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry Connection
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F4F7FA] text-[#0F172A]">
      <TopBar
        activeBranch={state.active_branch}
        activeVersionId={state.active_version_id}
        activeView={activeView}
        onChangeView={setActiveView}
        model={model}
        onChangeModel={setModel}
        auditEnabled={auditEnabled}
        onToggleAudit={() => setAuditEnabled((v) => !v)}
        onCompact={handleCompact}
        onReset={handleReset}
        busyAction={busyAction}
      />

      {activeView === 'benchmarks' ? (
        <EvaluationBenchmarks model={model} />
      ) : (
        <main className="flex flex-1 min-h-0 flex-col gap-4 overflow-y-auto bg-[#F4F7FA] p-4 lg:flex-row lg:overflow-hidden">
          {/* Left Panel: Version Commit Rail */}
          {showVersionRail ? (
            <div className="w-full shrink-0 lg:h-full lg:min-h-0 lg:w-[290px] xl:w-[310px]">
              <VersionPanel
                versions={state.versions}
                branches={state.branches}
                activeVersionId={state.active_version_id}
                activeBranch={state.active_branch}
                constraintLedger={state.constraint_ledger}
                onRollback={handleRollback}
                onBranch={handleBranch}
                onMerge={handleMerge}
                mergeConflicts={mergeConflicts}
                onDismissConflicts={() => setMergeConflicts([])}
                busyAction={busyAction}
                onCollapse={() => setShowVersionRail(false)}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowVersionRail(true)}
              title="Open Version Commit Rail"
              aria-label="Open Version Commit Rail"
              className="flex w-full shrink-0 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-2.5 py-2.5 text-[#64748B] shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition hover:border-slate-300 hover:bg-slate-50 hover:text-[#0F172A] lg:h-full lg:w-10 lg:flex-col lg:justify-start lg:py-3.5"
            >
              <PanelLeftOpen className="h-4 w-4 shrink-0" />
              <span className="text-xs font-medium lg:hidden">Open Version Commit Rail</span>
            </button>
          )}

          {/* Center Panel: Chat */}
          <div className="flex-1 min-w-0 lg:h-full lg:min-h-0">
            <ChatPanel
              messages={state.messages}
              activeVersion={state.active_version}
              constraintLedger={state.constraint_ledger}
              latestChatMetrics={latestChatMetrics}
              onSendMessage={handleSendMessage}
              onRestoreConstraint={(cid) =>
                handleEditContext({ action: 'restore_constraint', item_id: cid })
              }
              highlightedMsgId={highlightedMsgId}
              busyAction={busyAction}
              chatError={chatError}
              onClearError={() => setChatError('')}
            />
          </div>

          {/* Right Panel: Constraint Ledger & Inspector */}
          {showLedger ? (
            <div className="w-full shrink-0 lg:h-full lg:min-h-0 lg:w-[420px] xl:w-[450px]">
              <InspectorPanel
                activeVersion={state.active_version}
                constraintLedger={state.constraint_ledger}
                onEditContext={handleEditContext}
                onJumpToMessage={handleJumpToMessage}
                busyAction={busyAction}
                onCollapse={() => setShowLedger(false)}
              />
            </div>
          ) : (
            (() => {
              const missingCount = getVersionMissingCount(
                state.active_version,
                state.constraint_ledger
              )
              return (
                <button
                  type="button"
                  onClick={() => setShowLedger(true)}
                  title="Open Constraint Ledger"
                  aria-label="Open Constraint Ledger"
                  className="relative flex w-full shrink-0 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-2.5 py-2.5 text-[#64748B] shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition hover:border-slate-300 hover:bg-slate-50 hover:text-[#0F172A] lg:h-full lg:w-10 lg:flex-col lg:justify-start lg:gap-2.5 lg:py-3.5"
                >
                  <PanelRightOpen className="h-4 w-4 shrink-0" />
                  <span className="text-xs font-medium lg:hidden">Open Constraint Ledger</span>
                  {missingCount > 0 && (
                    <span
                      title={`${missingCount} missing constraint(s)`}
                      className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold tabular-nums text-white"
                    >
                      {missingCount}
                    </span>
                  )}
                </button>
              )
            })()
          )}
        </main>
      )}
    </div>
  )
}
