"use client"

import { useEffect, useRef, useState, useCallback } from "react"

export type ArtifactKind = "code" | "api_sketch" | "whiteboard"

export interface ArtifactChallenge {
  kind: ArtifactKind
  title: string
  prompt: string
  language: string
  timerSeconds: number
}

interface CodePaneProps {
  challenge: ArtifactChallenge
  onSubmit: (payload: { code: string; language: string; timedOut: boolean }) => void
  onCancel?: () => void
}

const LANG_OPTIONS = [
  "typescript",
  "javascript",
  "python",
  "java",
  "go",
  "sql",
  "json",
  "text",
]

function formatRemain(sec: number) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${s.toString().padStart(2, "0")}`
}

export default function CodePane({ challenge, onSubmit, onCancel }: CodePaneProps) {
  const [code, setCode] = useState(starterFor(challenge))
  const [language, setLanguage] = useState(challenge.language || "typescript")
  const [remain, setRemain] = useState(challenge.timerSeconds)
  const submittedRef = useRef(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const codeRef = useRef(code)
  const languageRef = useRef(language)
  const onSubmitRef = useRef(onSubmit)
  const lineCount = Math.max(1, code.split("\n").length)

  codeRef.current = code
  languageRef.current = language
  onSubmitRef.current = onSubmit

  const submit = useCallback((timedOut: boolean) => {
    if (submittedRef.current) return
    submittedRef.current = true
    onSubmitRef.current({
      code: codeRef.current,
      language: languageRef.current,
      timedOut,
    })
  }, [])

  useEffect(() => {
    submittedRef.current = false
    setCode(starterFor(challenge))
    setLanguage(challenge.language || "typescript")
    setRemain(challenge.timerSeconds)
  }, [challenge])

  useEffect(() => {
    const id = setInterval(() => {
      setRemain((r) => {
        if (r <= 1) {
          clearInterval(id)
          queueMicrotask(() => submit(true))
          return 0
        }
        return r - 1
      })
    }, 1000)
    return () => clearInterval(id)
  }, [challenge, submit])

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Tab") return
    e.preventDefault()
    const el = e.currentTarget
    const start = el.selectionStart
    const end = el.selectionEnd
    const next = code.slice(0, start) + "  " + code.slice(end)
    setCode(next)
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = start + 2
    })
  }

  const urgent = remain <= 60
  const kindLabel =
    challenge.kind === "api_sketch"
      ? "API sketch"
      : challenge.kind === "whiteboard"
        ? "Whiteboard"
        : "Code"

  return (
    <div className="flex flex-col h-full min-h-0 rounded-xl sm:rounded-2xl border border-white/12 bg-[#0E0D0C]/95 backdrop-blur-xl overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.55)]">
      <div className="flex items-start justify-between gap-2 sm:gap-3 px-3 sm:px-4 py-2.5 sm:py-3 border-b border-white/10">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] uppercase tracking-[0.16em] text-emerald-300/80">
              {kindLabel}
            </span>
            <span
              className={`text-xs font-medium tabular-nums px-2 py-0.5 rounded-full border ${
                urgent
                  ? "text-red-300 border-red-400/40 bg-red-500/10"
                  : "text-white/70 border-white/15 bg-white/5"
              }`}
            >
              {formatRemain(remain)}
            </span>
          </div>
          <h3 className="text-sm font-semibold text-white truncate">{challenge.title}</h3>
          <p className="text-xs text-white/55 mt-1 leading-relaxed line-clamp-2 sm:line-clamp-3">
            {challenge.prompt}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="text-xs bg-white/8 border border-white/15 rounded-lg px-2 py-1.5 text-white/80 focus:outline-none max-w-[6.5rem] sm:max-w-none"
          >
            {LANG_OPTIONS.map((l) => (
              <option key={l} value={l} className="bg-[#1A1815]">
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex font-mono text-[13px] leading-6">
        <div
          className="hidden sm:block select-none text-right text-white/25 px-2 py-3 border-r border-white/8 bg-black/20 overflow-hidden"
          aria-hidden
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <textarea
          ref={textareaRef}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={onKeyDown}
          spellCheck={false}
          className="flex-1 min-h-0 w-full resize-none bg-transparent text-white/90 p-3 focus:outline-none caret-emerald-300 text-[16px] sm:text-[13px]"
          placeholder={
            challenge.kind === "api_sketch"
              ? "// Sketch routes, payloads, status codes…"
              : "// Write your solution…"
          }
        />
      </div>

      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3 border-t border-white/10 bg-black/30">
        <p className="hidden sm:block text-[11px] text-white/40">
          Tab inserts spaces · timer auto-submits
        </p>
        <div className="flex gap-2 w-full sm:w-auto justify-end">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-1.5 rounded-full border border-white/15 text-xs text-white/55 hover:text-white hover:border-white/35"
            >
              Skip
            </button>
          )}
          <button
            type="button"
            onClick={() => submit(false)}
            className="px-4 py-1.5 rounded-full bg-white text-[#1A1815] text-xs font-semibold hover:bg-white/90"
          >
            Submit work
          </button>
        </div>
      </div>
    </div>
  )
}

function starterFor(challenge: ArtifactChallenge): string {
  if (challenge.kind === "api_sketch") {
    return `// ${challenge.title}\n// Sketch the API below\n\nGET /\nPOST /\n\n// Request\n{\n  \n}\n\n// Response\n{\n  \n}\n`
  }
  if (challenge.kind === "whiteboard") {
    return `// Whiteboard notes / pseudocode\n// ${challenge.title}\n\n`
  }
  const lang = challenge.language || "typescript"
  if (lang === "python") {
    return `# ${challenge.title}\n\ndef solve():\n    pass\n`
  }
  if (lang === "sql") {
    return `-- ${challenge.title}\n\nSELECT\n`
  }
  return `// ${challenge.title}\n\nfunction solve() {\n  // …\n}\n`
}
