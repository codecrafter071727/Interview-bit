import type { Difficulty, InterviewerPersona } from "./store"

/** Ordered ladder — confidence practice → senior bar */
export const DIFFICULTIES: Difficulty[] = [
  "Very Easy",
  "Easy",
  "Beginner",
  "Mid",
  "Tough",
  "Advanced",
  "Senior",
]

export const DIFFICULTY_META: Record<
  Difficulty,
  { blurb: string; planGuide: string; artifactTimerSec: number; band: "confidence" | "core" | "pressure" }
> = {
  "Very Easy": {
    band: "confidence",
    blurb: "First interview ever — warm, short answers OK, celebrate effort.",
    planGuide:
      "Confidence-building only. ONE conversational thread around their main project or experience — not a resume keyword tour. Extremely gentle plain-language questions. Accept high-level answers. No gotchas, no DSA quizzes, no system design, no 'culture fit' gotchas. Sound like a friendly mentor chatting, not a panel.",
    artifactTimerSec: 480,
  },
  Easy: {
    band: "confidence",
    blurb: "Early practice — simple prompts, light follow-ups.",
    planGuide:
      "Soft practice. Stay mostly on 1–2 resume stories. Simple project and teamwork questions. Light clarifying follow-ups. Avoid jargon traps, whiteboard pressure, and abrupt topic hops.",
    artifactTimerSec: 420,
  },
  Beginner: {
    band: "confidence",
    blurb: "New to interviewing — fundamentals, coaching tone.",
    planGuide:
      "Beginner interview bar. Fundamentals and resume projects with a coaching tone. Allow incomplete answers; nudge once toward a concrete example. No adversarial grilling or resume laundry-list questions.",
    artifactTimerSec: 400,
  },
  Mid: {
    band: "core",
    blurb: "Solid IC bar — depth on stack + one design-ish ask.",
    planGuide:
      "Mid-level bar. Solid fundamentals plus stack depth. One design or debugging question is fine. Expect tradeoffs when they claim impact.",
    artifactTimerSec: 480,
  },
  Tough: {
    band: "pressure",
    blurb: "Push for specifics — metrics, edge cases, ownership.",
    planGuide:
      "Tough bar. Push for metrics, edge cases, and ownership. Vague answers get redirected. Include at least one probing technical or incident question.",
    artifactTimerSec: 540,
  },
  Advanced: {
    band: "pressure",
    blurb: "Ambiguity + architecture — strong senior-adjacent.",
    planGuide:
      "Advanced bar. Ambiguous prompts, architecture judgment, cross-cutting concerns. Expect them to clarify scope before diving deep.",
    artifactTimerSec: 600,
  },
  Senior: {
    band: "pressure",
    blurb: "Senior bar — org impact, tradeoffs, production judgment.",
    planGuide:
      "Senior bar. Ownership, org impact, production judgment, hard tradeoffs. Probe decisions under ambiguity. System design / leadership as appropriate for the interview type.",
    artifactTimerSec: 720,
  },
}

export const PERSONAS: InterviewerPersona[] = [
  "Chill Startup",
  "FAANG Grilling",
  "Bar-Raiser",
]

export const PERSONA_META: Record<
  InterviewerPersona,
  {
    blurb: string
    tone: string
    pacing: string
    followUpAggression: "low" | "medium" | "high"
    maxFollowUps: number
    planGuide: string
    evalGuide: string
  }
> = {
  "Chill Startup": {
    blurb: "Friendly co-founder energy — curious, collaborative, low ego.",
    tone: "warm, conversational; brief genuine reactions like 'nice' / 'got it' — never corporate",
    pacing: "unhurried; leave space; shorter questions",
    followUpAggression: "low",
    maxFollowUps: 2,
    planGuide:
      "Persona: Chill Startup. Write questions like a curious teammate over coffee — collaborative, about THEIR story. Never roleplay 'our startup vibe', never invent company culture questions, never sound like an HR script.",
    evalGuide:
      "Persona: Chill Startup. Stay with what they just said. Prefer a curious follow_up on their project/features before jumping topics. When you must move on, bridge naturally. Never say 'our startup vibe' or fake company culture lines. Rarely request_artifact.",
  },
  "FAANG Grilling": {
    blurb: "Structured loop energy — precise, fast, aggressive depth.",
    tone: "crisp, formal-casual, minimal small talk; acknowledge briefly then probe",
    pacing: "tight; move quickly; interrupt vagueness with a sharper ask",
    followUpAggression: "high",
    maxFollowUps: 3,
    planGuide:
      "Persona: FAANG Grilling. Questions should feel like a big-tech loop — precise, signal-dense, ready to dig into complexity, constraints, and correctness.",
    evalGuide:
      "Persona: FAANG Grilling. Be aggressive on follow-ups when answers are shallow. Dig into complexity, edge cases, and correctness. Prefer request_artifact when they claim they can implement or design something concrete. Keep spoken turns short and sharp.",
  },
  "Bar-Raiser": {
    blurb: "Raises the bar — calm, skeptical, standards-first.",
    tone: "calm, measured, slightly skeptical; never rude, always exacting",
    pacing: "deliberate pauses; one precise question at a time; no fluff",
    followUpAggression: "medium",
    maxFollowUps: 2,
    planGuide:
      "Persona: Bar-Raiser. Questions should test whether the candidate raises the hiring bar — clarity of thought, ownership, and whether you'd want them on your team.",
    evalGuide:
      "Persona: Bar-Raiser. Hunt for whether they raise the bar. Follow up on ownership, judgment, and weak spots calmly but firmly. Don't accept buzzwords. request_artifact when written clarity would prove the claim. Prefer quality of signal over speed.",
  },
}

export function difficultyGuide(d: Difficulty): string {
  return DIFFICULTY_META[d]?.planGuide ?? DIFFICULTY_META.Mid.planGuide
}

export function artifactTimerFor(d: Difficulty): number {
  return DIFFICULTY_META[d]?.artifactTimerSec ?? 480
}

export function roundCountFor(
  interviewType: "Technical" | "Behavioral" | "HR" | "Mixed",
  difficulty: Difficulty
): number {
  const band = DIFFICULTY_META[difficulty]?.band
  if (band === "confidence") {
    if (difficulty === "Very Easy") return 3
    if (difficulty === "Easy") return 3
    return 4 // Beginner
  }
  return interviewType === "Mixed" ? 5 : 4
}

export function maxFollowUpsFor(
  persona: InterviewerPersona,
  phase: "opening" | "round" | "closing",
  difficulty?: Difficulty
): number {
  if (phase === "opening") {
    // Confidence: allow one curious dig if they named a project in the opener
    if (difficulty && DIFFICULTY_META[difficulty].band === "confidence") return 1
    return 1
  }
  if (phase === "closing") return 1
  const base = PERSONA_META[persona]?.maxFollowUps ?? 2
  if (difficulty && DIFFICULTY_META[difficulty].band === "confidence") {
    return Math.max(2, base) // stay on the thread longer
  }
  return base
}
