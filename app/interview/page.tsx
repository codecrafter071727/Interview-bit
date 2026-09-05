"use client"

import { useEffect, useState, useRef, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useSessionStore, useSettingsStore } from "../../lib/store"
import { APIRouter } from "../../lib/api-router"
import { buildAnswerEvaluationPrompt, buildEvaluationReportPrompt } from "../../lib/prompts"
import Avatar from "../../components/avatar"
import type { AvatarState } from "../../components/avatar"
import MicButton from "../../components/mic-button"
import { useVoice } from "../../hooks/use-voice"

export default function InterviewPage() {
  const router = useRouter()
  const session = useSessionStore()
  const { groqKeys, geminiKeys, inputMode, setInputMode } = useSettingsStore()

  const voice = useVoice()
  const [avatarState, setAvatarState] = useState<AvatarState>("idle")
  const [textInput, setTextInput] = useState("")
  const [isAIThinking, setIsAIThinking] = useState(false)
  const [isFinished, setIsFinished] = useState(false)
  const initialized = useRef(false)
  const chatEndRef = useRef<HTMLDivElement>(null)

  const plan = session.interviewPlan
  const currentRound = plan?.rounds?.[session.currentRoundIndex]
  const totalRounds = plan?.rounds?.length ?? 0

  // ── Redirect if no plan ──
  useEffect(() => {
    if (!plan) {
      router.push("/setup")
    }
  }, [plan, router])

  // ── Auto-scroll chat ──
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [session.messages])

  // ── Start interview with opening question ──
  useEffect(() => {
    if (initialized.current || !plan) return
    initialized.current = true
    askQuestion(plan.opening)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan])

  const apiRouter = useRef(new APIRouter(groqKeys, geminiKeys))

  // ── Speak a question via TTS + update avatar + add to chat ──
  const askQuestion = useCallback(async (questionText: string) => {
    session.addMessage({ role: "interviewer", content: questionText })
    setAvatarState("speaking")

    await voice.speak(questionText, () => {
      setAvatarState("listening")
    })
  }, [session, voice])

  // ── Submit an answer and let AI decide follow-up or next ──
  const handleSubmitAnswer = useCallback(async (answerText: string) => {
    if (!answerText.trim() || !plan || !currentRound) return

    session.addMessage({ role: "candidate", content: answerText })
    setTextInput("")
    setIsAIThinking(true)
    setAvatarState("thinking")

    try {
      const prompt = buildAnswerEvaluationPrompt(
        session.messages[session.messages.length - 2]?.content ?? currentRound.primary_question,
        answerText,
        plan.evaluation_rubric,
        session.interviewType
      )

      const responseStr = await apiRouter.current.call([{ role: "user", content: prompt }])
      const cleaned = responseStr.replace(/```json?\n?/g, "").replace(/```/g, "").trim()
      const evaluation = JSON.parse(cleaned)

      if (evaluation.decision === "follow_up" || evaluation.decision === "redirect") {
        if (evaluation.follow_up_question) {
          await askQuestion(evaluation.follow_up_question)
        } else {
          await advanceToNext()
        }
      } else {
        await advanceToNext()
      }
    } catch (err) {
      console.error("AI evaluation error:", err)
      // On error, just move forward
      await advanceToNext()
    } finally {
      setIsAIThinking(false)
    }
  }, [plan, currentRound, session, askQuestion, apiRouter])

  const advanceToNext = useCallback(async () => {
    if (!plan) return
    const nextIndex = session.currentRoundIndex + 1

    if (nextIndex >= totalRounds) {
      // Closing question then go to evaluation
      session.addMessage({ role: "interviewer", content: plan.closing })
      setAvatarState("speaking")
      await voice.speak(plan.closing, async () => {
        setAvatarState("idle")
        await generateReport()
      })
    } else {
      session.advanceRound()
      const nextRound = plan.rounds[nextIndex]
      await askQuestion(nextRound.primary_question)
    }
  }, [plan, session, totalRounds, voice, askQuestion])

  const generateReport = useCallback(async () => {
    if (!plan) return
    setIsFinished(true)
    session.setStatus("evaluating")
    setAvatarState("thinking")

    try {
      const prompt = buildEvaluationReportPrompt(
        plan,
        session.messages,
        session.targetRole,
        session.difficulty
      )
      const responseStr = await apiRouter.current.call([{ role: "user", content: prompt }])
      const cleaned = responseStr.replace(/```json?\n?/g, "").replace(/```/g, "").trim()
      const report = JSON.parse(cleaned)
      session.setReport(report)
      session.setStatus("done")
      router.push(`/report/${session.sessionId}`)
    } catch (err) {
      console.error("Report generation failed:", err)
      router.push(`/report/${session.sessionId}`)
    }
  }, [plan, session, router, apiRouter])

  // ── Voice: shared handler for both manual stop and silence auto-stop ──
  const handleMicStop = useCallback(async () => {
    const transcript = await voice.stopListening()
    if (transcript.trim()) {
      await handleSubmitAnswer(transcript)
    }
  }, [voice, handleSubmitAnswer])

  const handleSkip = useCallback(async () => {
    await advanceToNext()
  }, [advanceToNext])

  const handleAskClarification = useCallback(async () => {
    if (!currentRound) return
    const clarificationPrompt = `You are a professional interviewer. The candidate asked for clarification. Rephrase or add context to this question in 1-2 sentences without giving away the answer: "${currentRound.primary_question}"`
    setIsAIThinking(true)
    setAvatarState("thinking")
    try {
      const responseStr = await apiRouter.current.call([{ role: "user", content: clarificationPrompt }])
      await askQuestion(responseStr.trim())
    } catch {
      // ignore
    } finally {
      setIsAIThinking(false)
    }
  }, [currentRound, askQuestion, apiRouter])

  if (!plan) return null

  const isInteractable = !isAIThinking && avatarState !== "speaking" && !isFinished

  return (
    <div className="w-full h-screen bg-[#F7F5F3] flex flex-col overflow-hidden">
      {/* Header bar */}
      <div className="flex-shrink-0 h-14 border-b border-[rgba(55,50,47,0.12)] bg-white/80 backdrop-blur-sm flex items-center justify-between px-6">
        <Link href="/" className="text-[#37322F] text-base font-medium font-sans">InterviewAI</Link>

        <div className="flex items-center gap-4">
          {/* Round progress */}
          <div className="hidden sm:flex items-center gap-2">
            {plan.rounds.map((_, i) => (
              <div
                key={i}
                className={`w-2 h-2 rounded-full transition-all ${i < session.currentRoundIndex ? "bg-[#37322F]" : i === session.currentRoundIndex ? "bg-[#37322F] scale-125" : "bg-[rgba(55,50,47,0.2)]"}`}
              />
            ))}
          </div>
          <div className="text-[#605A57] text-xs font-medium">
            {isFinished ? "Finishing up..." : `Round ${Math.min(session.currentRoundIndex + 1, totalRounds)} of ${totalRounds}`}
          </div>

          {/* Mode toggle */}
          <button
            onClick={() => setInputMode(inputMode === "voice" ? "text" : "voice")}
            className="px-3 py-1 border border-[rgba(55,50,47,0.2)] rounded-full text-[#605A57] text-xs font-medium hover:border-[#37322F] transition-colors"
          >
            {inputMode === "voice" ? "🎙️ Voice" : "⌨️ Text"}
          </button>
        </div>
      </div>

      {/* Main split layout */}
      <div className="flex-1 flex min-h-0">
        {/* Left: Avatar panel */}
        <div className="w-[42%] flex-shrink-0 bg-[#1A1815] flex flex-col items-center justify-center gap-4 p-6">
          <Avatar state={avatarState} className="w-full max-w-[320px] aspect-[3/4]" />

          <div className="text-white/40 text-xs text-center">
            {currentRound ? (
              <span className="capitalize">{currentRound.type} · {currentRound.topic}</span>
            ) : (
              <span>Interview in progress</span>
            )}
          </div>
        </div>

        {/* Right: Chat + input panel */}
        <div className="flex-1 flex flex-col min-h-0">
          {/* Chat messages */}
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

            {/* AI thinking indicator */}
            {isAIThinking && (
              <div className="flex justify-start">
                <div className="px-4 py-3 bg-[#37322F]/10 rounded-2xl rounded-tl-sm flex items-center gap-2">
                  <div className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="w-2 h-2 rounded-full bg-[#37322F]/60 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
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

          {/* Input area */}
          {!isFinished && (
            <div className="flex-shrink-0 border-t border-[rgba(55,50,47,0.12)] bg-white p-4 flex flex-col gap-3">
              {/* Voice mode */}
              {inputMode === "voice" && (
                <div className="flex flex-col items-center gap-3">
                  <MicButton
                    isListening={voice.voiceState === "listening"}
                    audioLevel={voice.audioLevel}
                    transcript={voice.transcript}
                    isProcessing={voice.voiceState === "processing"}
                    silenceCountdown={voice.silenceCountdown}
                    onStart={() => isInteractable && voice.startListening(handleMicStop)}
                    onStop={handleMicStop}
                    disabled={!isInteractable}
                  />
                </div>
              )}

              {/* Text mode */}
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

              {/* Action buttons */}
              <div className="flex gap-2 justify-center">
                <button
                  onClick={handleSkip}
                  disabled={!isInteractable}
                  className="px-4 py-1.5 border border-[rgba(55,50,47,0.2)] rounded-full text-[#605A57] text-xs font-medium hover:border-[#37322F] transition-colors disabled:opacity-40"
                >
                  Skip →
                </button>
                <button
                  onClick={handleAskClarification}
                  disabled={!isInteractable}
                  className="px-4 py-1.5 border border-[rgba(55,50,47,0.2)] rounded-full text-[#605A57] text-xs font-medium hover:border-[#37322F] transition-colors disabled:opacity-40"
                >
                  Ask for clarification
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
