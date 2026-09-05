"use client"

import { useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useSessionStore, useSettingsStore } from "../../lib/store"
import type { InterviewType, Difficulty } from "../../lib/store"
import { extractTextFromFile } from "../../lib/resume-parser"
import { APIRouter } from "../../lib/api-router"
import { buildResumeParsePrompt, buildInterviewPlanPrompt } from "../../lib/prompts"

type Step = 1 | 2 | 3

const INTERVIEW_TYPES: InterviewType[] = ["Technical", "Behavioral", "HR", "Mixed"]
const DIFFICULTIES: Difficulty[] = ["Internship", "Mid", "Senior", "Staff"]

export default function SetupPage() {
  const router = useRouter()
  const { groqKeys, geminiKeys } = useSettingsStore()
  const session = useSessionStore()

  const [step, setStep] = useState<Step>(1)
  const [file, setFile] = useState<File | null>(null)
  const [pastedText, setPastedText] = useState("")
  const [isDragging, setIsDragging] = useState(false)
  const [parseError, setParseError] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [loadingMessage, setLoadingMessage] = useState("")

  // Step 2 selections
  const [targetRole, setTargetRole] = useState("")
  const [targetCompany, setTargetCompany] = useState("")
  const [interviewType, setInterviewType] = useState<InterviewType>("Mixed")
  const [difficulty, setDifficulty] = useState<Difficulty>("Mid")

  // ── File handling ──

  const handleFile = useCallback((f: File) => {
    setFile(f)
    setParseError("")
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const f = e.dataTransfer.files[0]
    if (f) handleFile(f)
  }, [handleFile])

  // ── Step 1 → 2: Parse resume ──

  const handleParseResume = async () => {
    const text = pastedText.trim()
    const hasInput = file || text.length > 50
    if (!hasInput) {
      setParseError("Please upload a file or paste your resume text.")
      return
    }

    setIsLoading(true)
    setLoadingMessage("Parsing your resume...")
    setParseError("")

    try {
      let rawText = text
      if (file) {
        rawText = await extractTextFromFile(file)
      }

      if (!rawText || rawText.length < 50) {
        throw new Error("Could not extract text from the file. Try pasting your resume as text instead.")
      }

      setLoadingMessage("Extracting structured data with AI...")
      const router = new APIRouter(groqKeys, geminiKeys)
      const prompt = buildResumeParsePrompt(rawText)
      const jsonStr = await router.call([{ role: "user", content: prompt }])

      let parsed
      try {
        // Strip markdown code fences if present
        const cleaned = jsonStr.replace(/```json?\n?/g, "").replace(/```/g, "").trim()
        parsed = JSON.parse(cleaned)
      } catch {
        throw new Error("AI returned invalid JSON. Please try again.")
      }

      session.setResumeData({ ...parsed, rawText })
      session.setStatus("setup")
      setStep(2)
    } catch (err) {
      setParseError((err as Error).message)
    } finally {
      setIsLoading(false)
      setLoadingMessage("")
    }
  }

  // ── Step 2 → 3: Save config ──

  const handleConfigureInterview = () => {
    if (!targetRole.trim()) {
      setParseError("Please enter a target role.")
      return
    }
    session.setTargetRole(targetRole)
    session.setTargetCompany(targetCompany)
    session.setInterviewType(interviewType)
    session.setDifficulty(difficulty)
    setParseError("")
    setStep(3)
  }

  // ── Step 3: Generate plan and start interview ──

  const handleGeneratePlan = async () => {
    if (!session.resumeData) return
    setIsLoading(true)
    setLoadingMessage("Generating your personalized interview plan...")

    try {
      const apiRouter = new APIRouter(groqKeys, geminiKeys)
      const prompt = buildInterviewPlanPrompt(
        session.resumeData,
        session.targetRole,
        session.targetCompany,
        session.interviewType,
        session.difficulty
      )
      const jsonStr = await apiRouter.call([{ role: "user", content: prompt }])
      const cleaned = jsonStr.replace(/```json?\n?/g, "").replace(/```/g, "").trim()
      const plan = JSON.parse(cleaned)

      session.setInterviewPlan(plan)
      session.setSessionId(crypto.randomUUID())
      session.setStatus("interview")

      router.push("/interview")
    } catch (err) {
      setParseError((err as Error).message)
      setIsLoading(false)
      setLoadingMessage("")
    }
  }

  return (
    <div className="w-full min-h-screen bg-[#F7F5F3] flex flex-col">
      {/* Nav */}
      <div className="w-full flex justify-center py-4 px-6 border-b border-[rgba(55,50,47,0.12)]">
        <div className="w-full max-w-[1060px] flex items-center justify-between">
          <Link href="/" className="text-[#37322F] text-lg font-medium font-sans">InterviewAI</Link>
          <Link href="/settings" className="text-[rgba(49,45,43,0.70)] text-sm font-medium font-sans hover:text-[#37322F] transition-colors">Settings</Link>
        </div>
      </div>

      {/* Progress bar */}
      <div className="w-full h-0.5 bg-[rgba(55,50,47,0.08)]">
        <div
          className="h-full bg-[#37322F] transition-all duration-500 ease-out"
          style={{ width: `${(step / 3) * 100}%` }}
        />
      </div>

      <div className="flex-1 flex items-center justify-center py-12 px-4">
        <div className="w-full max-w-xl">
          {/* Step indicator */}
          <div className="flex items-center gap-2 mb-8">
            {[1, 2, 3].map((s) => (
              <div key={s} className="flex items-center gap-2">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium transition-all ${s <= step ? "bg-[#37322F] text-white" : "bg-[rgba(55,50,47,0.1)] text-[#605A57]"}`}>
                  {s < step ? (
                    <svg width="12" height="10" viewBox="0 0 12 10" fill="none"><path d="M1 5l3.5 3.5L11 1" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  ) : s}
                </div>
                {s < 3 && <div className={`h-px w-12 transition-all ${s < step ? "bg-[#37322F]" : "bg-[rgba(55,50,47,0.15)]"}`} />}
              </div>
            ))}
            <div className="ml-2 text-[#605A57] text-xs font-medium">
              {step === 1 && "Upload resume"}
              {step === 2 && "Configure interview"}
              {step === 3 && "Review & start"}
            </div>
          </div>

          {/* ── Step 1: Upload ── */}
          {step === 1 && (
            <div className="bg-white rounded-2xl border border-[rgba(55,50,47,0.12)] p-8 flex flex-col gap-6">
              <div>
                <h1 className="text-[#37322F] text-2xl font-semibold font-sans mb-2">Upload your resume</h1>
                <p className="text-[#605A57] text-sm font-sans">We&apos;ll parse it and build a personalized interview plan just for you.</p>
              </div>

              {/* Drop zone */}
              <div
                onDrop={handleDrop}
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
                onDragLeave={() => setIsDragging(false)}
                onClick={() => document.getElementById("file-input")?.click()}
                className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center gap-3 cursor-pointer transition-all ${isDragging ? "border-[#37322F] bg-[#37322F]/5" : "border-[rgba(55,50,47,0.2)] hover:border-[rgba(55,50,47,0.4)] hover:bg-[#F7F5F3]"}`}
              >
                <div className="w-12 h-12 rounded-full bg-[#37322F]/8 flex items-center justify-center">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" stroke="#37322F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </div>
                {file ? (
                  <div className="text-center">
                    <div className="text-[#37322F] text-sm font-medium">{file.name}</div>
                    <div className="text-[#605A57] text-xs mt-1">{(file.size / 1024).toFixed(0)} KB — click to change</div>
                  </div>
                ) : (
                  <div className="text-center">
                    <div className="text-[#37322F] text-sm font-medium">Drop PDF or DOCX here</div>
                    <div className="text-[#605A57] text-xs mt-1">or click to browse</div>
                  </div>
                )}
                <input id="file-input" type="file" accept=".pdf,.docx,.doc" className="hidden" onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]) }} />
              </div>

              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-[rgba(55,50,47,0.12)]" />
                <span className="text-[#605A57] text-xs">or paste text</span>
                <div className="flex-1 h-px bg-[rgba(55,50,47,0.12)]" />
              </div>

              <textarea
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Paste your resume text here..."
                rows={6}
                className="w-full px-4 py-3 rounded-xl border border-[rgba(55,50,47,0.15)] bg-[#F7F5F3] text-[#37322F] text-sm font-sans placeholder-[#C5BDB9] focus:outline-none focus:border-[#37322F] resize-none"
              />

              {parseError && <p className="text-red-600 text-sm font-sans">{parseError}</p>}

              <button
                onClick={handleParseResume}
                disabled={isLoading}
                className="w-full h-12 bg-[#37322F] rounded-full text-white text-sm font-medium font-sans hover:bg-[#2A2520] transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    {loadingMessage}
                  </>
                ) : "Parse Resume →"}
              </button>
            </div>
          )}

          {/* ── Step 2: Configure ── */}
          {step === 2 && (
            <div className="bg-white rounded-2xl border border-[rgba(55,50,47,0.12)] p-8 flex flex-col gap-6">
              <div>
                <h1 className="text-[#37322F] text-2xl font-semibold font-sans mb-2">
                  Configure your interview
                </h1>
                <p className="text-[#605A57] text-sm font-sans">
                  Hi {session.resumeData?.name?.split(" ")[0] || "there"} — let&apos;s tailor this to your target role.
                </p>
              </div>

              {/* Parsed skills preview */}
              {session.resumeData?.skills?.length ? (
                <div className="p-4 bg-[#F7F5F3] rounded-xl">
                  <div className="text-[#37322F] text-xs font-medium mb-2">Detected skills</div>
                  <div className="flex flex-wrap gap-1.5">
                    {session.resumeData.skills.slice(0, 12).map((s) => (
                      <span key={s} className="px-2 py-0.5 bg-white border border-[rgba(55,50,47,0.15)] rounded-full text-[#605A57] text-xs">{s}</span>
                    ))}
                    {session.resumeData.skills.length > 12 && (
                      <span className="text-[#605A57] text-xs self-center">+{session.resumeData.skills.length - 12} more</span>
                    )}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col gap-4">
                <div>
                  <label className="text-[#37322F] text-xs font-medium mb-1.5 block">Target role *</label>
                  <input
                    type="text"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="e.g. Senior Software Engineer"
                    className="w-full px-4 py-3 rounded-xl border border-[rgba(55,50,47,0.15)] bg-[#F7F5F3] text-[#37322F] text-sm font-sans placeholder-[#C5BDB9] focus:outline-none focus:border-[#37322F]"
                  />
                </div>
                <div>
                  <label className="text-[#37322F] text-xs font-medium mb-1.5 block">Target company (optional)</label>
                  <input
                    type="text"
                    value={targetCompany}
                    onChange={(e) => setTargetCompany(e.target.value)}
                    placeholder="e.g. Google, a fintech startup..."
                    className="w-full px-4 py-3 rounded-xl border border-[rgba(55,50,47,0.15)] bg-[#F7F5F3] text-[#37322F] text-sm font-sans placeholder-[#C5BDB9] focus:outline-none focus:border-[#37322F]"
                  />
                </div>

                <div>
                  <label className="text-[#37322F] text-xs font-medium mb-2 block">Interview type</label>
                  <div className="flex flex-wrap gap-2">
                    {INTERVIEW_TYPES.map((t) => (
                      <button
                        key={t}
                        onClick={() => setInterviewType(t)}
                        className={`px-4 py-2 rounded-full text-sm font-medium transition-all border ${interviewType === t ? "bg-[#37322F] text-white border-[#37322F]" : "border-[rgba(55,50,47,0.2)] text-[#605A57] hover:border-[#37322F]"}`}
                      >{t}</button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[#37322F] text-xs font-medium mb-2 block">Difficulty level</label>
                  <div className="flex flex-wrap gap-2">
                    {DIFFICULTIES.map((d) => (
                      <button
                        key={d}
                        onClick={() => setDifficulty(d)}
                        className={`px-4 py-2 rounded-full text-sm font-medium transition-all border ${difficulty === d ? "bg-[#37322F] text-white border-[#37322F]" : "border-[rgba(55,50,47,0.2)] text-[#605A57] hover:border-[#37322F]"}`}
                      >{d}</button>
                    ))}
                  </div>
                </div>
              </div>

              {parseError && <p className="text-red-600 text-sm font-sans">{parseError}</p>}

              <div className="flex gap-3">
                <button onClick={() => setStep(1)} className="h-12 px-6 border border-[rgba(55,50,47,0.2)] rounded-full text-[#605A57] text-sm font-medium font-sans hover:border-[#37322F] transition-colors">
                  Back
                </button>
                <button
                  onClick={handleConfigureInterview}
                  className="flex-1 h-12 bg-[#37322F] rounded-full text-white text-sm font-medium font-sans hover:bg-[#2A2520] transition-colors"
                >
                  Review & Generate Plan →
                </button>
              </div>
            </div>
          )}

          {/* ── Step 3: Confirm ── */}
          {step === 3 && (
            <div className="bg-white rounded-2xl border border-[rgba(55,50,47,0.12)] p-8 flex flex-col gap-6">
              <div>
                <h1 className="text-[#37322F] text-2xl font-semibold font-sans mb-2">Ready to begin</h1>
                <p className="text-[#605A57] text-sm font-sans">Review your setup, then generate your interview plan.</p>
              </div>

              {/* Summary card */}
              <div className="p-5 bg-[#F7F5F3] rounded-xl flex flex-col gap-3">
                <SummaryRow label="Name" value={session.resumeData?.name || "—"} />
                <SummaryRow label="Target role" value={session.targetRole} />
                {session.targetCompany && <SummaryRow label="Company" value={session.targetCompany} />}
                <SummaryRow label="Interview type" value={session.interviewType} />
                <SummaryRow label="Difficulty" value={session.difficulty} />
              </div>

              {/* Avatar preview */}
              <div className="flex items-center gap-4 p-4 bg-[#1A1815] rounded-xl">
                <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#37322F] flex-shrink-0">
                  <img src="/videos/interview.mp4" alt="" className="hidden" />
                  <div className="w-full h-full bg-gradient-to-b from-[#4A4540] to-[#1A1815] flex items-center justify-center">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="8" r="4" stroke="white" strokeWidth="1.5"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" stroke="white" strokeWidth="1.5" strokeLinecap="round"/></svg>
                  </div>
                </div>
                <div>
                  <div className="text-white text-sm font-medium mb-0.5">Your AI Interviewer</div>
                  <div className="text-white/50 text-xs">Will ask ~5 questions • Voice-enabled via Deepgram</div>
                  <div className="flex items-center gap-1 mt-1.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                    <div className="text-green-400 text-xs">Ready</div>
                  </div>
                </div>
              </div>

              {parseError && <p className="text-red-600 text-sm font-sans">{parseError}</p>}

              <div className="flex gap-3">
                <button onClick={() => setStep(2)} className="h-12 px-6 border border-[rgba(55,50,47,0.2)] rounded-full text-[#605A57] text-sm font-medium font-sans hover:border-[#37322F] transition-colors">
                  Back
                </button>
                <button
                  onClick={handleGeneratePlan}
                  disabled={isLoading}
                  className="flex-1 h-12 bg-[#37322F] rounded-full text-white text-sm font-medium font-sans hover:bg-[#2A2520] transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {isLoading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      {loadingMessage}
                    </>
                  ) : "Generate Plan & Start Interview 🎙️"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-[#605A57] text-sm font-sans">{label}</span>
      <span className="text-[#37322F] text-sm font-medium font-sans">{value}</span>
    </div>
  )
}
