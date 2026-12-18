import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  Sparkles,
  AlertCircle,
  Loader2,
  AlertTriangle,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react'
import MarkdownContent from './MarkdownContent'
import { formatMemoryLabel, formatMessageLabel } from '../utils/formatLabels'
import { getMissingConstraints } from '../utils/constraintStatus'

const DEMO_QUESTION =
  "We're scaling to 4 API replicas—what fast in-memory cache should we add for shared user sessions and rate limiting?"

function formatProvider(provider) {
  if (!provider) return 'Gemini'
  return provider.toLowerCase() === 'groq' ? 'Groq' : 'Gemini'
}

function formatShortTime(ts) {
  if (!ts) return ''
  const match = String(ts).match(/T(\d{2}:\d{2})/)
  return match ? `${match[1]} UTC` : ts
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

  const silentlyDropped = getMissingConstraints(activeVersion, constraintLedger)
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
    <section className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      {/* Compact Single-Row KPI Strip */}
      <div className="shrink-0 border-b border-slate-100 bg-white px-4 py-3">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3 py-2">
            <div className="whitespace-nowrap text-[11px] font-medium text-[#64748B]">
              Full History Tokens
            </div>
            <div className="mt-0.5 text-sm font-bold tabular-nums text-[#0F172A]">
              {fullTokens.toLocaleString()}{' '}
              <span className="text-[11px] font-normal text-[#64748B]">tok</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3 py-2">
            <div className="whitespace-nowrap text-[11px] font-medium text-[#64748B]">
              Keelmind Prompt
            </div>
            <div className="mt-0.5 text-sm font-bold tabular-nums text-[#0F172A]">
              {keelTokens.toLocaleString()}{' '}
              <span className="text-[11px] font-normal text-[#64748B]">tok</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3 py-2">
            <div className="flex items-center justify-between gap-1.5 whitespace-nowrap text-[11px] font-medium text-[#64748B]">
              <span>Context Saved</span>
              <span className="font-bold tabular-nums text-[#059669]">{savedPctNum}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                style={{ width: `${Math.min(100, Math.max(0, savedPctNum))}%` }}
                className="h-full rounded-full bg-[#10B981] transition-all duration-700"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3 py-2">
            <div className="whitespace-nowrap text-[11px] font-medium text-[#64748B]">
              Latency (ms)
            </div>
            <div className="mt-0.5 text-sm font-bold tabular-nums text-[#0F172A]">
              {latencyMs !== undefined && latencyMs !== null
                ? `${Math.round(Number(latencyMs))} ms`
                : '—'}
            </div>
          </div>
        </div>

        {/* Active Memory Used Strip */}
        {latestChatMetrics?.used_context_ids?.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-medium text-[#64748B]">Active Memory Used:</span>
            {latestChatMetrics.used_context_ids.map((cid) => (
              <span
                key={cid}
                title={cid}
                className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-medium text-[#2563EB]"
              >
                {formatMemoryLabel(cid)}
              </span>
            ))}
            {latestChatMetrics.model && (
              <span className="ml-auto text-[11px] text-[#64748B]">
                {latestChatMetrics.model} · via {formatProvider(latestChatMetrics.provider)}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Scrollable Airy Chat Bubbles */}
      <div className="flex-1 min-h-0 space-y-3 overflow-y-auto px-4 pb-4 pt-1">
        {messages.map((msg) => {
          const showSessionDivider = msg.session !== lastSession
          lastSession = msg.session
          const isUser = msg.role === 'user'
          const isHighlighted = highlightedMsgId === msg.id

          return (
            <React.Fragment key={msg.id}>
              {showSessionDivider && (
                <div className="sticky top-0 z-10 -mx-4 flex items-center gap-3 bg-white px-4 py-2">
                  <div className="h-px flex-1 bg-slate-100" />
                  <span className="rounded-full bg-slate-100 px-3 py-0.5 text-[11px] font-medium text-[#64748B]">
                    {msg.session_label || `Session ${msg.session}`}
                  </span>
                  <div className="h-px flex-1 bg-slate-100" />
                </div>
              )}

              <div
                ref={(el) => {
                  msgRefs.current[msg.id] = el
                }}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`px-4 py-3 transition-all duration-300 ${
                    isUser
                      ? 'ml-auto max-w-[85%] rounded-2xl rounded-tr-sm border border-[#DBEAFE] bg-[#EFF6FF] text-[#0F172A]'
                      : 'mr-auto max-w-[92%] rounded-2xl rounded-tl-sm border border-slate-200 bg-white text-[#1E293B] shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
                  } ${isHighlighted ? 'animate-cyan-spotlight border-[#2563EB]' : ''}`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px] text-[#64748B]">
                    <span className="font-semibold text-[#0F172A]">
                      {isUser ? 'You' : 'Keelmind'}
                    </span>
                    <span title={msg.id}>
                      {formatMessageLabel(msg.id)} · {formatShortTime(msg.timestamp)}
                    </span>
                  </div>

                  {isUser ? (
                    <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#0F172A]">
                      {msg.content}
                    </p>
                  ) : (
                    <>
                      <MarkdownContent content={msg.content} />
                      {(msg.model_used || msg.provider) && (
                        <div className="mt-2 flex items-center justify-end border-t border-slate-100 pt-1.5 text-[11px] text-[#64748B]">
                          {msg.model_used || 'gemini-3.5-flash-lite'} · via{' '}
                          <span className="ml-1 font-medium text-[#334155]">
                            {formatProvider(msg.provider)}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </React.Fragment>
          )
        })}
        <div ref={bottomRef} />
      </div>

      {/* Chat Error Banner */}
      {chatError && (
        <div className="mx-4 mb-2 flex shrink-0 items-center justify-between gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#DC2626]">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
            <span>{chatError}</span>
          </div>
          <button
            type="button"
            onClick={onClearError}
            className="text-[11px] font-semibold text-[#B91C1C] underline hover:text-[#DC2626]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Composer Area */}
      <div className="shrink-0 border-t border-slate-100 bg-white px-4 pb-3.5 pt-2.5">
        {/* Soft-Red Drift Strip / Emerald Protected Strip */}
        <div
          className={`mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-all duration-300 ${
            silentlyDropped.length > 0
              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
              : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#059669]'
          }`}
        >
          {silentlyDropped.length > 0 ? (
            <>
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
                <span>
                  <strong className="font-semibold">
                    {silentlyDropped.length} rule{silentlyDropped.length > 1 ? 's' : ''} missing in{' '}
                    {activeVersion?.version_id}
                  </strong>{' '}
                  ({silentlyDropped.map((d) => `"${d.constraint_text}"`).join(', ')}) — agent may
                  drift
                </span>
              </div>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => onRestoreConstraint(silentlyDropped[0].constraint_id)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#B91C1C] disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" />
                Restore Now
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
              <span>
                All <strong className="font-semibold tabular-nums">{totalConstraints}</strong> rules
                protected in {activeVersion?.version_id}
              </span>
            </div>
          )}
        </div>

        {/* Rounded-2xl White Composer */}
        <div className="rounded-2xl border border-slate-200 bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={handleQuickFill}
              title={DEMO_QUESTION}
              className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-medium text-[#2563EB] transition hover:bg-[#DBEAFE]"
            >
              <Sparkles className="h-3 w-3 shrink-0" />
              <span className="truncate">Quick-fill demo prompt: {DEMO_QUESTION}</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask the agent using active version memory..."
              className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-sm text-[#0F172A] placeholder-[#64748B] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || Boolean(busyAction)}
              title="Send message"
              aria-label="Send message"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-white shadow-[0_1px_2px_rgba(37,99,235,0.25)] transition hover:bg-[#1D4ED8] disabled:opacity-35"
            >
              {busyAction === 'chat' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className="h-4 w-4" />
              )}
            </button>
          </form>
        </div>
      </div>
    </section>
  )
}
