import React from 'react'
import { formatMemoryLabel } from '../utils/formatLabels'

function renderInline(text) {
  const tokenRegex =
    /(\[(?:kv|sum|disc)_[a-zA-Z0-9_]+\]|`(?:kv|sum|disc)_[a-zA-Z0-9_]+`|\b(?:kv|sum|disc)_[a-zA-Z0-9_]+\b|`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g
  const parts = text.split(tokenRegex)

  return parts.map((part, idx) => {
    if (!part) return null
    if (
      /^\[(?:kv|sum|disc)_[a-zA-Z0-9_]+\]$/.test(part) ||
      /^`(?:kv|sum|disc)_[a-zA-Z0-9_]+`$/.test(part) ||
      /^(?:kv|sum|disc)_[a-zA-Z0-9_]+$/.test(part)
    ) {
      const rawId = part.replace(/^[\[`]|[\]`]$/g, '')
      return (
        <span
          key={idx}
          title={rawId}
          className="inline-flex items-center rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-1.5 py-0.5 text-[11px] font-medium text-[#2563EB]"
        >
          {formatMemoryLabel(rawId)}
        </span>
      )
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[11.5px] text-[#0F172A]"
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-[#0F172A]">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
      return (
        <em key={idx} className="italic text-[#334155]">
          {part.slice(1, -1)}
        </em>
      )
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>
  })
}

export default function MarkdownContent({ content }) {
  if (!content) return null

  const lines = String(content).split('\n')
  const blocks = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim()
      const codeLines = []
      i += 1
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i])
        i += 1
      }
      blocks.push({ type: 'code', lang, text: codeLines.join('\n') })
      i += 1
      continue
    }

    if (/^---+$/.test(trimmed)) {
      blocks.push({ type: 'hr' })
      i += 1
      continue
    }

    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/)
    if (hMatch) {
      blocks.push({ type: 'heading', level: hMatch[1].length, text: hMatch[2] })
      i += 1
      continue
    }

    if (trimmed.startsWith('> ')) {
      const quoteLines = []
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2))
        i += 1
      }
      blocks.push({ type: 'quote', text: quoteLines.join(' ') })
      continue
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items = []
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''))
        i += 1
      }
      blocks.push({ type: 'ul', items })
      continue
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''))
        i += 1
      }
      blocks.push({ type: 'ol', items })
      continue
    }

    if (!trimmed) {
      i += 1
      continue
    }

    const paraLines = []
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('> ') &&
      !/^---+$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim())
      i += 1
    }
    blocks.push({ type: 'p', text: paraLines.join(' ') })
  }

  return (
    <div className="space-y-2 text-[13.5px] leading-relaxed text-[#1E293B]">
      {blocks.map((block, idx) => {
        if (block.type === 'code') {
          return (
            <pre
              key={idx}
              className="overflow-x-auto rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 font-mono text-[11.5px] leading-relaxed text-[#0F172A]"
            >
              <code>{block.text}</code>
            </pre>
          )
        }
        if (block.type === 'hr') {
          return <hr key={idx} className="border-slate-200" />
        }
        if (block.type === 'heading') {
          const sizeClass =
            block.level <= 2
              ? 'text-[14px] font-bold text-[#0F172A] pt-1'
              : 'text-[13px] font-semibold text-[#0F172A] pt-0.5'
          return (
            <div key={idx} className={sizeClass}>
              {renderInline(block.text)}
            </div>
          )
        }
        if (block.type === 'quote') {
          return (
            <blockquote
              key={idx}
              className="border-l-2 border-[#2563EB]/40 bg-[#EFF6FF]/60 py-1 pl-3 text-xs text-[#334155]"
            >
              {renderInline(block.text)}
            </blockquote>
          )
        }
        if (block.type === 'ul') {
          return (
            <ul key={idx} className="space-y-1.5 pl-4">
              {block.items.map((item, j) => (
                <li
                  key={j}
                  className="relative pl-2 before:absolute before:-left-2.5 before:text-[#64748B] before:content-['•']"
                >
                  {renderInline(item)}
                </li>
              ))}
            </ul>
          )
        }
        if (block.type === 'ol') {
          return (
            <ol
              key={idx}
              className="list-decimal space-y-1.5 pl-5 marker:text-xs marker:font-medium marker:text-[#64748B]"
            >
              {block.items.map((item, j) => (
                <li key={j} className="pl-1">
                  {renderInline(item)}
                </li>
              ))}
            </ol>
          )
        }
        return <p key={idx}>{renderInline(block.text)}</p>
      })}
    </div>
  )
}
