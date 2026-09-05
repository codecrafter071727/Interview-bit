"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useSession } from "next-auth/react"
import { useSessionStore } from "../../../lib/store"
import type { EvaluationReport, PerQuestionFeedback } from "../../../lib/store"

export default function ReportPage() {
  const params = useParams()
  const id = typeof params.id === "string" ? params.id : ""
  const { status: authStatus } = useSession()
  const session = useSessionStore()
  const [report, setReport] = useState<EvaluationReport | null>(null)
  const [meta, setMeta] = useState({
    targetRole: session.targetRole,
    difficulty: session.difficulty,
    interviewType: session.interviewType,
  })
  const [openItems, setOpenItems] = useState<number[]>([0])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (session.report) {
      setReport(session.report)
      setMeta({
        targetRole: session.targetRole,
        difficulty: session.difficulty,
        interviewType: session.interviewType,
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
        setMeta({
          targetRole: data.targetRole ?? "",
          difficulty: data.difficulty ?? "",
          interviewType: data.interviewType ?? "",
        })
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [session.report, session.targetRole, session.difficulty, session.interviewType, authStatus, id])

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
        backgroundColor: "#F7F5F3",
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

  const hiringColors = {
    "Strong Hire": { bg: "bg-green-50", border: "border-green-200", text: "text-green-700" },
    Hire: { bg: "bg-amber-50", border: "border-amber-200", text: "text-amber-700" },
    "No Hire": { bg: "bg-red-50", border: "border-red-200", text: "text-red-700" },
  }

  const hColor = report
    ? hiringColors[report.hiring_recommendation] ?? hiringColors.Hire
    : hiringColors.Hire

  const scoreColor = (score: number) => {
    if (score >= 8) return "text-green-600"
    if (score >= 5) return "text-amber-600"
    return "text-red-500"
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F5F3] flex items-center justify-center text-[#605A57] text-sm">
        Loading report…
      </div>
    )
  }

  if (!report) {
    return (
      <div className="min-h-screen bg-[#F7F5F3] flex flex-col items-center justify-center gap-4 px-4">
        <p className="text-[#605A57] text-sm text-center">
          No report found for this session. Sign in and open it from your profile, or run a new interview.
        </p>
        <div className="flex gap-3">
          <Link href="/profile" className="text-sm text-[#37322F] font-medium underline">
            Profile
          </Link>
          <Link href="/setup" className="text-sm text-[#37322F] font-medium underline">
            New interview
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full min-h-screen bg-[#F7F5F3] flex flex-col">
      <div className="w-full flex justify-center py-4 px-6 border-b border-[rgba(55,50,47,0.12)] bg-white/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="w-full max-w-[800px] flex items-center justify-between">
          <Link href="/" className="text-[#37322F] text-base font-medium font-sans">
            InterviewAI
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/profile" className="text-[#605A57] text-sm hover:text-[#37322F]">
              Profile
            </Link>
            <button
              onClick={handleDownloadPDF}
              className="px-4 py-2 border border-[rgba(55,50,47,0.2)] rounded-full text-[#37322F] text-sm font-medium hover:border-[#37322F] transition-colors"
            >
              Download PDF
            </button>
            <Link
              href="/setup"
              className="px-4 py-2 bg-[#37322F] rounded-full text-white text-sm font-medium hover:bg-[#2A2520] transition-colors"
            >
              New Interview
            </Link>
          </div>
        </div>
      </div>

      <div className="flex-1 py-12 px-4">
        <div id="report-content" className="w-full max-w-[800px] mx-auto flex flex-col gap-8">
          <div className="text-center">
            <div className="text-[#605A57] text-sm font-medium mb-1">{meta.targetRole} Interview</div>
            <h1 className="text-[#37322F] text-3xl font-semibold font-sans mb-3">Your Interview Report</h1>
            <div className="flex items-center justify-center gap-3 text-[#8A827C] text-xs">
              <span>{meta.interviewType}</span>
              <span>·</span>
              <span>{meta.difficulty}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
            <div className="flex flex-col items-center">
              <div className="text-5xl font-semibold text-[#37322F] tabular-nums">{report.overall_score}</div>
              <div className="text-[#605A57] text-xs mt-1">Overall score</div>
            </div>
            <div className={`px-4 py-2 rounded-xl border ${hColor.bg} ${hColor.border}`}>
              <div className={`text-sm font-semibold ${hColor.text}`}>{report.hiring_recommendation}</div>
            </div>
          </div>

          <p className="text-[#605A57] text-sm leading-relaxed text-center max-w-xl mx-auto">{report.summary}</p>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="bg-white border border-[rgba(55,50,47,0.1)] rounded-2xl p-5">
              <div className="text-[#37322F] text-sm font-semibold mb-3">Strengths</div>
              <ul className="flex flex-col gap-2">
                {report.strengths.map((s, i) => (
                  <li key={i} className="text-[#605A57] text-sm leading-relaxed flex gap-2">
                    <span className="text-green-600 flex-shrink-0">+</span>
                    {s}
                  </li>
                ))}
              </ul>
            </div>
            <div className="bg-white border border-[rgba(55,50,47,0.1)] rounded-2xl p-5">
              <div className="text-[#37322F] text-sm font-semibold mb-3">Improve</div>
              <ul className="flex flex-col gap-2">
                {report.improvement_areas.map((s, i) => (
                  <li key={i} className="text-[#605A57] text-sm leading-relaxed flex gap-2">
                    <span className="text-amber-600 flex-shrink-0">→</span>
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="text-[#37322F] text-sm font-semibold">Per-question feedback</div>
            {report.per_question_feedback.map((item: PerQuestionFeedback, i) => (
              <div key={i} className="bg-white border border-[rgba(55,50,47,0.1)] rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleItem(i)}
                  className="w-full px-5 py-4 flex items-center justify-between text-left"
                >
                  <div className="min-w-0 pr-4">
                    <div className="text-[#37322F] text-sm font-medium truncate">{item.question}</div>
                    <div className="text-[#8A827C] text-xs mt-0.5">{item.answer_summary}</div>
                  </div>
                  <span className={`text-sm font-semibold tabular-nums ${scoreColor(item.score)}`}>
                    {item.score}/10
                  </span>
                </button>
                {openItems.includes(i) && (
                  <div className="px-5 pb-4 flex flex-col gap-2 border-t border-[rgba(55,50,47,0.06)] pt-3">
                    <p className="text-[#605A57] text-sm leading-relaxed">{item.feedback}</p>
                    <p className="text-[#8A827C] text-xs leading-relaxed">
                      <span className="font-medium text-[#605A57]">Strong answer: </span>
                      {item.what_a_great_answer_looks_like}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>

          {report.suggested_next_steps?.length > 0 && (
            <div className="bg-white border border-[rgba(55,50,47,0.1)] rounded-2xl p-5">
              <div className="text-[#37322F] text-sm font-semibold mb-3">Suggested next steps</div>
              <ul className="flex flex-col gap-2">
                {report.suggested_next_steps.map((s, i) => (
                  <li key={i} className="text-[#605A57] text-sm leading-relaxed">
                    {i + 1}. {s}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
