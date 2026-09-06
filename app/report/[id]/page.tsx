"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useSession } from "next-auth/react"
import { useSessionStore } from "../../../lib/store"
import type { EvaluationReport, PerQuestionFeedback, TurnRubricScore } from "../../../lib/store"
import { averagesFromTurnScores } from "../../../lib/turn-scorer"

export default function ReportPage() {
  const params = useParams()
  const id = typeof params.id === "string" ? params.id : ""
  const { status: authStatus } = useSession()
  const session = useSessionStore()
  const [report, setReport] = useState<EvaluationReport | null>(null)
  const [liveScores, setLiveScores] = useState<TurnRubricScore[]>(session.turnScores)
  const [meta, setMeta] = useState({
    targetRole: session.targetRole,
    difficulty: session.difficulty,
    interviewType: session.interviewType,
    persona: session.persona,
  })
  const [openItems, setOpenItems] = useState<number[]>([0])
  const [loading, setLoading] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (session.report) {
      setReport(session.report)
      setLiveScores(session.turnScores)
      setMeta({
        targetRole: session.targetRole,
        difficulty: session.difficulty,
        interviewType: session.interviewType,
        persona: session.persona,
      })
      return
    }

    if (authStatus !== "authenticated" || !id) return

    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/interviews/${id}`)
        if (!res.ok) return
        const data = await res.json()
        if (cancelled) return
        if (data.reportJson) setReport(data.reportJson as EvaluationReport)
        const storedTurns = (data.reportJson as EvaluationReport & { turn_scores?: TurnRubricScore[] })
          ?.turn_scores
        if (Array.isArray(storedTurns) && storedTurns.length > 0) {
          setLiveScores(storedTurns)
        }
        setMeta({
          targetRole: data.targetRole ?? "",
          difficulty: data.difficulty ?? "",
          interviewType: data.interviewType ?? "",
          persona: data.planJson?.persona ?? data.reportJson?.persona ?? "",
        })
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [
    session.report,
    session.turnScores,
    session.targetRole,
    session.difficulty,
    session.interviewType,
    session.persona,
    authStatus,
    id,
  ])

  const toggleItem = (i: number) => {
    setOpenItems((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]))
  }

  const handleDownloadPDF = async () => {
    if (typeof window === "undefined") return
    const el = document.getElementById("report-content")
    if (!el) return

    try {
      const h2cModule = await import("html2canvas")
      const html2canvas = (h2cModule.default ?? h2cModule) as typeof h2cModule.default
      const { jsPDF } = await import("jspdf")

      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: "#0E0C0A",
      })

      const imgData = canvas.toDataURL("image/png")
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })

      const pdfPageWidth = pdf.internal.pageSize.getWidth()
      const pdfPageHeight = pdf.internal.pageSize.getHeight()
      const imgHeightMm = (canvas.height * pdfPageWidth) / canvas.width

      if (imgHeightMm <= pdfPageHeight) {
        pdf.addImage(imgData, "PNG", 0, 0, pdfPageWidth, imgHeightMm)
      } else {
        let yOffset = 0
        while (yOffset < imgHeightMm) {
          if (yOffset > 0) pdf.addPage()
          pdf.addImage(imgData, "PNG", 0, -yOffset, pdfPageWidth, imgHeightMm)
          yOffset += pdfPageHeight
        }
      }

      const filename = `InterviewAI_Report_${meta.targetRole.replace(/\s+/g, "_") || "Interview"}.pdf`
      pdf.save(filename)
    } catch (err) {
      console.error("PDF export failed:", err)
      alert("PDF export failed. Use Cmd+P / Ctrl+P to print as PDF instead.")
    }
  }

  const rubric = useMemo(() => {
    if (report?.rubric_averages) return report.rubric_averages
    return averagesFromTurnScores(liveScores)
  }, [report, liveScores])

  const trajectory = useMemo(() => {
    if (report?.score_trajectory?.length) return report.score_trajectory
    return liveScores.map((s, i) => ({
      turn: i + 1,
      overall: s.overall,
      label: s.phase,
    }))
  }, [report, liveScores])

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0E0C0A] flex items-center justify-center text-white/50 text-sm">
        Assembling evidence report…
      </div>
    )
  }

  if (!report) {
    return (
      <div className="min-h-screen bg-[#0E0C0A] flex flex-col items-center justify-center gap-4 px-4">
        <p className="text-white/55 text-sm text-center">
          No report found for this session. Sign in and open it from your profile, or run a new
          interview.
        </p>
        <div className="flex gap-3">
          <Link href="/profile" className="text-sm text-white font-medium underline">
            Profile
          </Link>
          <Link href="/setup" className="text-sm text-white font-medium underline">
            New interview
          </Link>
        </div>
      </div>
    )
  }

  const hire = report.hiring_recommendation
  const hireTone =
    hire === "Strong Hire"
      ? { glow: "rgba(52,211,153,0.35)", text: "text-emerald-300", chip: "bg-emerald-500/15 border-emerald-400/30" }
      : hire === "Hire"
        ? { glow: "rgba(251,191,36,0.3)", text: "text-amber-300", chip: "bg-amber-500/15 border-amber-400/30" }
        : { glow: "rgba(248,113,113,0.3)", text: "text-red-300", chip: "bg-red-500/15 border-red-400/30" }

  const score = report.overall_score
  const ringPct = Math.max(0, Math.min(100, score))

  return (
    <div className="w-full min-h-screen bg-[#0E0C0A] text-white flex flex-col">
      <div
        className="pointer-events-none fixed inset-0 opacity-90"
        style={{
          background: `radial-gradient(ellipse 70% 45% at 50% -5%, ${hireTone.glow}, transparent 55%), radial-gradient(ellipse 40% 30% at 90% 80%, rgba(255,255,255,0.04), transparent)`,
        }}
      />

      <header className="relative z-20 w-full flex justify-center py-4 px-6 border-b border-white/10 bg-black/40 backdrop-blur-md sticky top-0">
        <div className="w-full max-w-5xl flex items-center justify-between">
          <Link href="/" className="text-white/80 text-base font-medium">
            InterviewAI
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/profile" className="text-white/50 text-sm hover:text-white">
              Profile
            </Link>
            <button
              onClick={handleDownloadPDF}
              className="px-4 py-2 border border-white/20 rounded-full text-white/80 text-sm font-medium hover:border-white/50 transition-colors"
            >
              Download PDF
            </button>
            <Link
              href="/setup"
              className="px-4 py-2 bg-white text-[#0E0C0A] rounded-full text-sm font-semibold hover:bg-white/90 transition-colors"
            >
              New Interview
            </Link>
          </div>
        </div>
      </header>

      <div className="relative z-10 flex-1 py-10 px-4">
        <div id="report-content" className="w-full max-w-5xl mx-auto flex flex-col gap-10">
          {/* Hero verdict */}
          <section className="grid lg:grid-cols-[1.1fr_0.9fr] gap-8 items-center">
            <div>
              <div className="text-[11px] uppercase tracking-[0.22em] text-white/40 mb-3">
                Evidence-backed debrief
              </div>
              <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.05] mb-3">
                {meta.targetRole || "Interview"}{" "}
                <span className="text-white/35">panel report</span>
              </h1>
              <div className="flex flex-wrap gap-2 text-xs text-white/45 mb-5">
                <span className="px-2.5 py-1 rounded-full border border-white/10 bg-white/5">
                  {meta.interviewType}
                </span>
                <span className="px-2.5 py-1 rounded-full border border-white/10 bg-white/5">
                  {meta.difficulty}
                </span>
                {meta.persona && (
                  <span className="px-2.5 py-1 rounded-full border border-white/10 bg-white/5">
                    {meta.persona}
                  </span>
                )}
              </div>
              <p className="text-white/70 text-base leading-relaxed max-w-xl">{report.summary}</p>
              {report.verdict_detail && (
                <p className="text-white/45 text-sm leading-relaxed max-w-xl mt-3">
                  {report.verdict_detail}
                </p>
              )}
            </div>

            <div className="flex flex-col items-center justify-center">
              <div className="relative w-48 h-48 sm:w-56 sm:h-56">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                  <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="8" />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="url(#scoreGrad)"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={`${(ringPct / 100) * 326.7} 326.7`}
                    className={mounted ? "transition-all duration-1000 ease-out" : ""}
                  />
                  <defs>
                    <linearGradient id="scoreGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#34d399" />
                      <stop offset="100%" stopColor="#fbbf24" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="text-5xl font-semibold tabular-nums tracking-tight">{score}</div>
                  <div className="text-[10px] uppercase tracking-[0.18em] text-white/40 mt-1">
                    Overall
                  </div>
                </div>
              </div>
              <div className={`mt-4 px-4 py-2 rounded-full border text-sm font-semibold ${hireTone.chip} ${hireTone.text}`}>
                {hire}
              </div>
              {report.confidence_note && (
                <p className="text-white/35 text-[11px] text-center max-w-xs mt-3 leading-relaxed">
                  {report.confidence_note}
                </p>
              )}
            </div>
          </section>

          {/* Rubric triad */}
          {rubric && (
            <section className="grid sm:grid-cols-3 gap-3">
              {(
                [
                  ["Communication", rubric.communication, "Clarity, pacing, signal"],
                  ["Depth", rubric.depth, "Specifics, metrics, tradeoffs"],
                  ["Structure", rubric.structure, "Arc, STAR, completeness"],
                ] as const
              ).map(([label, value, hint]) => (
                <div
                  key={label}
                  className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm"
                >
                  <div className="flex items-end justify-between mb-3">
                    <div>
                      <div className="text-xs uppercase tracking-[0.16em] text-white/40">{label}</div>
                      <div className="text-white/35 text-[11px] mt-1">{hint}</div>
                    </div>
                    <div className="text-3xl font-semibold tabular-nums">{value}</div>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-400/80 to-amber-300/80 transition-all duration-700"
                      style={{ width: `${(value / 10) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Trajectory */}
          {trajectory.length > 0 && (
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <div className="text-sm font-semibold">Live score trajectory</div>
                  <div className="text-[11px] text-white/40 mt-0.5">
                    Hidden per-turn rubric · captured during the interview
                  </div>
                </div>
                <div className="text-[10px] uppercase tracking-wider text-emerald-300/70">
                  Evidence stream
                </div>
              </div>
              <TrajectoryChart points={trajectory} />
            </section>
          )}

          {/* Strengths / gaps */}
          <section className="grid md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.06] p-5">
              <div className="text-emerald-300 text-sm font-semibold mb-3">Strengths · with receipts</div>
              <ul className="flex flex-col gap-3">
                {report.strengths.map((s, i) => (
                  <li key={i} className="text-white/75 text-sm leading-relaxed flex gap-2">
                    <span className="text-emerald-400 flex-shrink-0 mt-0.5">✦</span>
                    {s}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-amber-400/20 bg-amber-500/[0.06] p-5">
              <div className="text-amber-300 text-sm font-semibold mb-3">Gaps · with receipts</div>
              <ul className="flex flex-col gap-3">
                {report.improvement_areas.map((s, i) => (
                  <li key={i} className="text-white/75 text-sm leading-relaxed flex gap-2">
                    <span className="text-amber-400 flex-shrink-0 mt-0.5">→</span>
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Evidence highlights */}
          {report.evidence_highlights && report.evidence_highlights.length > 0 && (
            <section>
              <div className="text-sm font-semibold mb-3">Quote vault</div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {report.evidence_highlights.map((h, i) => (
                  <div
                    key={i}
                    className={`rounded-2xl border p-4 ${
                      h.kind === "strength"
                        ? "border-emerald-400/25 bg-emerald-500/5"
                        : h.kind === "gold"
                          ? "border-yellow-400/30 bg-yellow-500/5"
                          : "border-white/10 bg-white/[0.03]"
                    }`}
                  >
                    <div className="text-[10px] uppercase tracking-[0.16em] text-white/40 mb-2">
                      {h.kind}
                    </div>
                    <blockquote className="text-white/85 text-sm leading-relaxed italic mb-2">
                      “{h.quote}”
                    </blockquote>
                    <p className="text-white/40 text-xs leading-relaxed">{h.why}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Per question */}
          <section className="flex flex-col gap-3">
            <div className="text-sm font-semibold">Turn-by-turn autopsy</div>
            {report.per_question_feedback.map((item: PerQuestionFeedback, i) => {
              const live = liveScores[i]
              const c = item.communication ?? live?.communication
              const d = item.depth ?? live?.depth
              const s = item.structure ?? live?.structure
              return (
                <div
                  key={i}
                  className="rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleItem(i)}
                    className="w-full px-5 py-4 flex items-center justify-between text-left gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-white text-sm font-medium truncate">{item.question}</div>
                      <div className="text-white/40 text-xs mt-0.5 truncate">{item.answer_summary}</div>
                      {(c != null || d != null || s != null) && (
                        <div className="flex gap-3 mt-2 text-[10px] uppercase tracking-wider text-white/35">
                          {c != null && <span>C {c}</span>}
                          {d != null && <span>D {d}</span>}
                          {s != null && <span>S {s}</span>}
                        </div>
                      )}
                    </div>
                    <span
                      className={`text-lg font-semibold tabular-nums shrink-0 ${
                        item.score >= 8
                          ? "text-emerald-300"
                          : item.score >= 5
                            ? "text-amber-300"
                            : "text-red-300"
                      }`}
                    >
                      {item.score}
                      <span className="text-white/30 text-xs">/10</span>
                    </span>
                  </button>
                  {openItems.includes(i) && (
                    <div className="px-5 pb-5 flex flex-col gap-3 border-t border-white/8 pt-4">
                      {(item.evidence_quote || live?.evidenceQuote) && (
                        <blockquote className="text-sm text-white/70 italic border-l-2 border-emerald-400/40 pl-3">
                          “{item.evidence_quote || live?.evidenceQuote}”
                        </blockquote>
                      )}
                      <p className="text-white/60 text-sm leading-relaxed">{item.feedback}</p>
                      <p className="text-white/35 text-xs leading-relaxed">
                        <span className="text-white/55 font-medium">Strong answer: </span>
                        {item.what_a_great_answer_looks_like}
                      </p>
                    </div>
                  )}
                </div>
              )
            })}
          </section>

          {/* Coaching */}
          {report.coaching_plan && report.coaching_plan.length > 0 && (
            <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.05] to-transparent p-5">
              <div className="text-sm font-semibold mb-4">Coaching plan</div>
              <div className="grid sm:grid-cols-3 gap-3">
                {report.coaching_plan.map((c, i) => (
                  <div key={i} className="rounded-xl border border-white/10 bg-black/30 p-4">
                    <div className="text-xs uppercase tracking-[0.14em] text-amber-200/70 mb-2">
                      {c.focus}
                    </div>
                    <div className="text-sm text-white/85 leading-relaxed mb-2">{c.drill}</div>
                    <div className="text-[11px] text-white/40 leading-relaxed">{c.why}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {report.suggested_next_steps?.length > 0 && (
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <div className="text-sm font-semibold mb-3">Next moves</div>
              <ol className="flex flex-col gap-2">
                {report.suggested_next_steps.map((s, i) => (
                  <li key={i} className="text-white/65 text-sm leading-relaxed flex gap-3">
                    <span className="text-white/30 tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                    {s}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

function TrajectoryChart({
  points,
}: {
  points: Array<{ turn: number; overall: number; label?: string }>
}) {
  const w = 640
  const h = 120
  const pad = 12
  if (!points.length) return null
  const xs = points.map((_, i) => pad + (i * (w - pad * 2)) / Math.max(1, points.length - 1))
  const ys = points.map((p) => h - pad - (p.overall / 10) * (h - pad * 2))
  const d = xs.map((x, i) => `${i === 0 ? "M" : "L"}${x},${ys[i]}`).join(" ")
  const area = `${d} L${xs[xs.length - 1]},${h - pad} L${xs[0]},${h - pad} Z`

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-28 min-w-[280px]">
        <defs>
          <linearGradient id="trajFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(52,211,153,0.35)" />
            <stop offset="100%" stopColor="rgba(52,211,153,0)" />
          </linearGradient>
        </defs>
        {[2.5, 5, 7.5].map((v) => {
          const y = h - pad - (v / 10) * (h - pad * 2)
          return (
            <line
              key={v}
              x1={pad}
              x2={w - pad}
              y1={y}
              y2={y}
              stroke="rgba(255,255,255,0.06)"
              strokeDasharray="4 4"
            />
          )
        })}
        <path d={area} fill="url(#trajFill)" />
        <path d={d} fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinejoin="round" />
        {xs.map((x, i) => (
          <g key={i}>
            <circle cx={x} cy={ys[i]} r="4" fill="#0E0C0A" stroke="#34d399" strokeWidth="2" />
            <text x={x} y={h - 2} textAnchor="middle" fill="rgba(255,255,255,0.35)" fontSize="9">
              T{points[i].turn}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}
