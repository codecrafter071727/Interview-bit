"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useSessionStore } from "../../../lib/store"
import type { EvaluationReport, PerQuestionFeedback } from "../../../lib/store"

export default function ReportPage() {
  const session = useSessionStore()
  const [report, setReport] = useState<EvaluationReport | null>(null)
  const [openItems, setOpenItems] = useState<number[]>([0])

  useEffect(() => {
    if (session.report) setReport(session.report)
  }, [session.report])

  const toggleItem = (i: number) => {
    setOpenItems((prev) => prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i])
  }

  const handleDownloadPDF = async () => {
    if (typeof window === "undefined") return
    const el = document.getElementById("report-content")
    if (!el) return

    try {
      // html2canvas 1.4.1 is a CJS module — no .default export in ESM dynamic import
      const h2cModule = await import("html2canvas")
      const html2canvas = (h2cModule.default ?? h2cModule) as typeof h2cModule.default

      // jsPDF v4 uses named export { jsPDF }
      const { jsPDF } = await import("jspdf")

      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: "#F7F5F3",
      })

      const imgData = canvas.toDataURL("image/png")
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })

      const pdfPageWidth = pdf.internal.pageSize.getWidth()
      const pdfPageHeight = pdf.internal.pageSize.getHeight()
      const imgHeightMm = (canvas.height * pdfPageWidth) / canvas.width

      // Multi-page: split content across A4 pages if report is long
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

      const filename = `InterviewAI_Report_${session.targetRole.replace(/\s+/g, "_") || "Interview"}.pdf`
      pdf.save(filename)
    } catch (err) {
      console.error("PDF export failed:", err)
      alert("PDF export failed. Use Cmd+P / Ctrl+P to print as PDF instead.")
    }
  }

  // Hiring badge colors
  const hiringColors = {
    "Strong Hire": { bg: "bg-green-50", border: "border-green-200", text: "text-green-700" },
    "Hire": { bg: "bg-amber-50", border: "border-amber-200", text: "text-amber-700" },
    "No Hire": { bg: "bg-red-50", border: "border-red-200", text: "text-red-700" },
  }

  const hColor = report
    ? hiringColors[report.hiring_recommendation] ?? hiringColors["Hire"]
    : hiringColors["Hire"]

  // Score color
  const scoreColor = (score: number) => {
    if (score >= 80) return "text-green-600"
    if (score >= 60) return "text-amber-600"
    return "text-red-500"
  }

  return (
    <div className="w-full min-h-screen bg-[#F7F5F3] flex flex-col">
      {/* Nav */}
      <div className="w-full flex justify-center py-4 px-6 border-b border-[rgba(55,50,47,0.12)] bg-white/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="w-full max-w-[1060px] flex items-center justify-between">
          <Link href="/" className="text-[#37322F] text-base font-medium font-sans">InterviewAI</Link>
          <div className="flex gap-3">
            <button
              onClick={handleDownloadPDF}
              className="px-4 py-2 border border-[rgba(55,50,47,0.2)] rounded-full text-[#37322F] text-sm font-medium hover:border-[#37322F] transition-colors flex items-center gap-1.5"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
              Download PDF
            </button>
            <Link href="/setup">
              <div className="px-4 py-2 bg-[#37322F] rounded-full text-white text-sm font-medium hover:bg-[#2A2520] transition-colors cursor-pointer">
                Try Again
              </div>
            </Link>
          </div>
        </div>
      </div>

      <div id="report-content" className="flex-1 py-12 px-4">
        <div className="w-full max-w-[720px] mx-auto flex flex-col gap-8">

          {!report ? (
            <div className="flex flex-col items-center gap-4 py-24">
              <div className="w-10 h-10 border-2 border-[rgba(55,50,47,0.2)] border-t-[#37322F] rounded-full animate-spin" />
              <div className="text-[#605A57] text-sm">Generating your evaluation...</div>
            </div>
          ) : (
            <>
              {/* ── Header ── */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <div className="text-[#605A57] text-sm font-medium mb-1">{session.targetRole} Interview</div>
                  <h1 className="text-[#37322F] text-3xl font-semibold font-sans mb-3">Your Interview Report</h1>
                  <div className={`inline-flex px-4 py-1.5 rounded-full border text-sm font-semibold ${hColor.bg} ${hColor.border} ${hColor.text}`}>
                    {report.hiring_recommendation}
                  </div>
                </div>
                {/* Big score */}
                <div className="flex flex-col items-center bg-white border border-[rgba(55,50,47,0.12)] rounded-2xl p-6 shadow-sm min-w-[120px]">
                  <div className={`text-5xl font-bold font-sans ${scoreColor(report.overall_score)}`}>
                    {report.overall_score}
                  </div>
                  <div className="text-[#605A57] text-xs mt-1">out of 100</div>
                  <ScoreBar score={report.overall_score} className="mt-3 w-16" />
                </div>
              </div>

              {/* ── Summary ── */}
              <div className="bg-white border border-[rgba(55,50,47,0.12)] rounded-2xl p-6">
                <h2 className="text-[#37322F] text-sm font-semibold mb-3">Summary</h2>
                <p className="text-[#605A57] text-sm leading-relaxed">{report.summary}</p>
              </div>

              {/* ── Strengths & Improvements ── */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-green-50 border border-green-100 rounded-2xl p-6">
                  <h2 className="text-green-800 text-sm font-semibold mb-3 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-green-200 flex items-center justify-center text-green-700 text-xs">✓</span>
                    Strengths
                  </h2>
                  <ul className="flex flex-col gap-2">
                    {report.strengths.map((s, i) => (
                      <li key={i} className="text-green-700 text-sm flex items-start gap-2">
                        <span className="mt-1 flex-shrink-0">·</span>{s}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="bg-amber-50 border border-amber-100 rounded-2xl p-6">
                  <h2 className="text-amber-800 text-sm font-semibold mb-3 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-amber-200 flex items-center justify-center text-amber-700 text-xs">↑</span>
                    To improve
                  </h2>
                  <ul className="flex flex-col gap-2">
                    {report.improvement_areas.map((s, i) => (
                      <li key={i} className="text-amber-700 text-sm flex items-start gap-2">
                        <span className="mt-1 flex-shrink-0">·</span>{s}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* ── Per-question breakdown ── */}
              <div className="bg-white border border-[rgba(55,50,47,0.12)] rounded-2xl overflow-hidden">
                <div className="p-6 border-b border-[rgba(55,50,47,0.08)]">
                  <h2 className="text-[#37322F] text-sm font-semibold">Question-by-question breakdown</h2>
                </div>
                {report.per_question_feedback.map((q, i) => (
                  <QuestionCard
                    key={i}
                    item={q}
                    index={i}
                    isOpen={openItems.includes(i)}
                    onToggle={() => toggleItem(i)}
                    isLast={i === report.per_question_feedback.length - 1}
                  />
                ))}
              </div>

              {/* ── Next steps ── */}
              <div className="bg-[#37322F] rounded-2xl p-6">
                <h2 className="text-white text-sm font-semibold mb-4">Suggested next steps</h2>
                <ul className="flex flex-col gap-3">
                  {report.suggested_next_steps.map((step, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="text-white text-[10px] font-bold">{i + 1}</span>
                      </div>
                      <span className="text-white/80 text-sm leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* ── Actions ── */}
              <div className="flex gap-3 pb-8">
                <Link href="/setup" className="flex-1">
                  <div className="h-12 bg-[#37322F] rounded-full text-white text-sm font-medium flex items-center justify-center hover:bg-[#2A2520] transition-colors cursor-pointer">
                    Practice Again
                  </div>
                </Link>
                <Link href="/" className="flex-1">
                  <div className="h-12 border border-[rgba(55,50,47,0.2)] rounded-full text-[#37322F] text-sm font-medium flex items-center justify-center hover:border-[#37322F] transition-colors cursor-pointer">
                    Back to Home
                  </div>
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function QuestionCard({
  item, index, isOpen, onToggle, isLast,
}: {
  item: PerQuestionFeedback; index: number; isOpen: boolean; onToggle: () => void; isLast: boolean
}) {
  const scoreColor = item.score >= 8 ? "text-green-600" : item.score >= 6 ? "text-amber-600" : "text-red-500"

  return (
    <div className={`${!isLast ? "border-b border-[rgba(55,50,47,0.08)]" : ""}`}>
      <button
        onClick={onToggle}
        className="w-full px-6 py-4 flex items-center justify-between gap-4 hover:bg-[#F7F5F3] transition-colors text-left"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <span className="text-[#605A57] text-xs font-medium flex-shrink-0">Q{index + 1}</span>
          <span className="text-[#37322F] text-sm font-medium truncate">{item.question}</span>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          <div className="flex items-center gap-1">
            <span className={`text-lg font-bold ${scoreColor}`}>{item.score}</span>
            <span className="text-[#C5BDB9] text-sm">/10</span>
          </div>
          <svg
            width="16" height="16" viewBox="0 0 24 24" fill="none"
            className={`text-[#605A57] transition-transform ${isOpen ? "rotate-180" : ""}`}
          >
            <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </button>

      {isOpen && (
        <div className="px-6 pb-5 flex flex-col gap-4">
          <div>
            <div className="text-[#37322F] text-xs font-semibold mb-1.5">Your answer summary</div>
            <p className="text-[#605A57] text-sm leading-relaxed italic">&ldquo;{item.answer_summary}&rdquo;</p>
          </div>
          <div>
            <div className="text-[#37322F] text-xs font-semibold mb-1.5">Feedback</div>
            <p className="text-[#605A57] text-sm leading-relaxed">{item.feedback}</p>
          </div>
          <div className="p-4 bg-green-50 rounded-xl border border-green-100">
            <div className="text-green-800 text-xs font-semibold mb-1.5">💡 What a great answer looks like</div>
            <p className="text-green-700 text-sm leading-relaxed">{item.what_a_great_answer_looks_like}</p>
          </div>
          <ScoreBar score={item.score * 10} className="w-full" />
        </div>
      )}
    </div>
  )
}

function ScoreBar({ score, className = "" }: { score: number; className?: string }) {
  const color = score >= 80 ? "bg-green-500" : score >= 60 ? "bg-amber-500" : "bg-red-500"
  return (
    <div className={`h-1.5 bg-[rgba(55,50,47,0.1)] rounded-full overflow-hidden ${className}`}>
      <div className={`h-full ${color} rounded-full transition-all duration-700`} style={{ width: `${score}%` }} />
    </div>
  )
}
