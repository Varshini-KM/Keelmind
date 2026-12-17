import React, { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { API_BASE_URL } from './config'
import TopBar, { MODEL_OPTIONS } from './components/TopBar'
import VersionPanel from './components/VersionPanel'
import ChatPanel from './components/ChatPanel'
import InspectorPanel from './components/InspectorPanel'
import EvaluationBenchmarks from './components/EvaluationBenchmarks'
import { Loader2, AlertCircle, RefreshCw } from 'lucide-react'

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
      <div className="flex h-screen items-center justify-center bg-[#06080F] text-slate-300">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
          Connecting to Keelmind backend...
        </div>
      </div>
    )
  }

  if (loadError || !state) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#06080F] p-6">
        <div className="max-w-md rounded-2xl border border-rose-500/40 bg-[#0D1220] p-6 text-center shadow-[0_0_24px_rgba(244,63,94,0.14)]">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-400" />
          <h2 className="mt-3 text-base font-bold text-white">Backend Unreachable</h2>
          <p className="mt-1.5 text-xs text-slate-400">{loadError}</p>
          <button
            type="button"
            onClick={() => fetchState(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry Connection
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#06080F] text-slate-100">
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
        <main className="grid flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid-cols-1 lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[310px_minmax(0,1fr)_450px] xl:grid-cols-[330px_minmax(0,1fr)_480px]">
          <VersionPanel
            versions={state.versions}
            branches={state.branches}
            activeVersionId={state.active_version_id}
            activeBranch={state.active_branch}
            onRollback={handleRollback}
            onBranch={handleBranch}
            onMerge={handleMerge}
            mergeConflicts={mergeConflicts}
            onDismissConflicts={() => setMergeConflicts([])}
            busyAction={busyAction}
          />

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

          <InspectorPanel
            activeVersion={state.active_version}
            constraintLedger={state.constraint_ledger}
            onEditContext={handleEditContext}
            onJumpToMessage={handleJumpToMessage}
            busyAction={busyAction}
          />
        </main>
      )}
    </div>
  )
}
