import React, { useEffect, useRef, useState } from 'react'
import {
  Send,
  Zap,
  Clock,
  TrendingDown,
  Database,
  Sparkles,
  Bot,
  User,
  AlertCircle,
  Loader2,
  AlertTriangle,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react'
import MarkdownContent from './MarkdownContent'
import { formatMemoryLabel, formatMessageLabel } from '../utils/formatLabels'

const DEMO_QUESTION =
  "We're scaling to 4 API replicas—what fast in-memory cache should we add for shared user sessions and rate limiting?"

function formatProvider(provider) {
  if (!provider) return 'Gemini'
  return provider.toLowerCase() === 'groq' ? 'Groq' : 'Gemini'
}

export default function ChatPanel({
  messages,
  activeVersion,
  constraintLedger,
  latestChatMetrics,
  onSendMessage,
  onRestoreConstraint,
  highlightedMsgId,
  busyAction,
  chatError,
  onClearError,
}) {
  const [input, setInput] = useState('')
  const inputRef = useRef(null)
  const msgRefs = useRef({})
  const bottomRef = useRef(null)
  const prevCountRef = useRef(messages.length)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'auto' })
  }, [])

  useEffect(() => {
    if (messages.length > prevCountRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
    prevCountRef.current = messages.length
  }, [messages.length])

  useEffect(() => {
    if (!highlightedMsgId) return
    const el = msgRefs.current[highlightedMsgId]
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [highlightedMsgId])

  const fullTokens =
    latestChatMetrics?.full_history_tokens ??
    activeVersion?.token_counts?.full_history_tokens ??
    0
  const keelTokens =
    latestChatMetrics?.keelmind_tokens ??
    activeVersion?.token_counts?.compressed_tokens ??
    0
  const savedPctNum =
    latestChatMetrics?.tokens_saved_pct !== undefined
      ? Number(latestChatMetrics.tokens_saved_pct)
      : fullTokens > 0
      ? Number(Math.max(0, (1 - keelTokens / fullTokens) * 100).toFixed(1))
      : 0
  const latencyMs = latestChatMetrics?.latency_ms

  const silentlyDropped = (activeVersion?.loss_report || []).filter(
    (lr) => lr.status === 'silently_dropped'
  )
  const totalConstraints = constraintLedger?.length || 5

  const handleSubmit = async (e) => {
    e.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || busyAction) return
    setInput('')
    await onSendMessage(trimmed)
  }

  const handleQuickFill = () => {
    setInput(DEMO_QUESTION)
    inputRef.current?.focus()
  }

  let lastSession = null

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-[#06080F]">
      {/* Executive Metric Strip */}
      <div className="shrink-0 border-b border-white/10 bg-[#0A0E1A]/95 px-4 py-3 backdrop-blur-md">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-[#0D1220] px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <Database className="h-3.5 w-3.5 text-slate-500" />
              Full History Tokens
            </div>
            <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-100">
              {fullTokens.toLocaleString()}
            </div>
          </div>

          <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/[0.07] px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-indigo-300">
              <Zap className="h-3.5 w-3.5 text-indigo-400" />
              Keelmind Prompt
            </div>
            <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-indigo-200">
              {keelTokens.toLocaleString()}
            </div>
          </div>

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] px-3 py-2">
            <div className="flex items-center justify-between text-[11px] font-medium text-emerald-300">
              <span className="flex items-center gap-1.5">
                <TrendingDown className="h-3.5 w-3.5 text-emerald-400" />
                Context Saved
              </span>
              <span className="font-mono text-xs font-bold tabular-nums text-emerald-200">
                {savedPctNum}%
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                style={{ width: `${Math.min(100, Math.max(0, savedPctNum))}%` }}
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-700"
              />
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0D1220] px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <Clock className="h-3.5 w-3.5 text-cyan-400" />
              Latency (ms)
            </div>
            <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-cyan-300">
              {latencyMs !== undefined && latencyMs !== null
                ? `${Math.round(Number(latencyMs))} ms`
                : '—'}
            </div>
          </div>
        </div>

        {/* Active Memory Provenance Strip */}
        {latestChatMetrics?.used_context_ids?.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-medium text-slate-400">Active Memory Used:</span>
            {latestChatMetrics.used_context_ids.map((cid) => (
              <span
                key={cid}
                title={cid}
                className="rounded border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-200"
              >
                {formatMemoryLabel(cid)}
              </span>
            ))}
            {latestChatMetrics.model && (
              <span className="ml-auto font-mono text-[10px] text-slate-400">
                served by <span className="text-slate-200">{latestChatMetrics.model}</span> via{' '}
                <span className={latestChatMetrics.provider === 'groq' ? 'text-amber-300' : 'text-cyan-300'}>
                  {formatProvider(latestChatMetrics.provider)}
                </span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Scrollable Multi-Session Conversation Log */}
      <div className="flex-1 min-h-0 space-y-3 overflow-y-auto px-4 pb-4 pt-1">
        {messages.map((msg) => {
          const showSessionDivider = msg.session !== lastSession
          lastSession = msg.session
          const isUser = msg.role === 'user'
          const isHighlighted = highlightedMsgId === msg.id

          return (
            <React.Fragment key={msg.id}>
              {showSessionDivider && (
                <div className="sticky top-0 z-10 -mx-4 flex items-center gap-3 bg-[#06080F] px-4 py-2">
                  <div className="h-px flex-1 bg-white/10" />
                  <span className="rounded-full border border-white/10 bg-[#0D1220] px-3 py-0.5 text-[11px] font-semibold tracking-wide text-slate-300 shadow-sm">
                    {msg.session_label || `Session ${msg.session}`}
                  </span>
                  <div className="h-px flex-1 bg-white/10" />
                </div>
              )}

              <div
                ref={(el) => {
                  msgRefs.current[msg.id] = el
                }}
                className={`rounded-xl border p-3.5 transition-all duration-300 ${
                  isHighlighted
                    ? 'animate-cyan-spotlight border-cyan-400 bg-cyan-500/10'
                    : isUser
                    ? 'border-white/10 bg-[#0F1526]'
                    : 'border-white/[0.07] bg-[#0A0E19]'
                }`}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-md ${
                        isUser
                          ? 'bg-indigo-500/20 text-indigo-300'
                          : 'bg-cyan-500/20 text-cyan-300'
                      }`}
                    >
                      {isUser ? <User className="h-3 w-3" /> : <Bot className="h-3 w-3" />}
                    </span>
                    <span className="text-xs font-semibold text-slate-200">
                      {isUser ? 'User' : 'Keelmind Agent'}
                    </span>
                    <span
                      title={msg.id}
                      className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-400"
                    >
                      {formatMessageLabel(msg.id)}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] tabular-nums text-slate-500">
                    {msg.timestamp?.replace('T', ' ').replace('Z', ' UTC')}
                  </span>
                </div>

                {isUser ? (
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-slate-200">
                    {msg.content}
                  </p>
                ) : (
                  <>
                    <MarkdownContent content={msg.content} />
                    {(msg.model_used || msg.provider) && (
                      <div className="mt-2.5 flex items-center justify-end border-t border-white/[0.06] pt-1.5 font-mono text-[10px] text-slate-400">
                        served by{' '}
                        <span className="mx-1 text-slate-200">
                          {msg.model_used || 'gemini-3.5-flash-lite'}
                        </span>
                        via{' '}
                        <span
                          className={`ml-1 font-semibold ${
                            msg.provider === 'groq' ? 'text-amber-300' : 'text-cyan-300'
                          }`}
                        >
                          {formatProvider(msg.provider)}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </React.Fragment>
          )
        })}
        <div ref={bottomRef} />
      </div>

      {/* Chat Error Banner */}
      {chatError && (
        <div className="mx-4 mb-2 flex shrink-0 items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{chatError}</span>
          </div>
          <button
            type="button"
            onClick={onClearError}
            className="text-[11px] font-medium text-rose-300 underline hover:text-rose-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Pinned Bottom Area: Live Drift Status Strip + Quick-Fill + Input */}
      <div className="shrink-0 border-t border-white/10 bg-[#080B14] px-3.5 pb-3 pt-2.5">
        {/* Live Drift Status Strip */}
        <div
          className={`mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs transition-all duration-300 ${
            silentlyDropped.length > 0
              ? 'border-rose-500/45 bg-rose-500/10 text-rose-200 shadow-[0_0_18px_rgba(244,63,94,0.16)]'
              : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          {silentlyDropped.length > 0 ? (
            <>
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span>
                  <strong className="font-semibold text-rose-100">
                    {silentlyDropped.length} constraint{silentlyDropped.length > 1 ? 's' : ''}{' '}
                    silently dropped in {activeVersion?.version_id}
                  </strong>{' '}
                  ({silentlyDropped.map((d) => `"${d.constraint_text}"`).join(', ')}) — agent may
                  drift
                </span>
              </div>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => onRestoreConstraint(silentlyDropped[0].constraint_id)}
                className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-0.5 text-[11px] font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" />
                Restore Now
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>
                All <strong className="font-mono tabular-nums">{totalConstraints}</strong>{' '}
                constraints verified &amp; protected in{' '}
                <span className="font-mono">{activeVersion?.version_id}</span>
              </span>
            </div>
          )}
        </div>

        {/* Quick-Fill Demo Prompt Row */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleQuickFill}
            className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 text-[11px] font-medium text-cyan-200 transition hover:border-cyan-400/60 hover:bg-cyan-500/20"
          >
            <Sparkles className="h-3 w-3 text-cyan-300" />
            Quick-fill demo question: &ldquo;{DEMO_QUESTION}&rdquo;
          </button>
          <span className="font-mono text-[10px] tabular-nums text-slate-500">
            Prompt built strictly from {activeVersion?.version_id || 'v4'}
          </span>
        </div>

        {/* Chat Form */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask the agent using active version memory..."
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#06080F] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 transition focus:border-cyan-400/70 focus:outline-none focus:ring-1 focus:ring-cyan-400/30"
          />
          <button
            type="submit"
            disabled={!input.trim() || Boolean(busyAction)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_16px_rgba(34,211,238,0.2)] transition hover:from-indigo-500 hover:to-cyan-500 disabled:opacity-45"
          >
            {busyAction === 'chat' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            Send
          </button>
        </form>
      </div>
    </section>
  )
}
