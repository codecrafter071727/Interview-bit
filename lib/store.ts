import { create } from "zustand"
import { persist } from "zustand/middleware"

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ParsedResume {
  name: string
  email?: string
  skills: string[]
  experience: Array<{
    company: string
    role: string
    duration: string
    description: string
  }>
  projects: Array<{
    name: string
    description: string
    tech: string[]
  }>
  education: Array<{
    institution: string
    degree: string
    year: string
  }>
  rawText: string
}

export interface FollowUpTriggers {
  vague_answer?: string
  good_answer?: string
  technical_claim?: string
}

export interface InterviewRound {
  type: "behavioral" | "technical" | "hr" | "system_design"
  topic: string
  primary_question: string
  follow_up_triggers: FollowUpTriggers
}

export interface EvaluationRubric {
  communication: string
  technical_depth: string
  problem_solving: string
}

export interface InterviewPlan {
  opening: string
  rounds: InterviewRound[]
  closing: string
  evaluation_rubric: EvaluationRubric
}

export interface Message {
  id: string
  role: "interviewer" | "candidate"
  content: string
  questionIndex?: number
  timestamp: number
  /** Interviewer lines stay hidden in the transcript until TTS actually starts */
  spoken?: boolean
}

/** Live interview progression inside a session */
export type InterviewPhase = "opening" | "rounds" | "closing" | "done"

export interface PerQuestionFeedback {
  question: string
  answer_summary: string
  score: number
  feedback: string
  what_a_great_answer_looks_like: string
  /** Evidence-backed axes when available */
  communication?: number
  depth?: number
  structure?: number
  evidence_quote?: string
}

export interface TurnRubricScore {
  id: string
  turnIndex: number
  phase: InterviewPhase
  question: string
  answerExcerpt: string
  communication: number // 0-10
  depth: number // 0-10
  structure: number // 0-10
  overall: number // 0-10 avg
  evidenceQuote: string
  flags: string[]
  timestamp: number
}

export interface EvaluationReport {
  overall_score: number
  summary: string
  strengths: string[]
  improvement_areas: string[]
  per_question_feedback: PerQuestionFeedback[]
  hiring_recommendation: "Strong Hire" | "Hire" | "No Hire"
  suggested_next_steps: string[]
  /** Evidence-backed extensions */
  rubric_averages?: {
    communication: number
    depth: number
    structure: number
  }
  score_trajectory?: Array<{ turn: number; overall: number; label?: string }>
  evidence_highlights?: Array<{
    kind: "strength" | "gap" | "gold"
    quote: string
    why: string
  }>
  coaching_plan?: Array<{ focus: string; drill: string; why: string }>
  verdict_detail?: string
  confidence_note?: string
}

export type InterviewStatus =
  | "idle"
  | "setup"
  | "parsing"
  | "planning"
  | "ready"
  | "interview"
  | "evaluating"
  | "done"

export type InputMode = "voice" | "text"

export type InterviewType = "Technical" | "Behavioral" | "HR" | "Mixed"
/** Confidence ladder → senior bar */
export type Difficulty =
  | "Very Easy"
  | "Easy"
  | "Beginner"
  | "Mid"
  | "Tough"
  | "Advanced"
  | "Senior"

/** Changes tone, pacing, and follow-up aggression */
export type InterviewerPersona = "Chill Startup" | "FAANG Grilling" | "Bar-Raiser"


// ─── Settings Store (persisted to localStorage) ───────────────────────────────

// Read all NEXT_PUBLIC_ env vars for keys (available at runtime in browser)
function getEnvGroqKeys(): string[] {
  const keys = [
    process.env.NEXT_PUBLIC_GROQ_KEY_1,
    process.env.NEXT_PUBLIC_GROQ_KEY_2,
    process.env.NEXT_PUBLIC_GROQ_KEY_3,
    process.env.NEXT_PUBLIC_GROQ_KEY_4,
    process.env.NEXT_PUBLIC_GROQ_KEY_5,
    process.env.NEXT_PUBLIC_GROQ_KEY_6,
  ].filter(Boolean) as string[]
  return keys.length ? keys : []
}

function getEnvGeminiKeys(): string[] {
  const keys = [
    process.env.NEXT_PUBLIC_GEMINI_KEY_1,
    process.env.NEXT_PUBLIC_GEMINI_KEY_2,
    process.env.NEXT_PUBLIC_GEMINI_KEY_3,
    process.env.NEXT_PUBLIC_GEMINI_KEY_4,
  ].filter(Boolean) as string[]
  return keys.length ? keys : []
}

interface SettingsState {
  groqKeys: string[]
  geminiKeys: string[]
  deepgramKey: string
  inputMode: InputMode
  setGroqKeys: (keys: string[]) => void
  setGeminiKeys: (keys: string[]) => void
  setDeepgramKey: (key: string) => void
  setInputMode: (mode: InputMode) => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      groqKeys: getEnvGroqKeys(),
      geminiKeys: getEnvGeminiKeys(),
      deepgramKey: process.env.NEXT_PUBLIC_DEEPGRAM_KEY ?? "",
      inputMode: "voice",
      setGroqKeys: (keys) => set({ groqKeys: keys }),
      setGeminiKeys: (keys) => set({ geminiKeys: keys }),
      setDeepgramKey: (key) => set({ deepgramKey: key }),
      setInputMode: (mode) => set({ inputMode: mode }),
    }),
    { 
      name: "interviewai-settings",
      // Env vars always win over cached localStorage values
      merge: (persisted, current) => ({
        ...current,
        ...(persisted as Partial<SettingsState>),
        // Always override keys from env if env has them
        groqKeys: getEnvGroqKeys().length
          ? getEnvGroqKeys()
          : (persisted as Partial<SettingsState>)?.groqKeys ?? current.groqKeys,
        geminiKeys: getEnvGeminiKeys().length
          ? getEnvGeminiKeys()
          : (persisted as Partial<SettingsState>)?.geminiKeys ?? current.geminiKeys,
        deepgramKey:
          process.env.NEXT_PUBLIC_DEEPGRAM_KEY
            ? process.env.NEXT_PUBLIC_DEEPGRAM_KEY
            : (persisted as Partial<SettingsState>)?.deepgramKey ?? current.deepgramKey,
      }),
    }
  )
)

// ─── Session Store (NOT persisted — reset each session) ───────────────────────

interface SessionState {
  sessionId: string | null
  status: InterviewStatus
  resumeData: ParsedResume | null
  targetRole: string
  targetCompany: string
  interviewType: InterviewType
  difficulty: Difficulty
  persona: InterviewerPersona
  interviewPlan: InterviewPlan | null
  messages: Message[]
  currentRoundIndex: number // -1 = opening warm-up; 0..n-1 = planned rounds
  phase: InterviewPhase
  isFollowUp: boolean
  followUpCount: number
  /** Cumulative follow-ups across the whole interview (never resets per round) */
  totalFollowUps: number
  report: EvaluationReport | null
  turnScores: TurnRubricScore[]

  // Actions
  setSessionId: (id: string) => void
  setStatus: (status: InterviewStatus) => void
  setResumeData: (data: ParsedResume) => void
  setTargetRole: (role: string) => void
  setTargetCompany: (company: string) => void
  setInterviewType: (type: InterviewType) => void
  setDifficulty: (level: Difficulty) => void
  setPersona: (persona: InterviewerPersona) => void
  setInterviewPlan: (plan: InterviewPlan) => void
  addMessage: (message: Omit<Message, "id" | "timestamp">) => string
  revealMessage: (id: string) => void
  addTurnScore: (score: Omit<TurnRubricScore, "id" | "timestamp">) => void
  advanceRound: () => void
  setPhase: (phase: InterviewPhase) => void
  setIsFollowUp: (v: boolean) => void
  incrementFollowUp: () => void
  resetFollowUps: () => void
  setReport: (report: EvaluationReport) => void
  resetSession: () => void
}

const sessionDefaults = {
  sessionId: null,
  status: "idle" as InterviewStatus,
  resumeData: null,
  targetRole: "",
  targetCompany: "",
  interviewType: "Mixed" as InterviewType,
  difficulty: "Beginner" as Difficulty,
  persona: "Chill Startup" as InterviewerPersona,
  interviewPlan: null,
  messages: [],
  currentRoundIndex: -1,
  phase: "opening" as InterviewPhase,
  isFollowUp: false,
  followUpCount: 0,
  totalFollowUps: 0,
  report: null,
  turnScores: [] as TurnRubricScore[],
}

export const useSessionStore = create<SessionState>()((set) => ({
  ...sessionDefaults,

  setSessionId: (id) => set({ sessionId: id }),
  setStatus: (status) => set({ status }),
  setResumeData: (data) => set({ resumeData: data }),
  setTargetRole: (role) => set({ targetRole: role }),
  setTargetCompany: (company) => set({ targetCompany: company }),
  setInterviewType: (type) => set({ interviewType: type }),
  setDifficulty: (level) => set({ difficulty: level }),
  setPersona: (persona) => set({ persona }),
  setInterviewPlan: (plan) =>
    set({
      interviewPlan: plan,
      currentRoundIndex: -1,
      phase: "opening",
      isFollowUp: false,
      followUpCount: 0,
      totalFollowUps: 0,
      messages: [],
      report: null,
      turnScores: [],
    }),
  addMessage: (msg) => {
    const id = `${Date.now()}-${Math.random()}`
    set((state) => ({
      messages: [
        ...state.messages,
        {
          ...msg,
          content: typeof msg.content === "string" ? msg.content : String(msg.content ?? ""),
          id,
          timestamp: Date.now(),
        },
      ],
    }))
    return id
  },
  revealMessage: (id) =>
    set((state) => ({
      messages: state.messages.map((m) =>
        m.id === id ? { ...m, spoken: true } : m
      ),
    })),
  addTurnScore: (score) =>
    set((state) => ({
      turnScores: [
        ...state.turnScores,
        {
          ...score,
          id: `ts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          timestamp: Date.now(),
        },
      ],
    })),
  advanceRound: () =>
    set((state) => ({
      currentRoundIndex: state.currentRoundIndex + 1,
      phase: "rounds" as InterviewPhase,
      isFollowUp: false,
      followUpCount: 0,
    })),
  setPhase: (phase) => set({ phase, isFollowUp: false, followUpCount: 0 }),
  setIsFollowUp: (v) => set({ isFollowUp: v }),
  incrementFollowUp: () =>
    set((state) => ({
      isFollowUp: true,
      followUpCount: state.followUpCount + 1,
      totalFollowUps: state.totalFollowUps + 1,
    })),
  resetFollowUps: () => set({ isFollowUp: false, followUpCount: 0 }),
  setReport: (report) => set({ report }),
  resetSession: () => set({ ...sessionDefaults }),
}))
