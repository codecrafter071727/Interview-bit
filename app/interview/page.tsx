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

const MAX_FOLLOW_UPS = 2

export default function InterviewPage() {
  const router = useRouter()
  const session = useSessionStore()
  const { groqKeys, geminiKeys, inputMode, setInputMode } = useSettingsStore()

  const voice = useVoice()
  const [avatarState, setAvatarState] = useState<AvatarState>("idle")
  const [textInput, setTextInput] = useState("")
  const [isAIThinking, setIsAIThinking] = useState(false)
  const [isFinished, setIsFinished] = useState(false)
  const chatEndRef = useRef<HTMLDivElement>(null)
  const busyRef = useRef(false) // prevent double-submit / double-advance races

  const plan = session.interviewPlan
  const phase = session.phase
  const inOpening = phase === "opening"
  const inClosing = phase === "closing"
  const currentRound = phase === "rounds" ? plan?.rounds?.[session.currentRoundIndex] : undefined
  const totalRounds = plan?.rounds?.length ?? 0

  useEffect(() => {
    if (!plan) router.push("/setup")
  }, [plan, router])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [session.messages])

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
      ? "Finishing up..."
      : inOpening
        ? "Warm-up"
        : inClosing
          ? "Closing"
          : `Round ${session.currentRoundIndex + 1} of ${totalRounds}`

  return (
    <div className="w-full h-screen bg-[#F7F5F3] flex flex-col overflow-hidden">
      <div className="flex-shrink-0 h-14 border-b border-[rgba(55,50,47,0.12)] bg-white/80 backdrop-blur-sm flex items-center justify-between px-6">
        <Link href="/" className="text-[#37322F] text-base font-medium font-sans">InterviewAI</Link>

        <div className="flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-2">
            {plan.rounds.map((_, i) => (
              <div
                key={i}
                className={`w-2 h-2 rounded-full transition-all ${
                  inOpening || inClosing || phase === "done"
                    ? i < session.currentRoundIndex || phase === "closing" || phase === "done"
                      ? "bg-[#37322F]"
                      : "bg-[rgba(55,50,47,0.2)]"
                    : i < session.currentRoundIndex
                      ? "bg-[#37322F]"
                      : i === session.currentRoundIndex
                        ? "bg-[#37322F] scale-125"
                        : "bg-[rgba(55,50,47,0.2)]"
                }`}
              />
            ))}
          </div>
          <div className="text-[#605A57] text-xs font-medium">{progressLabel}</div>

          <button
            onClick={() => setInputMode(inputMode === "voice" ? "text" : "voice")}
            className="px-3 py-1 border border-[rgba(55,50,47,0.2)] rounded-full text-[#605A57] text-xs font-medium hover:border-[#37322F] transition-colors"
          >
            {inputMode === "voice" ? "🎙️ Voice" : "⌨️ Text"}
          </button>
        </div>
      </div>

      <div className="flex-1 flex min-h-0">
        <div className="w-[42%] flex-shrink-0 bg-[#1A1815] flex flex-col items-center justify-center gap-4 p-6">
          <Avatar state={avatarState} className="w-full max-w-[320px] aspect-[3/4]" />
          <div className="text-white/40 text-xs text-center">
            {inOpening ? (
              <span>Introduction</span>
            ) : inClosing ? (
              <span>Wrap-up</span>
            ) : currentRound ? (
              <span className="capitalize">{currentRound.type} · {currentRound.topic}</span>
            ) : (
              <span>Interview in progress</span>
            )}
          </div>
        </div>

        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-4">
            {session.messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === "candidate" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] px-4 py-3 rounded-2xl text-sm font-sans leading-relaxed ${
                    msg.role === "interviewer"
                      ? "bg-[#37322F] text-white rounded-tl-sm"
                      : "bg-white border border-[rgba(55,50,47,0.12)] text-[#37322F] rounded-tr-sm"
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}

            {isAIThinking && (
              <div className="flex justify-start">
                <div className="px-4 py-3 bg-[#37322F]/10 rounded-2xl rounded-tl-sm flex items-center gap-2">
                  <div className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <div
                        key={i}
                        className="w-2 h-2 rounded-full bg-[#37322F]/60 animate-bounce"
                        style={{ animationDelay: `${i * 0.15}s` }}
                      />
                    ))}
                  </div>
                  <span className="text-[#605A57] text-xs">AI is thinking...</span>
                </div>
              </div>
            )}

            {isFinished && (
              <div className="flex justify-center">
                <div className="px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-700 text-sm text-center">
                  <div className="font-medium mb-1">Interview complete!</div>
                  <div className="text-xs">Generating your evaluation report...</div>
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {!isFinished && phase !== "done" && (
            <div className="flex-shrink-0 border-t border-[rgba(55,50,47,0.12)] bg-white p-4 flex flex-col gap-3">
              {inputMode === "voice" && (
                <div className="flex flex-col items-center gap-3">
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
                  />
                </div>
              )}

              {inputMode === "text" && (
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
                    placeholder="Type your answer... (Enter to submit)"
                    rows={3}
                    disabled={!isInteractable}
                    className="flex-1 px-4 py-3 rounded-xl border border-[rgba(55,50,47,0.15)] bg-[#F7F5F3] text-[#37322F] text-sm font-sans placeholder-[#C5BDB9] focus:outline-none focus:border-[#37322F] resize-none disabled:opacity-50"
                  />
                  <button
                    onClick={() => handleSubmitAnswer(textInput)}
                    disabled={!isInteractable || !textInput.trim()}
                    className="px-4 py-2 bg-[#37322F] rounded-xl text-white text-sm font-medium self-end disabled:opacity-40 hover:bg-[#2A2520] transition-colors"
                  >
                    Send
                  </button>
                </div>
              )}

              <div className="flex gap-2 justify-center">
                <button
                  onClick={handleSkip}
                  disabled={!isInteractable}
                  className="px-4 py-1.5 border border-[rgba(55,50,47,0.2)] rounded-full text-[#605A57] text-xs font-medium hover:border-[#37322F] transition-colors disabled:opacity-40"
                >
                  {inClosing ? "Finish →" : "Skip →"}
                </button>
                {!inClosing && (
                  <button
                    onClick={handleAskClarification}
                    disabled={!isInteractable}
                    className="px-4 py-1.5 border border-[rgba(55,50,47,0.2)] rounded-full text-[#605A57] text-xs font-medium hover:border-[#37322F] transition-colors disabled:opacity-40"
                  >
                    Ask for clarification
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
