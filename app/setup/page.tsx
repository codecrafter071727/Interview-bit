"use client"

import { useState, useCallback, useEffect, useRef, type ReactNode, type DragEvent } from "react"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import { useSessionStore, useSettingsStore, resolveGroqKeys, resolveGeminiKeys } from "../../lib/store"
import type { InterviewType, Difficulty, InterviewerPersona, ParsedResume } from "../../lib/store"
import { extractTextFromFile } from "../../lib/resume-parser"
import { APIRouter } from "../../lib/api-router"
import { buildResumeParsePrompt, buildInterviewPlanPrompt } from "../../lib/prompts"
import { extractJson } from "../../lib/utils"
import { DIFFICULTIES, DIFFICULTY_META, PERSONAS, PERSONA_META } from "../../lib/interview-config"
import AppShell, { PageHeader } from "../../components/app-shell"

type Step = 1 | 2 | 3
type LoadPhase = "idle" | "parse" | "plan"

type SavedResumeRow = {
  interviewId: string
  savedAt: string
  lastRole: string
  resume: ParsedResume
}

const INTERVIEW_TYPES: InterviewType[] = ["Technical", "Behavioral", "HR", "Mixed"]

const STEP_META: Record<Step, { label: string; title: string; subtitle: string }> = {
  1: {
    label: "Ingest",
    title: "Feed the agent your resume",
    subtitle: "Reuse a saved resume, or drop a new file / paste text. The agent structures your profile for the interview.",
  },
  2: {
    label: "Configure",
    title: "Set the interview brief",
    subtitle: "Role, company, difficulty ladder, and interviewer persona — tone and pressure change with your picks.",
  },
  3: {
    label: "Launch",
    title: "Ready when you are",
    subtitle: "Confirm the brief. The agent will draft a live interview plan and start the session.",
  },
}

const PARSE_STAGES = [
  { id: "read", label: "Reading document", detail: "Extracting text from your resume" },
  { id: "map", label: "Mapping experience", detail: "Skills, roles, projects, education" },
  { id: "structure", label: "Structuring profile", detail: "Building a machine-readable candidate model" },
  { id: "ready", label: "Profile ready", detail: "Handing off to interview configuration" },
]

const PLAN_STAGES = [
  { id: "brief", label: "Loading interview brief", detail: "Role, company, type, difficulty" },
  { id: "calibrate", label: "Calibrating difficulty", detail: "Matching question depth to your level" },
  { id: "draft", label: "Drafting question rounds", detail: "Opening, technical / behavioral arcs, closing" },
  { id: "arm", label: "Arming the interviewer", detail: "Voice + follow-up strategy online" },
]

export default function SetupPage() {
  const router = useRouter()
  const { data: authSession, status: authStatus } = useSession()
  const { aiKeyMode, customGroqKeys, customGeminiKeys } = useSettingsStore()
  const groqKeys = resolveGroqKeys({ aiKeyMode, customGroqKeys })
  const geminiKeys = resolveGeminiKeys({ aiKeyMode, customGeminiKeys })
  const session = useSessionStore()

  const [step, setStep] = useState<Step>(1)
  const [file, setFile] = useState<File | null>(null)
  const [pastedText, setPastedText] = useState("")
  const [isDragging, setIsDragging] = useState(false)
  const [parseError, setParseError] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [loadPhase, setLoadPhase] = useState<LoadPhase>("idle")
  const [stageIndex, setStageIndex] = useState(0)
  const [statusLine, setStatusLine] = useState("")
  const stageTimer = useRef<ReturnType<typeof setInterval> | null>(null)

  const [targetRole, setTargetRole] = useState("")
  const [targetCompany, setTargetCompany] = useState("")
  const [interviewType, setInterviewType] = useState<InterviewType>("Mixed")
  const [difficulty, setDifficulty] = useState<Difficulty>("Beginner")
  const [persona, setPersona] = useState<InterviewerPersona>("Chill Startup")
  const [savedResumes, setSavedResumes] = useState<SavedResumeRow[]>([])
  const [loadingSaved, setLoadingSaved] = useState(false)

  const stages = loadPhase === "plan" ? PLAN_STAGES : PARSE_STAGES

  useEffect(() => {
    if (authStatus !== "authenticated") {
      setSavedResumes([])
      return
    }
    let cancelled = false
    ;(async () => {
      setLoadingSaved(true)
      try {
        const res = await fetch("/api/resumes")
        if (!res.ok) return
        const data = await res.json()
        if (!cancelled) setSavedResumes(data.resumes ?? [])
      } catch {
        // ignore — upload flow still works
      } finally {
        if (!cancelled) setLoadingSaved(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [authStatus])

  useEffect(() => {
    if (!isLoading) {
      if (stageTimer.current) clearInterval(stageTimer.current)
      return
    }
    setStageIndex(0)
    stageTimer.current = setInterval(() => {
      setStageIndex((i) => Math.min(i + 1, stages.length - 1))
    }, 2200)
    return () => {
      if (stageTimer.current) clearInterval(stageTimer.current)
    }
  }, [isLoading, loadPhase, stages.length])

  useEffect(() => {
    if (!isLoading) return
    setStatusLine(stages[stageIndex]?.detail ?? "")
  }, [isLoading, stageIndex, stages])

  const startAgentLoad = (phase: LoadPhase, firstLine: string) => {
    setIsLoading(true)
    setLoadPhase(phase)
    setStageIndex(0)
    setStatusLine(firstLine)
    setParseError("")
  }

  const stopAgentLoad = () => {
    setIsLoading(false)
    setLoadPhase("idle")
    setStatusLine("")
    setStageIndex(0)
  }

  const handleFile = useCallback((f: File) => {
    setFile(f)
    setParseError("")
  }, [])

  const handleDrop = useCallback((e: DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const f = e.dataTransfer.files[0]
    if (f) handleFile(f)
  }, [handleFile])

  const handleUseSavedResume = (row: SavedResumeRow) => {
    setParseError("")
    setFile(null)
    setPastedText("")
    session.setResumeData(row.resume)
    session.setStatus("setup")
    setStep(2)
  }

  const handleParseResume = async () => {
    const text = pastedText.trim()
    const hasInput = file || text.length > 50
    if (!hasInput) {
      setParseError("Upload a resume or paste at least a short bio.")
      return
    }

    startAgentLoad("parse", "Opening your resume…")

    try {
      let rawText = text
      if (file) {
        setStatusLine(`Reading ${file.name}…`)
        rawText = await extractTextFromFile(file)
      }

      if (!rawText || rawText.length < 50) {
        throw new Error("Could not extract enough text. Try pasting your resume instead.")
      }

      setStageIndex(1)
      setStatusLine("Asking the model to structure your profile…")
      const api = new APIRouter(groqKeys, geminiKeys)
      const prompt = buildResumeParsePrompt(rawText)
      const jsonStr = await api.call([{ role: "user", content: prompt }], { json: true })

      setStageIndex(2)
      setStatusLine("Validating structured profile…")
      let parsed
      try {
        parsed = extractJson(jsonStr)
      } catch {
        throw new Error("The agent returned an unreadable profile. Try again.")
      }

      setStageIndex(3)
      setStatusLine("Profile locked in.")
      session.setResumeData({ ...parsed, rawText })
      session.setStatus("setup")
      await delay(450)
      stopAgentLoad()
      setStep(2)
    } catch (err) {
      stopAgentLoad()
      setParseError((err as Error).message)
    }
  }

  const handleConfigureInterview = () => {
    if (!targetRole.trim()) {
      setParseError("Enter a target role so the agent can aim the questions.")
      return
    }
    session.setTargetRole(targetRole)
    session.setTargetCompany(targetCompany)
    session.setInterviewType(interviewType)
    session.setDifficulty(difficulty)
    session.setPersona(persona)
    setParseError("")
    setStep(3)
  }

  const handleGeneratePlan = async () => {
    if (!session.resumeData) return
    startAgentLoad("plan", "Loading your interview brief…")

    try {
      setStageIndex(1)
      setStatusLine("Calibrating question depth…")
      const apiRouter = new APIRouter(groqKeys, geminiKeys)
      const prompt = buildInterviewPlanPrompt(
        session.resumeData,
        session.targetRole,
        session.targetCompany,
        session.interviewType,
        session.difficulty,
        session.persona
      )

      setStageIndex(2)
      setStatusLine("Drafting rounds and follow-up paths…")
      const jsonStr = await apiRouter.call([{ role: "user", content: prompt }], { json: true })
      const plan = extractJson(jsonStr)

      setStageIndex(3)
      setStatusLine("Interviewer armed — entering the room…")
      session.setInterviewPlan(plan)
      session.setSessionId(crypto.randomUUID())
      session.setStatus("interview")
      await delay(500)
      router.push("/interview")
    } catch (err) {
      stopAgentLoad()
      setParseError((err as Error).message)
    }
  }

  const firstName = session.resumeData?.name?.split(" ")[0] || "there"
  const meta = STEP_META[step]

  return (
    <AppShell maxWidth="max-w-xl">
      {/* Step rail */}
      <div className="flex items-center gap-1.5 mb-8">
        {([1, 2, 3] as Step[]).map((s) => {
          const active = s === step
          const done = s < step
          return (
            <div key={s} className="flex-1 flex flex-col gap-2">
              <div
                className={`h-[3px] rounded-full transition-all duration-500 ${
                  done || active ? "bg-emerald-400" : "bg-white/10"
                }`}
              />
              <div className="flex items-baseline justify-between px-0.5">
                <span
                  className={`text-[11px] font-medium tracking-wide ${
                    active ? "text-white" : "text-white/35"
                  }`}
                >
                  {STEP_META[s].label}
                </span>
                <span className="text-[10px] text-white/25 tabular-nums">0{s}</span>
              </div>
            </div>
          )
        })}
      </div>

      <PageHeader
        eyebrow={`Live agent · step ${step}/3`}
        title={meta.title}
        description={step === 2 ? `Hi ${firstName} — ${meta.subtitle}` : meta.subtitle}
      />

      <div className="flex flex-col gap-6">

          {/* ── Step 1: Upload ── */}
          {step === 1 && (
            <div className="flex flex-col gap-5">
              {/* Saved resumes (signed-in) */}
              {authStatus === "authenticated" && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] uppercase tracking-[0.14em] text-white/40 font-medium">
                      Saved resumes
                    </div>
                    {loadingSaved && (
                      <span className="text-[11px] text-white/40">Loading…</span>
                    )}
                  </div>

                  {!loadingSaved && savedResumes.length === 0 && (
                    <p className="text-white/40 text-sm leading-relaxed">
                      {authSession?.user?.name
                        ? "No saved resume yet. Complete an interview once and it’ll show up here."
                        : "Sign in to reuse a previously saved resume."}
                    </p>
                  )}

                  {savedResumes.map((row) => (
                    <div
                      key={row.interviewId}
                      className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 flex flex-col gap-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-white text-sm font-medium truncate">
                            {row.resume.name}
                          </div>
                          <div className="text-white/40 text-xs mt-0.5">
                            Last used for {row.lastRole} ·{" "}
                            {new Date(row.savedAt).toLocaleDateString()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleUseSavedResume(row)}
                          disabled={isLoading}
                          className="flex-shrink-0 h-9 px-3.5 bg-white rounded-xl text-[#0C0B0A] text-xs font-semibold hover:bg-white/90 transition-colors disabled:opacity-50"
                        >
                          Use this
                        </button>
                      </div>
                      {row.resume.skills?.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {row.resume.skills.slice(0, 8).map((s) => (
                            <span
                              key={s}
                              className="px-2 py-0.5 border border-white/10 bg-white/5 text-white/55 text-[11px]"
                            >
                              {s}
                            </span>
                          ))}
                          {row.resume.skills.length > 8 && (
                            <span className="text-white/40 text-[11px] self-center">
                              +{row.resume.skills.length - 8}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {authStatus === "authenticated" && savedResumes.length > 0 && (
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-px bg-white/10" />
                  <span className="text-white/40 text-[11px] uppercase tracking-wider">or upload new</span>
                  <div className="flex-1 h-px bg-white/10" />
                </div>
              )}

              <div
                onDrop={handleDrop}
                onDragOver={(e) => {
                  e.preventDefault()
                  setIsDragging(true)
                }}
                onDragLeave={() => setIsDragging(false)}
                onClick={() => document.getElementById("file-input")?.click()}
                className={`relative border border-dashed rounded-2xl p-8 flex flex-col items-center gap-3 cursor-pointer transition-all duration-300 ${
                  isDragging
                    ? "border-emerald-400/50 bg-white/[0.06] shadow-[0_0_0_4px_rgba(52,211,153,0.08)]"
                    : "border-white/20 bg-white/[0.03] hover:bg-white/[0.06] hover:border-white/35"
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-white flex items-center justify-center">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"
                      stroke="#0C0B0A"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                {file ? (
                  <div className="text-center">
                    <div className="text-white text-sm font-medium">{file.name}</div>
                    <div className="text-white/40 text-xs mt-1">
                      {(file.size / 1024).toFixed(0)} KB · click to replace
                    </div>
                  </div>
                ) : (
                  <div className="text-center">
                    <div className="text-white text-sm font-medium">Drop PDF or DOCX</div>
                    <div className="text-white/40 text-xs mt-1">or click to browse — agent reads it client-side</div>
                  </div>
                )}
                <input
                  id="file-input"
                  type="file"
                  accept=".pdf,.docx,.doc"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleFile(e.target.files[0])
                  }}
                />
              </div>

              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-white/10" />
                <span className="text-white/40 text-[11px] uppercase tracking-wider">or paste</span>
                <div className="flex-1 h-px bg-white/10" />
              </div>

              <textarea
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Paste resume text — the agent will parse skills, experience, and projects…"
                rows={6}
                className="w-full px-4 py-3 rounded-2xl border border-white/10 bg-white/5 text-white text-sm font-sans placeholder-white/25 focus:outline-none focus:border-white/35 focus:bg-white/8 resize-none transition-colors"
              />

              {parseError && <ErrorLine message={parseError} />}

              <button
                onClick={handleParseResume}
                disabled={isLoading}
                className="w-full h-12 bg-white rounded-2xl text-[#0C0B0A] text-sm font-semibold font-sans hover:bg-white/90 transition-all disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                Run resume agent →
              </button>
            </div>
          )}

          {/* ── Step 2: Configure ── */}
          {step === 2 && (
            <div className="flex flex-col gap-5">
              {session.resumeData?.skills?.length ? (
                <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="text-[11px] uppercase tracking-[0.14em] text-white/40 font-medium">
                      Agent extracted
                    </div>
                    <div className="text-[11px] text-white/55">
                      {session.resumeData.skills.length} skills
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {session.resumeData.skills.slice(0, 12).map((s) => (
                      <span
                        key={s}
                        className="px-2 py-0.5 border border-white/10 bg-white/5 text-white/55 text-xs"
                      >
                        {s}
                      </span>
                    ))}
                    {session.resumeData.skills.length > 12 && (
                      <span className="text-white/40 text-xs self-center">
                        +{session.resumeData.skills.length - 12}
                      </span>
                    )}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                <Field label="Target role *">
                  <input
                    type="text"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="e.g. Software Engineering Intern"
                    className={inputClass}
                  />
                </Field>
                <Field label="Target company (optional)">
                  <input
                    type="text"
                    value={targetCompany}
                    onChange={(e) => setTargetCompany(e.target.value)}
                    placeholder="e.g. Google, a fintech startup…"
                    className={inputClass}
                  />
                </Field>

                <Field label="Interview type">
                  <div className="flex flex-wrap gap-2">
                    {INTERVIEW_TYPES.map((t) => (
                      <ChoiceChip
                        key={t}
                        active={interviewType === t}
                        onClick={() => setInterviewType(t)}
                        label={t}
                      />
                    ))}
                  </div>
                </Field>

                <Field label="Difficulty ladder">
                  <p className="text-xs text-white/40 mb-2 -mt-1">
                    From first-interview confidence up to senior bar — pick where you are today.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {DIFFICULTIES.map((d) => (
                      <ChoiceChip
                        key={d}
                        active={difficulty === d}
                        onClick={() => setDifficulty(d)}
                        label={d}
                      />
                    ))}
                  </div>
                  <p className="text-xs text-white/55 mt-2 leading-relaxed">
                    {DIFFICULTY_META[difficulty].blurb}
                  </p>
                </Field>

                <Field label="Interviewer persona">
                  <p className="text-xs text-white/40 mb-2 -mt-1">
                    Tone, pacing, and how hard they push on follow-ups.
                  </p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {PERSONAS.map((p) => {
                      const active = persona === p
                      const meta = PERSONA_META[p]
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setPersona(p)}
                          className={`text-left rounded-2xl border px-3 py-3 transition-colors ${
                            active
                              ? "border-white bg-white text-[#0C0B0A]"
                              : "border-white/12 bg-white/[0.03] text-white/75 hover:border-white/25"
                          }`}
                        >
                          <div className="text-sm font-semibold">{p}</div>
                          <div
                            className={`text-[11px] mt-1 leading-snug ${
                              active ? "text-[#0C0B0A]/65" : "text-white/40"
                            }`}
                          >
                            {meta.blurb}
                          </div>
                          <div
                            className={`text-[10px] uppercase tracking-wider mt-2 ${
                              active ? "text-[#0C0B0A]/40" : "text-white/30"
                            }`}
                          >
                            Follow-ups · {meta.followUpAggression}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </Field>
              </div>

              {parseError && <ErrorLine message={parseError} />}

              <div className="flex gap-3">
                <button onClick={() => setStep(1)} className={ghostBtn}>
                  Back
                </button>
                <button onClick={handleConfigureInterview} className={primaryBtn}>
                  Continue to launch →
                </button>
              </div>
            </div>
          )}

          {/* ── Step 3: Confirm ── */}
          {step === 3 && (
            <div className="flex flex-col gap-5">
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 flex flex-col gap-3">
                <div className="text-[11px] uppercase tracking-[0.14em] text-white/40 font-medium mb-1">
                  Brief locked
                </div>
                <SummaryRow label="Candidate" value={session.resumeData?.name || "—"} />
                <SummaryRow label="Target role" value={session.targetRole} />
                {session.targetCompany && <SummaryRow label="Company" value={session.targetCompany} />}
                <SummaryRow label="Interview type" value={session.interviewType} />
                <SummaryRow label="Difficulty" value={session.difficulty} />
                <SummaryRow label="Persona" value={session.persona} />
              </div>

              <div className="flex items-center gap-4 p-4 rounded-2xl bg-[#1A1815]">
                <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-white flex-shrink-0 flex items-center justify-center">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="8" r="4" stroke="#0C0B0A" strokeWidth="1.5" />
                    <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" stroke="#0C0B0A" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  <span className="absolute bottom-1 right-1 w-2 h-2 rounded-full bg-emerald-400" />
                </div>
                <div className="min-w-0">
                  <div className="text-white text-sm font-medium">{session.persona} standing by</div>
                  <div className="text-white/45 text-xs mt-0.5">
                    {session.difficulty} · ~{session.interviewType === "Mixed" ? 5 : 4} rounds ·{" "}
                    {PERSONA_META[session.persona].followUpAggression} follow-ups
                  </div>
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-emerald-400/90 text-[11px]">Online</span>
                  </div>
                </div>
              </div>

              {parseError && <ErrorLine message={parseError} />}

              <div className="flex gap-3">
                <button onClick={() => setStep(2)} className={ghostBtn} disabled={isLoading}>
                  Back
                </button>
                <button onClick={handleGeneratePlan} disabled={isLoading} className={primaryBtn}>
                  Generate plan & enter interview →
                </button>
              </div>
            </div>
          )}
        </div>

      {/* Agentic loading overlay */}
      {isLoading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#141210] shadow-[0_24px_80px_rgba(0,0,0,0.55)] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-40" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
                </span>
                <span className="text-white text-sm font-medium">
                  {loadPhase === "plan" ? "Interview agent" : "Resume agent"}
                </span>
              </div>
              <span className="text-[11px] text-white/35 tabular-nums font-mono">
                {Math.min(Math.round(((stageIndex + 1) / stages.length) * 100), 98)}%
              </span>
            </div>

            <div className="px-5 py-5 flex flex-col gap-4">
              <div className="font-mono text-[13px] text-white/80 leading-relaxed min-h-[2.5rem]">
                <span className="text-white/30 select-none">› </span>
                {statusLine}
                <span className="inline-block w-[6px] h-[14px] ml-0.5 align-middle bg-emerald-400/70 animate-pulse" />
              </div>

              <div className="flex flex-col gap-2.5">
                {stages.map((s, i) => {
                  const state = i < stageIndex ? "done" : i === stageIndex ? "active" : "pending"
                  return (
                    <div
                      key={s.id}
                      className={`flex items-start gap-3 transition-opacity duration-300 ${
                        state === "pending" ? "opacity-35" : "opacity-100"
                      }`}
                    >
                      <div className="mt-0.5 w-4 h-4 flex items-center justify-center flex-shrink-0">
                        {state === "done" ? (
                          <svg width="12" height="10" viewBox="0 0 12 10" fill="none">
                            <path
                              d="M1 5l3.5 3.5L11 1"
                              stroke="#34d399"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        ) : state === "active" ? (
                          <div className="w-3 h-3 border-2 border-emerald-400/25 border-t-emerald-400 rounded-full animate-spin" />
                        ) : (
                          <div className="w-1.5 h-1.5 rounded-full bg-white/25" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`text-sm ${
                            state === "active" ? "text-white font-medium" : "text-white/55"
                          }`}
                        >
                          {s.label}
                        </div>
                        {state === "active" && (
                          <div className="text-[11px] text-white/35 mt-0.5">{s.detail}</div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="h-1 rounded-full bg-white/8 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 rounded-full transition-all duration-700 ease-out"
                  style={{ width: `${((stageIndex + 1) / stages.length) * 100}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}

const inputClass =
  "w-full px-4 py-3 rounded-xl border border-white/12 bg-white/5 text-white text-sm font-sans placeholder-white/25 focus:outline-none focus:border-white/35 focus:bg-white/8 transition-colors"

const primaryBtn =
  "flex-1 h-12 bg-white rounded-2xl text-[#0C0B0A] text-sm font-semibold font-sans hover:bg-white/90 transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center"

const ghostBtn =
  "h-12 px-6 border border-white/15 rounded-2xl text-white/55 text-sm font-medium font-sans hover:border-white/35 hover:text-white transition-colors disabled:opacity-40"

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <label className="text-white/70 text-xs font-medium mb-1.5 block">{label}</label>
      {children}
    </div>
  )
}

function ChoiceChip({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3.5 py-2 text-sm font-medium transition-all border rounded-[10px] ${
        active
          ? "bg-white text-[#0C0B0A] border-white"
          : "border-white/15 text-white/50 hover:border-white/35 hover:text-white bg-transparent"
      }`}
    >
      {label}
    </button>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-center gap-4">
      <span className="text-white/40 text-sm font-sans">{label}</span>
      <span className="text-white text-sm font-medium font-sans text-right">{value}</span>
    </div>
  )
}

function ErrorLine({ message }: { message: string }) {
  return (
    <div className="px-3.5 py-2.5 rounded-xl border border-red-400/30 bg-red-500/10 text-red-300 text-sm font-sans">
      {message}
    </div>
  )
}
