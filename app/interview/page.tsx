"use client"

import { useEffect, useState, useRef, useCallback, type RefObject } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useSessionStore, useSettingsStore, resolveGroqKeys, resolveGeminiKeys } from "../../lib/store"
import type { Difficulty } from "../../lib/store"
import { APIRouter } from "../../lib/api-router"
import { buildAnswerEvaluationPrompt, buildEvaluationReportPrompt } from "../../lib/prompts"
import { extractJson } from "../../lib/utils"
import { saveCompletedInterview } from "../../lib/save-interview"
import { detectGoldSignals, buildGoldFollowUp } from "../../lib/signals"
import { artifactTimerFor, maxFollowUpsFor, DIFFICULTY_META } from "../../lib/interview-config"
import {
  enqueueBackgroundTurnScore,
  turnScoreFromEvalPayload,
  averagesFromTurnScores,
} from "../../lib/turn-scorer"
import type { InterviewPhase } from "../../lib/store"
import Avatar from "../../components/avatar"
import type { AvatarState } from "../../components/avatar"
import MicButton from "../../components/mic-button"
import CodePane from "../../components/code-pane"
import type { ArtifactChallenge } from "../../components/code-pane"
import { useVoice } from "../../hooks/use-voice"
import { useRoomAmbience } from "../../hooks/use-room-ambience"

const MAX_ARTIFACTS_PER_INTERVIEW = 2

function formatTimer(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, "0")}`
}

function normalizeArtifact(
  raw: {
    kind?: string
    title?: string
    prompt?: string
    language?: string
    timer_seconds?: number
  } | null | undefined,
  difficulty: Difficulty
): ArtifactChallenge | null {
  if (!raw || !raw.prompt?.trim()) return null
  const kind =
    raw.kind === "api_sketch" || raw.kind === "whiteboard" || raw.kind === "code"
      ? raw.kind
      : "code"
  const timer = Math.min(
    1200,
    Math.max(120, Number(raw.timer_seconds) || artifactTimerFor(difficulty))
  )
  return {
    kind,
    title: (raw.title || (kind === "api_sketch" ? "Sketch the API" : "Coding challenge")).slice(
      0,
      80
    ),
    prompt: raw.prompt.trim().slice(0, 600),
    language: (raw.language || "typescript").toLowerCase(),
    timerSeconds: timer,
  }
}

export default function InterviewPage() {
  const router = useRouter()
  const session = useSessionStore()
  const { inputMode, setInputMode, aiKeyMode, customGroqKeys, customGeminiKeys } =
    useSettingsStore()

  const voice = useVoice()
  const [avatarState, setAvatarState] = useState<AvatarState>("idle")
  const [textInput, setTextInput] = useState("")
  const [isAIThinking, setIsAIThinking] = useState(false)
  const [isFinished, setIsFinished] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [transcriptOpen, setTranscriptOpen] = useState(true)
  const [mobileTranscriptOpen, setMobileTranscriptOpen] = useState(false)
  const [artifact, setArtifact] = useState<ArtifactChallenge | null>(null)
  const [artifactPendingEval, setArtifactPendingEval] = useState(false)
  const chatEndRef = useRef<HTMLDivElement>(null)
  const busyRef = useRef(false)
  const startedAtRef = useRef<number | null>(null)
  const goldHuntedRef = useRef(false)
  const artifactsUsedRef = useRef(0)
  const lastRoundIndexRef = useRef(-1)
  const pendingScoreJobs = useRef<Promise<void>[]>([])
  const turnIndexRef = useRef(0)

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
  }, [session.messages, mobileTranscriptOpen, transcriptOpen])

  useEffect(() => {
    if (artifact) setMobileTranscriptOpen(false)
  }, [artifact])

  useEffect(() => {
    if (session.currentRoundIndex !== lastRoundIndexRef.current) {
      lastRoundIndexRef.current = session.currentRoundIndex
      goldHuntedRef.current = false
    }
  }, [session.currentRoundIndex])

  useEffect(() => {
    // New plan → reset hidden score stream
    turnIndexRef.current = 0
    pendingScoreJobs.current = []
  }, [plan?.opening])

  useEffect(() => {
    if (!plan || isFinished) return
    if (!startedAtRef.current) startedAtRef.current = Date.now()
    const id = setInterval(() => {
      if (!startedAtRef.current) return
      setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000))
    }, 1000)
    return () => clearInterval(id)
  }, [plan, isFinished])

  const apiRouter = useRef(new APIRouter(resolveGroqKeys(), resolveGeminiKeys()))

  useEffect(() => {
    apiRouter.current = new APIRouter(resolveGroqKeys(), resolveGeminiKeys())
  }, [aiKeyMode, customGroqKeys, customGeminiKeys])
  const handleMicStopRef = useRef<() => Promise<void>>(async () => {})

  const recordTurnScore = useCallback(
    (
      input: {
        question: string
        answer: string
        phase: InterviewPhase
      },
      evalPayload?: Parameters<typeof turnScoreFromEvalPayload>[1]
    ) => {
      const turnIndex = turnIndexRef.current++
      const meta = {
        question: input.question,
        answer: input.answer,
        phase: input.phase,
        turnIndex,
        difficulty: session.difficulty,
      }
      const fromEval = turnScoreFromEvalPayload(meta, evalPayload ?? null)
      if (fromEval) {
        useSessionStore.getState().addTurnScore(fromEval)
        return
      }
      // No scores in eval (or eval skipped) — score in background, never block the room
      const job = enqueueBackgroundTurnScore(apiRouter.current, meta, (score) => {
        useSessionStore.getState().addTurnScore(score)
      })
      pendingScoreJobs.current.push(job)
    },
    [session.difficulty]
  )

  const beginListening = useCallback(async () => {
    if (useSettingsStore.getState().inputMode !== "voice") return
    if (isFinished || useSessionStore.getState().phase === "done") return
    if (artifact) return
    setAvatarState("listening")
    await voice.startListening(() => {
      void handleMicStopRef.current()
    })
  }, [voice, isFinished, artifact])

  const askQuestion = useCallback(
    async (questionText: string, opts?: { openMic?: boolean }) => {
      const text = (questionText ?? "").trim()
      if (!text) return
      // Keep off the transcript until audio actually starts (TTS fetch can take a beat)
      const msgId = session.addMessage({
        role: "interviewer",
        content: text,
        spoken: false,
      })
      setAvatarState("speaking")
      await voice.speak(text, {
        onStart: () => {
          useSessionStore.getState().revealMessage(msgId)
        },
        onEnd: () => {
          if (opts?.openMic === false) return
          void beginListening()
        },
      })
    },
    [session, voice, beginListening]
  )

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
    setArtifact(null)
    session.setPhase("done")
    session.setStatus("evaluating")
    setAvatarState("thinking")

    // Drain background turn scorers briefly — never blocked the live interview
    try {
      await Promise.race([
        Promise.allSettled(pendingScoreJobs.current),
        new Promise((r) => setTimeout(r, 2800)),
      ])
    } catch {
      // ignore
    }

    const state = useSessionStore.getState()
    let report = null as ReturnType<typeof extractJson> | null
    let reportId = state.sessionId || crypto.randomUUID()

    try {
      const prompt = buildEvaluationReportPrompt(
        plan,
        state.messages,
        session.targetRole,
        session.difficulty,
        session.persona,
        state.turnScores
      )
      const responseStr = await apiRouter.current.call([{ role: "user", content: prompt }], {
        json: true,
        maxTokens: 4500,
      })
      report = extractJson(responseStr) as ReturnType<typeof extractJson>

      // Backfill rubric averages from live scores if model omitted them
      const liveAvg = averagesFromTurnScores(state.turnScores)
      if (report && typeof report === "object" && liveAvg) {
        const r = report as Record<string, unknown>
        if (!r.rubric_averages) r.rubric_averages = liveAvg
        if (!r.score_trajectory && state.turnScores.length) {
          r.score_trajectory = state.turnScores.map((s, i) => ({
            turn: i + 1,
            overall: s.overall,
            label: s.phase,
          }))
        }
        if (typeof r.overall_score !== "number" && liveAvg) {
          r.overall_score = Math.round(
            ((liveAvg.communication + liveAvg.depth + liveAvg.structure) / 3) * 10
          )
        }
      }

      session.setReport(report as never)
      session.setStatus("done")
    } catch (err) {
      console.error("Report generation failed:", err)
      session.setStatus("done")
    }

    try {
      const savedId = await saveCompletedInterview({
        targetRole: state.targetRole,
        targetCompany: state.targetCompany,
        interviewType: state.interviewType,
        difficulty: state.difficulty,
        persona: state.persona,
        resume: state.resumeData,
        plan: state.interviewPlan
          ? { ...state.interviewPlan, persona: state.persona }
          : state.interviewPlan,
        messages: state.messages,
        report: (report as never) ?? state.report,
        startedAt: startedAtRef.current,
        followUpCount: state.totalFollowUps,
        turnScores: state.turnScores,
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

  const advanceToNext = useCallback(
    async (opts?: { spokenOverride?: string }) => {
      if (!plan) return
      const state = useSessionStore.getState()
      const spoken = opts?.spokenOverride?.trim()

      if (state.phase === "opening" || state.currentRoundIndex < 0) {
        session.advanceRound()
        await askQuestion(spoken || plan.rounds[0].primary_question)
        return
      }

      if (state.phase === "closing") {
        await generateReport()
        return
      }

      const nextIndex = state.currentRoundIndex + 1
      if (nextIndex >= totalRounds) {
        session.setPhase("closing")
        await askQuestion(spoken || plan.closing)
        return
      }

      session.advanceRound()
      await askQuestion(spoken || plan.rounds[nextIndex].primary_question)
    },
    [plan, session, totalRounds, askQuestion, generateReport]
  )

  const openArtifactChallenge = useCallback(
    async (challenge: ArtifactChallenge, spokenAsk: string) => {
      try {
        await voice.stopListening()
      } catch {
        // ignore
      }
      session.incrementFollowUp()
      artifactsUsedRef.current += 1
      await askQuestion(spokenAsk, { openMic: false })
      setAvatarState("idle")
      setArtifact(challenge)
    },
    [askQuestion, session, voice]
  )

  const handleSubmitAnswer = useCallback(
    async (answerText: string, meta?: { fromArtifact?: boolean }) => {
      if (!answerText.trim() || !plan) return
      if (isFinished || phase === "done") return
      if (busyRef.current) return
      busyRef.current = true

      session.addMessage({ role: "candidate", content: answerText })
      setTextInput("")
      setIsAIThinking(true)
      setAvatarState("thinking")

      const fromArtifact = Boolean(meta?.fromArtifact) || artifactPendingEval
      if (fromArtifact) setArtifactPendingEval(false)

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
        const scorePhase: InterviewPhase =
          state.phase === "opening"
            ? "opening"
            : state.phase === "closing"
              ? "closing"
              : "rounds"
        const maxFollowUps = maxFollowUpsFor(session.persona, evalPhase, session.difficulty)

        const goldSignals = detectGoldSignals(answerText)
        const pressureBand = DIFFICULTY_META[session.difficulty].band !== "confidence"
        const confidenceBand = !pressureBand
        const mustHuntGold =
          evalPhase === "round" &&
          goldSignals.length > 0 &&
          !goldHuntedRef.current &&
          pressureBand

        const scoreMeta = {
          question: lastInterviewer,
          answer: answerText,
          phase: scorePhase,
        }

        // What comes after this turn if we advance (for natural bridges)
        const nextPlannedQuestion = (() => {
          if (evalPhase === "opening") return plan.rounds[0]?.primary_question ?? null
          if (evalPhase === "closing") return null
          const nextIdx = state.currentRoundIndex + 1
          if (nextIdx >= totalRounds) return plan.closing
          return plan.rounds[nextIdx]?.primary_question ?? null
        })()

        if (evalPhase === "closing" && state.followUpCount >= 1) {
          recordTurnScore(scoreMeta)
          await generateReport()
          return
        }

        // Soft-cap: still run eval on confidence so we get a spoken bridge (not a cold jump)
        const skipEval = state.followUpCount >= maxFollowUps && !mustHuntGold && !confidenceBand
        if (skipEval) {
          recordTurnScore(scoreMeta)
          await advanceToNext()
          return
        }

        const canRequestArtifact =
          evalPhase === "round" &&
          artifactsUsedRef.current < MAX_ARTIFACTS_PER_INTERVIEW &&
          !fromArtifact &&
          pressureBand &&
          (session.interviewType === "Technical" ||
            session.interviewType === "Mixed" ||
            currentRound?.type === "technical" ||
            currentRound?.type === "system_design")

        const prompt = buildAnswerEvaluationPrompt(
          lastInterviewer,
          answerText,
          plan.evaluation_rubric,
          session.interviewType,
          {
            difficulty: session.difficulty,
            persona: session.persona,
            phase: evalPhase,
            round: currentRound,
            followUpCount: state.followUpCount,
            maxFollowUps,
            recentTranscript,
            goldSignals,
            goldAlreadyHunted: goldHuntedRef.current,
            artifactJustSubmitted: fromArtifact,
            canRequestArtifact,
            nextPlannedQuestion,
          }
        )

        const responseStr = await apiRouter.current.call([{ role: "user", content: prompt }], {
          json: true,
        })
        const evaluation = extractJson<{
          decision?: string
          spoken_turn?: string
          follow_up_question?: string
          rubric?: { communication?: number; depth?: number; structure?: number }
          communication?: number
          depth?: number
          structure?: number
          evidence_quote?: string
          flags?: string[]
          artifact?: {
            kind?: string
            title?: string
            prompt?: string
            language?: string
            timer_seconds?: number
          } | null
        }>(responseStr)

        recordTurnScore(scoreMeta, evaluation)

        const spokenTurn =
          evaluation.spoken_turn?.trim() ||
          evaluation.follow_up_question?.trim() ||
          ""

        if (evalPhase === "closing") {
          if (
            evaluation.decision === "follow_up" &&
            spokenTurn &&
            state.followUpCount < 1
          ) {
            session.incrementFollowUp()
            await askQuestion(spokenTurn)
          } else {
            await generateReport()
          }
          return
        }

        if (evaluation.decision === "request_artifact" && canRequestArtifact) {
          const challenge = normalizeArtifact(evaluation.artifact, session.difficulty)
          if (challenge) {
            if (mustHuntGold) goldHuntedRef.current = true
            const spoken =
              spokenTurn ||
              `Take a few minutes on this — ${challenge.title}. ${challenge.prompt}`
            await openArtifactChallenge(challenge, spoken)
            return
          }
        }

        let decision = evaluation.decision
        let followUp =
          spokenTurn ||
          (mustHuntGold ? buildGoldFollowUp(goldSignals, answerText) : "")

        // Past soft-cap on confidence: force advance, but keep spoken bridge if model provided one
        if (state.followUpCount >= maxFollowUps && !mustHuntGold) {
          decision = "next_question"
        }

        if (mustHuntGold && decision !== "follow_up" && decision !== "redirect") {
          decision = "follow_up"
          if (!followUp) followUp = buildGoldFollowUp(goldSignals, answerText)
        }

        const wantsFollowUp =
          (decision === "follow_up" || decision === "redirect") && Boolean(followUp)

        if (wantsFollowUp && followUp) {
          if (mustHuntGold || goldSignals.length > 0) goldHuntedRef.current = true
          session.incrementFollowUp()
          await askQuestion(followUp)
        } else {
          await advanceToNext({ spokenOverride: spokenTurn || undefined })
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
    },
    [
      plan,
      currentRound,
      phase,
      session,
      askQuestion,
      advanceToNext,
      generateReport,
      isFinished,
      artifactPendingEval,
      openArtifactChallenge,
      recordTurnScore,
      totalRounds,
    ]
  )

  const handleArtifactSubmit = useCallback(
    async (payload: { code: string; language: string; timedOut: boolean }) => {
      const body = payload.code.trim() || "// (empty submission)"
      const header = payload.timedOut
        ? `[Timed-out ${artifact?.kind ?? "code"} submission — ${payload.language}]`
        : `[${artifact?.kind ?? "code"} submission — ${payload.language}]`
      const content = `${header}\n\`\`\`${payload.language}\n${body}\n\`\`\``
      setArtifact(null)
      setArtifactPendingEval(true)
      await handleSubmitAnswer(content, { fromArtifact: true })
    },
    [artifact?.kind, handleSubmitAnswer]
  )

  const handleArtifactSkip = useCallback(async () => {
    setArtifact(null)
    setArtifactPendingEval(true)
    await handleSubmitAnswer(
      "[Skipped coding pane — candidate chose not to submit written work]",
      { fromArtifact: true }
    )
  }, [handleSubmitAnswer])

  const handleMicStop = useCallback(async () => {
    const text = await voice.stopListening()
    if (text.trim()) {
      await handleSubmitAnswer(text)
    } else {
      await beginListening()
    }
  }, [voice, handleSubmitAnswer, beginListening])

  useEffect(() => {
    handleMicStopRef.current = handleMicStop
  }, [handleMicStop])

  const handleSkip = useCallback(async () => {
    if (busyRef.current || isFinished || phase === "done" || artifact) return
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
  }, [advanceToNext, generateReport, isFinished, phase, artifact])

  const handleAskClarification = useCallback(async () => {
    if (busyRef.current || isFinished || phase === "done" || phase === "closing" || artifact)
      return
    const baseQuestion = inOpening ? plan?.opening : currentRound?.primary_question
    if (!baseQuestion) return

    busyRef.current = true
    const clarificationPrompt = `You are a professional interviewer. The candidate asked for clarification. Rephrase or add context to this question in 1-2 sentences without giving away the answer: "${baseQuestion}"`
    setIsAIThinking(true)
    setAvatarState("thinking")
    try {
      const responseStr = await apiRouter.current.call([
        { role: "user", content: clarificationPrompt },
      ])
      await askQuestion(responseStr.trim())
    } catch {
      // ignore
    } finally {
      setIsAIThinking(false)
      busyRef.current = false
    }
  }, [inOpening, plan, currentRound, askQuestion, isFinished, phase, artifact])

  if (!plan) return null

  const isInteractable =
    !isAIThinking &&
    avatarState !== "speaking" &&
    !isFinished &&
    phase !== "done" &&
    !artifact &&
    voice.voiceState !== "processing"

  const progressLabel =
    isFinished || phase === "done"
      ? "Wrapping up"
      : artifact
        ? "Live exercise"
        : inOpening
          ? "Warm-up"
          : inClosing
            ? "Closing"
            : `Round ${session.currentRoundIndex + 1} / ${totalRounds}`

  const topicLabel = artifact
    ? artifact.title
    : inOpening
      ? "Introduction"
      : inClosing
        ? "Wrap-up"
        : currentRound
          ? `${currentRound.type.replace("_", " ")} · ${currentRound.topic}`
          : "Interview"

  // Transcript only shows lines that have been delivered — never spoil the question pre-TTS
  const recentMessages = session.messages
    .filter((m) => m.role === "candidate" || m.spoken !== false)
    .slice(-8)
  const interviewerPending =
    avatarState === "speaking" &&
    session.messages.some((m) => m.role === "interviewer" && m.spoken === false)

  return (
    <div className="relative w-full h-dvh max-h-dvh overflow-hidden bg-[#12100E] text-white">
      <div
        className="pointer-events-none absolute inset-0 opacity-80"
        style={{
          background:
            "radial-gradient(ellipse 90% 70% at 50% 35%, rgba(55,50,47,0.35), transparent 60%), radial-gradient(ellipse 50% 40% at 80% 90%, rgba(30,80,60,0.08), transparent)",
        }}
      />

      {/* ── Top bar ── */}
      <header
        className="absolute top-0 inset-x-0 z-30 flex items-center justify-between gap-2 px-3 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3"
      >
        <Link
          href="/"
          className="text-white/70 text-sm font-medium hover:text-white transition-colors shrink-0"
        >
          InterviewAI
        </Link>

        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 backdrop-blur-md">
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
          <div className="px-2 sm:px-3 py-1 rounded-full bg-white/5 border border-white/10 backdrop-blur-md text-[11px] sm:text-xs text-white/70 tabular-nums truncate max-w-[7.5rem] sm:max-w-none">
            {progressLabel}
          </div>
          <div className="px-2 sm:px-3 py-1 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-xs sm:text-sm font-medium tabular-nums tracking-wide">
            {formatTimer(elapsed)}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!artifact && (
            <button
              type="button"
              onClick={() => setMobileTranscriptOpen(true)}
              className="md:hidden px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] text-white/70"
              aria-label="Open transcript"
            >
              Chat
            </button>
          )}
          <button
            onClick={() => setInputMode(inputMode === "voice" ? "text" : "voice")}
            disabled={Boolean(artifact)}
            className="px-2.5 sm:px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] sm:text-xs text-white/70 hover:text-white hover:border-white/25 transition-colors disabled:opacity-40"
          >
            {inputMode === "voice" ? "Voice" : "Text"}
          </button>
        </div>
      </header>

      {/* ── Stage ── */}
      {artifact ? (
        <div
          className="absolute inset-x-0 z-20 flex items-stretch justify-center gap-3 px-2 sm:px-6"
          style={{
            top: "calc(3.25rem + env(safe-area-inset-top))",
            bottom: "calc(4.75rem + env(safe-area-inset-bottom))",
          }}
        >
          <div className="relative hidden md:block h-full min-h-0 w-[38%] max-w-md shrink-0">
            <Avatar
              state={avatarState}
              audioLevel={0}
              className="w-full h-full rounded-[1.25rem] shadow-[0_30px_120px_rgba(0,0,0,0.55)]"
            />
            <div className="absolute top-4 left-4 z-10 px-3 py-1.5 rounded-full bg-black/40 border border-white/10 text-[11px] uppercase tracking-[0.14em] text-white/70">
              {topicLabel}
            </div>
          </div>
          <div className="flex-1 min-w-0 min-h-0 w-full max-w-3xl">
            <CodePane
              challenge={artifact}
              onSubmit={handleArtifactSubmit}
              onCancel={handleArtifactSkip}
            />
          </div>
        </div>
      ) : (
        <div
          className="absolute inset-x-0 flex items-center justify-center px-2 sm:px-6"
          style={{
            top: "calc(3.25rem + env(safe-area-inset-top))",
            bottom: "calc(11.5rem + env(safe-area-inset-bottom))",
          }}
        >
          <div className="relative w-full h-full max-w-5xl min-h-0">
            <Avatar
              state={avatarState}
              audioLevel={voice.voiceState === "listening" ? voice.audioLevel : 0}
              className="w-full h-full rounded-2xl sm:rounded-[1.25rem] shadow-[0_30px_120px_rgba(0,0,0,0.55)]"
            />
            <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-black/40 border border-white/10 backdrop-blur-md text-[10px] sm:text-[11px] uppercase tracking-[0.14em] text-white/70 capitalize max-w-[70%] truncate">
              {topicLabel}
            </div>
            <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10 px-2 py-1 rounded-full bg-black/40 border border-white/10 text-[10px] text-white/50">
              {session.difficulty}
            </div>
          </div>
        </div>
      )}

      {/* ── Desktop transcript strip ── */}
      {!artifact && (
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
                <TranscriptLines
                  messages={recentMessages}
                  interviewerPending={interviewerPending}
                  isAIThinking={isAIThinking}
                  endRef={chatEndRef}
                />
              </div>
            </div>
          )}
        </aside>
      )}

      {/* ── Mobile transcript drawer ── */}
      {mobileTranscriptOpen && !artifact && (
        <div className="md:hidden fixed inset-0 z-40">
          <button
            type="button"
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            aria-label="Close transcript"
            onClick={() => setMobileTranscriptOpen(false)}
          />
          <div
            className="absolute inset-x-0 bottom-0 max-h-[72dvh] rounded-t-3xl border border-white/10 bg-[#161412] shadow-[0_-20px_60px_rgba(0,0,0,0.5)] flex flex-col"
            style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          >
            <div className="flex items-center justify-between px-4 pt-3 pb-2 border-b border-white/8">
              <div className="w-10" />
              <div className="flex flex-col items-center gap-1.5">
                <div className="w-10 h-1 rounded-full bg-white/20" />
                <span className="text-[10px] uppercase tracking-[0.16em] text-white/40">
                  Transcript
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileTranscriptOpen(false)}
                className="w-10 h-8 text-white/50 text-xs font-medium"
              >
                Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3 min-h-[40vh]">
              <TranscriptLines
                messages={recentMessages}
                interviewerPending={interviewerPending}
                isAIThinking={isAIThinking}
                endRef={chatEndRef}
                mobile
              />
            </div>
          </div>
        </div>
      )}

      {/* ── Bottom dock ── */}
      <div
        className="absolute bottom-0 inset-x-0 z-30 px-3 sm:px-4 pt-6 bg-gradient-to-t from-black/85 via-black/45 to-transparent"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto w-full max-w-xl flex flex-col gap-2.5 sm:gap-3">
          {artifact ? (
            <p className="text-center text-xs text-white/50 py-2">
              <span className="md:hidden">Full-screen exercise — submit before the timer ends.</span>
              <span className="hidden md:inline">
                Coding pane open — submit before the timer ends. Mic is paused.
              </span>
            </p>
          ) : !isFinished && phase !== "done" ? (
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

              <div className="flex gap-2 justify-center pb-0.5">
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

function TranscriptLines({
  messages,
  interviewerPending,
  isAIThinking,
  endRef,
  mobile = false,
}: {
  messages: Array<{ id: string; role: string; content: string }>
  interviewerPending: boolean
  isAIThinking: boolean
  endRef: RefObject<HTMLDivElement | null>
  mobile?: boolean
}) {
  const textSize = mobile ? "text-[13px]" : "text-[11px]"
  return (
    <>
      {messages.length === 0 && !interviewerPending && !isAIThinking && (
        <p className="text-white/30 text-xs">Waiting for the interviewer…</p>
      )}
      {messages.map((msg) => {
        const text = typeof msg.content === "string" ? msg.content : ""
        const shown =
          !mobile && text.length > 160 ? `${text.slice(0, 160)}…` : text || "…"
        return (
          <div
            key={msg.id}
            className={`${textSize} leading-relaxed ${
              msg.role === "interviewer" ? "text-white/75" : "text-emerald-200/80"
            }`}
          >
            <span className="opacity-40 mr-1">{msg.role === "interviewer" ? "I" : "You"}</span>
            {shown}
          </div>
        )
      })}
      {interviewerPending && (
        <div className={`${textSize} text-white/45 flex items-center gap-2`}>
          <span className="inline-flex gap-0.5">
            <span className="w-1 h-1 rounded-full bg-white/50 animate-pulse" />
            <span
              className="w-1 h-1 rounded-full bg-white/50 animate-pulse"
              style={{ animationDelay: "0.15s" }}
            />
            <span
              className="w-1 h-1 rounded-full bg-white/50 animate-pulse"
              style={{ animationDelay: "0.3s" }}
            />
          </span>
          Interviewer speaking…
        </div>
      )}
      {isAIThinking && (
        <div className={`${textSize} text-amber-200/70`}>Interviewer is thinking…</div>
      )}
      <div ref={endRef} />
    </>
  )
}
