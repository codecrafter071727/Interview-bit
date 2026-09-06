"use client"

import { useEffect, useState, useRef, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useSessionStore, useSettingsStore } from "../../lib/store"
import { APIRouter } from "../../lib/api-router"
import { buildAnswerEvaluationPrompt, buildEvaluationReportPrompt } from "../../lib/prompts"
import { extractJson } from "../../lib/utils"
import { saveCompletedInterview } from "../../lib/save-interview"
import Avatar from "../../components/avatar"
import type { AvatarState } from "../../components/avatar"
import MicButton from "../../components/mic-button"
import { useVoice } from "../../hooks/use-voice"
import { useRoomAmbience } from "../../hooks/use-room-ambience"

const MAX_FOLLOW_UPS = 2

function formatTimer(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, "0")}`
}

export default function InterviewPage() {
  const router = useRouter()
  const session = useSessionStore()
  const { groqKeys, geminiKeys, inputMode, setInputMode } = useSettingsStore()

  const voice = useVoice()
  const [avatarState, setAvatarState] = useState<AvatarState>("idle")
  const [textInput, setTextInput] = useState("")
  const [isAIThinking, setIsAIThinking] = useState(false)
  const [isFinished, setIsFinished] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [transcriptOpen, setTranscriptOpen] = useState(true)
  const chatEndRef = useRef<HTMLDivElement>(null)
  const busyRef = useRef(false)
  const startedAtRef = useRef<number | null>(null)

  const plan = session.interviewPlan
  const phase = session.phase
  const inOpening = phase === "opening"
  const inClosing = phase === "closing"
  const currentRound = phase === "rounds" ? plan?.rounds?.[session.currentRoundIndex] : undefined
  const totalRounds = plan?.rounds?.length ?? 0

  useRoomAmbience(Boolean(plan) && !isFinished && phase !== "done", 0.04)

  useEffect(() => {
    if (!plan) router.push("/setup")
  }, [plan, router])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [session.messages])

  // Session timer
  useEffect(() => {
    if (!plan || isFinished) return
    if (!startedAtRef.current) startedAtRef.current = Date.now()
    const id = setInterval(() => {
      if (!startedAtRef.current) return
      setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000))
    }, 1000)
    return () => clearInterval(id)
  }, [plan, isFinished])

  const apiRouter = useRef(new APIRouter(groqKeys, geminiKeys))
  const handleMicStopRef = useRef<() => Promise<void>>(async () => {})

  const beginListening = useCallback(async () => {
    if (useSettingsStore.getState().inputMode !== "voice") return
    if (isFinished || useSessionStore.getState().phase === "done") return
    setAvatarState("listening")
    await voice.startListening(() => {
      void handleMicStopRef.current()
    })
  }, [voice, isFinished])

  const askQuestion = useCallback(async (questionText: string) => {
    session.addMessage({ role: "interviewer", content: questionText })
    setAvatarState("speaking")
    await voice.speak(questionText, () => {
      // Auto-open mic as soon as the interviewer finishes speaking
      void beginListening()
    })
  }, [session, voice, beginListening])

  // Start opening once per plan — never re-fire if messages already exist (remount-safe)
  useEffect(() => {
    if (!plan) return
    if (session.messages.length > 0) return
    if (phase !== "opening") return
    if (busyRef.current) return
    busyRef.current = true
    ;(async () => {
      try {
        await askQuestion(plan.opening)
      } finally {
        busyRef.current = false
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.opening])

  const generateReport = useCallback(async () => {
    if (!plan || isFinished) return
    setIsFinished(true)
    session.setPhase("done")
    session.setStatus("evaluating")
    setAvatarState("thinking")

    const state = useSessionStore.getState()
    let report = null as ReturnType<typeof extractJson> | null
    let reportId = state.sessionId || crypto.randomUUID()

    try {
      const prompt = buildEvaluationReportPrompt(
        plan,
        state.messages,
        session.targetRole,
        session.difficulty
      )
      const responseStr = await apiRouter.current.call([{ role: "user", content: prompt }], { json: true })
      report = extractJson(responseStr)
      session.setReport(report as never)
      session.setStatus("done")
    } catch (err) {
      console.error("Report generation failed:", err)
      session.setStatus("done")
    }

    // Persist after the live interview ends — no mid-session DB latency
    try {
      const savedId = await saveCompletedInterview({
        targetRole: state.targetRole,
        targetCompany: state.targetCompany,
        interviewType: state.interviewType,
        difficulty: state.difficulty,
        resume: state.resumeData,
        plan: state.interviewPlan,
        messages: state.messages,
        report: (report as never) ?? state.report,
      })
      if (savedId) {
        reportId = savedId
        session.setSessionId(savedId)
      }
    } catch (err) {
      console.error("Failed to save interview:", err)
    }

    router.push(`/report/${reportId}`)
  }, [plan, session, router, isFinished])

  const advanceToNext = useCallback(async () => {
    if (!plan) return
    const state = useSessionStore.getState()

    // Opening → first round
    if (state.phase === "opening" || state.currentRoundIndex < 0) {
      session.advanceRound() // -1 → 0, phase → rounds
      await askQuestion(plan.rounds[0].primary_question)
      return
    }

    // Closing answer → report
    if (state.phase === "closing") {
      await generateReport()
      return
    }

    const nextIndex = state.currentRoundIndex + 1
    if (nextIndex >= totalRounds) {
      session.setPhase("closing")
      await askQuestion(plan.closing)
      return
    }

    session.advanceRound()
    await askQuestion(plan.rounds[nextIndex].primary_question)
  }, [plan, session, totalRounds, askQuestion, generateReport])

  const handleSubmitAnswer = useCallback(async (answerText: string) => {
    if (!answerText.trim() || !plan) return
    if (isFinished || phase === "done") return
    if (busyRef.current) return
    busyRef.current = true

    session.addMessage({ role: "candidate", content: answerText })
    setTextInput("")
    setIsAIThinking(true)
    setAvatarState("thinking")

    try {
      const state = useSessionStore.getState()
      const messagesAfter = state.messages
      const lastInterviewer =
        [...messagesAfter].reverse().find((m) => m.role === "interviewer")?.content ??
        (state.phase === "opening"
          ? plan.opening
          : state.phase === "closing"
            ? plan.closing
            : currentRound?.primary_question ?? "")

      const recentTranscript = messagesAfter
        .slice(-10)
        .map((m) => `${m.role === "interviewer" ? "Interviewer" : "Candidate"}: ${m.content}`)
        .join("\n")

      const evalPhase =
        state.phase === "opening" ? "opening" : state.phase === "closing" ? "closing" : "round"
      const maxFollowUps = evalPhase === "opening" || evalPhase === "closing" ? 1 : MAX_FOLLOW_UPS

      // Closing: usually wrap immediately after one answer
      if (evalPhase === "closing" && state.followUpCount >= 1) {
        await generateReport()
        return
      }

      if (state.followUpCount >= maxFollowUps) {
        await advanceToNext()
        return
      }

      const prompt = buildAnswerEvaluationPrompt(
        lastInterviewer,
        answerText,
        plan.evaluation_rubric,
        session.interviewType,
        {
          difficulty: session.difficulty,
          phase: evalPhase,
          round: currentRound,
          followUpCount: state.followUpCount,
          maxFollowUps,
          recentTranscript,
        }
      )

      const responseStr = await apiRouter.current.call([{ role: "user", content: prompt }], { json: true })
      const evaluation = extractJson<{
        decision?: string
        follow_up_question?: string
      }>(responseStr)

      // Closing answers should end the interview unless tiny clarification needed
      if (evalPhase === "closing") {
        if (
          evaluation.decision === "follow_up" &&
          evaluation.follow_up_question &&
          state.followUpCount < 1
        ) {
          session.incrementFollowUp()
          await askQuestion(evaluation.follow_up_question)
        } else {
          await generateReport()
        }
        return
      }

      const wantsFollowUp =
        (evaluation.decision === "follow_up" || evaluation.decision === "redirect") &&
        Boolean(evaluation.follow_up_question)

      if (wantsFollowUp && evaluation.follow_up_question) {
        session.incrementFollowUp()
        await askQuestion(evaluation.follow_up_question)
      } else {
        await advanceToNext()
      }
    } catch (err) {
      console.error("AI evaluation error:", err)
      if (useSessionStore.getState().phase === "closing") {
        await generateReport()
      } else {
        await advanceToNext()
      }
    } finally {
      setIsAIThinking(false)
      busyRef.current = false
    }
  }, [plan, currentRound, phase, session, askQuestion, advanceToNext, generateReport, isFinished])

  const handleMicStop = useCallback(async () => {
    const text = await voice.stopListening()
    if (text.trim()) {
      await handleSubmitAnswer(text)
    } else {
      // Empty capture — reopen mic so the loop doesn't die
      await beginListening()
    }
  }, [voice, handleSubmitAnswer, beginListening])

  useEffect(() => {
    handleMicStopRef.current = handleMicStop
  }, [handleMicStop])

  const handleSkip = useCallback(async () => {
    if (busyRef.current || isFinished || phase === "done") return
    busyRef.current = true
    setIsAIThinking(true)
    try {
      if (phase === "closing") {
        await generateReport()
      } else {
        await advanceToNext()
      }
    } finally {
      setIsAIThinking(false)
      busyRef.current = false
    }
  }, [advanceToNext, generateReport, isFinished, phase])

  const handleAskClarification = useCallback(async () => {
    if (busyRef.current || isFinished || phase === "done" || phase === "closing") return
    const baseQuestion = inOpening ? plan?.opening : currentRound?.primary_question
    if (!baseQuestion) return

    busyRef.current = true
    const clarificationPrompt = `You are a professional interviewer. The candidate asked for clarification. Rephrase or add context to this question in 1-2 sentences without giving away the answer: "${baseQuestion}"`
    setIsAIThinking(true)
    setAvatarState("thinking")
    try {
      const responseStr = await apiRouter.current.call([{ role: "user", content: clarificationPrompt }])
      await askQuestion(responseStr.trim())
    } catch {
      // ignore
    } finally {
      setIsAIThinking(false)
      busyRef.current = false
    }
  }, [inOpening, plan, currentRound, askQuestion, isFinished, phase])

  if (!plan) return null

  const isInteractable =
    !isAIThinking &&
    avatarState !== "speaking" &&
    !isFinished &&
    phase !== "done" &&
    voice.voiceState !== "processing"

  const progressLabel =
    isFinished || phase === "done"
      ? "Wrapping up"
      : inOpening
        ? "Warm-up"
        : inClosing
          ? "Closing"
          : `Round ${session.currentRoundIndex + 1} / ${totalRounds}`

  const topicLabel = inOpening
    ? "Introduction"
    : inClosing
      ? "Wrap-up"
      : currentRound
        ? `${currentRound.type.replace("_", " ")} · ${currentRound.topic}`
        : "Interview"

  const recentMessages = session.messages.slice(-8)

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#12100E] text-white">
      {/* Room atmosphere */}
      <div
        className="pointer-events-none absolute inset-0 opacity-80"
        style={{
          background:
            "radial-gradient(ellipse 90% 70% at 50% 35%, rgba(55,50,47,0.35), transparent 60%), radial-gradient(ellipse 50% 40% at 80% 90%, rgba(30,80,60,0.08), transparent)",
        }}
      />

      {/* ── Top pressure bar ── */}
      <header className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-5 py-4">
        <Link href="/" className="text-white/70 text-sm font-medium hover:text-white transition-colors">
          InterviewAI
        </Link>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-md">
            {plan.rounds.map((_, i) => (
              <div
                key={i}
                className={`h-1.5 rounded-full transition-all ${
                  inOpening
                    ? "w-1.5 bg-white/20"
                    : i < session.currentRoundIndex || phase === "closing" || phase === "done"
                      ? "w-4 bg-white/80"
                      : i === session.currentRoundIndex
                        ? "w-6 bg-emerald-400"
                        : "w-1.5 bg-white/20"
                }`}
              />
            ))}
          </div>
          <div className="px-3 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-md text-xs text-white/70 tabular-nums">
            {progressLabel}
          </div>
          <div className="px-3 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-sm font-medium tabular-nums tracking-wide">
            {formatTimer(elapsed)}
          </div>
        </div>

        <button
          onClick={() => setInputMode(inputMode === "voice" ? "text" : "voice")}
          className="px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-white/70 hover:text-white hover:border-white/25 transition-colors"
        >
          {inputMode === "voice" ? "Voice" : "Text"}
        </button>
      </header>

      {/* ── Dominant avatar stage ── */}
      <div className="absolute inset-0 flex items-center justify-center pt-14 pb-[220px] sm:pb-[200px] px-3 sm:px-6">
        <div className="relative w-full h-full max-w-5xl">
          <Avatar
            state={avatarState}
            audioLevel={voice.voiceState === "listening" ? voice.audioLevel : 0}
            className="w-full h-full rounded-[1.25rem] shadow-[0_30px_120px_rgba(0,0,0,0.55)]"
          />
          <div className="absolute top-4 left-4 z-10 px-3 py-1.5 rounded-full bg-black/40 border border-white/10 backdrop-blur-md text-[11px] uppercase tracking-[0.14em] text-white/70 capitalize">
            {topicLabel}
          </div>
        </div>
      </div>

      {/* ── Thin transcript strip ── */}
      <aside
        className={`absolute top-16 right-3 bottom-[210px] z-20 w-[min(300px,34vw)] hidden md:flex flex-col transition-opacity ${
          transcriptOpen ? "opacity-100" : "opacity-40 hover:opacity-100"
        }`}
      >
        <button
          type="button"
          onClick={() => setTranscriptOpen((v) => !v)}
          className="self-end mb-2 text-[10px] uppercase tracking-wider text-white/40 hover:text-white/70"
        >
          {transcriptOpen ? "Hide strip" : "Show strip"}
        </button>
        {transcriptOpen && (
          <div className="flex-1 min-h-0 rounded-2xl border border-white/10 bg-black/35 backdrop-blur-xl overflow-hidden flex flex-col">
            <div className="px-3 py-2 border-b border-white/10 text-[10px] uppercase tracking-[0.16em] text-white/40">
              Transcript
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-3 flex flex-col gap-2.5">
              {recentMessages.length === 0 && (
                <p className="text-white/30 text-xs">Waiting for the first question…</p>
              )}
              {recentMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`text-[11px] leading-relaxed ${
                    msg.role === "interviewer" ? "text-white/75" : "text-emerald-200/80"
                  }`}
                >
                  <span className="opacity-40 mr-1">
                    {msg.role === "interviewer" ? "I" : "You"}
                  </span>
                  {msg.content.length > 160 ? `${msg.content.slice(0, 160)}…` : msg.content}
                </div>
              ))}
              {isAIThinking && (
                <div className="text-[11px] text-amber-200/70">Interviewer is thinking…</div>
              )}
              <div ref={chatEndRef} />
            </div>
          </div>
        )}
      </aside>

      {/* ── Bottom control dock ── */}
      <div className="absolute bottom-0 inset-x-0 z-30 px-4 pb-4 pt-8 bg-gradient-to-t from-black/80 via-black/40 to-transparent">
        <div className="mx-auto w-full max-w-xl flex flex-col gap-3">
          {!isFinished && phase !== "done" ? (
            <>
              {inputMode === "voice" ? (
                <MicButton
                  isListening={voice.voiceState === "listening"}
                  audioLevel={voice.audioLevel}
                  transcript={voice.transcript}
                  interimTranscript={voice.interimTranscript}
                  isProcessing={voice.voiceState === "processing"}
                  silenceCountdown={voice.silenceCountdown}
                  onStart={() => isInteractable && beginListening()}
                  onStop={handleMicStop}
                  disabled={!isInteractable && voice.voiceState !== "listening"}
                  autoMode
                  variant="dark"
                />
              ) : (
                <div className="flex gap-2">
                  <textarea
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey && isInteractable) {
                        e.preventDefault()
                        handleSubmitAnswer(textInput)
                      }
                    }}
                    placeholder="Type your answer… (Enter to send)"
                    rows={2}
                    disabled={!isInteractable}
                    className="flex-1 px-4 py-3 rounded-2xl border border-white/15 bg-white/10 text-white text-sm placeholder-white/30 focus:outline-none focus:border-white/40 resize-none disabled:opacity-50 backdrop-blur-md"
                  />
                  <button
                    onClick={() => handleSubmitAnswer(textInput)}
                    disabled={!isInteractable || !textInput.trim()}
                    className="px-4 py-2 bg-white text-[#1A1815] rounded-2xl text-sm font-semibold self-end disabled:opacity-40"
                  >
                    Send
                  </button>
                </div>
              )}

              <div className="flex gap-2 justify-center">
                <button
                  onClick={handleSkip}
                  disabled={!isInteractable}
                  className="px-4 py-1.5 border border-white/15 rounded-full text-white/55 text-xs font-medium hover:border-white/35 hover:text-white transition-colors disabled:opacity-30"
                >
                  {inClosing ? "Finish →" : "Skip →"}
                </button>
                {!inClosing && (
                  <button
                    onClick={handleAskClarification}
                    disabled={!isInteractable}
                    className="px-4 py-1.5 border border-white/15 rounded-full text-white/55 text-xs font-medium hover:border-white/35 hover:text-white transition-colors disabled:opacity-30"
                  >
                    Clarify
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="text-center py-4">
              <div className="text-white font-medium mb-1">Interview complete</div>
              <div className="text-white/50 text-xs">Generating your evaluation report…</div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
