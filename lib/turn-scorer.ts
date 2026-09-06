import type { APIRouter } from "./api-router"
import type { Difficulty, InterviewPhase, TurnRubricScore } from "./store"
import { extractJson } from "./utils"

export type TurnScoreInput = {
  question: string
  answer: string
  phase: InterviewPhase
  turnIndex: number
  difficulty: Difficulty
}

function clamp10(n: unknown): number {
  const v = typeof n === "number" ? n : Number(n)
  if (!Number.isFinite(v)) return 5
  return Math.max(0, Math.min(10, Math.round(v * 10) / 10))
}

export function turnScoreFromEvalPayload(
  input: TurnScoreInput,
  payload: {
    rubric?: {
      communication?: number
      depth?: number
      structure?: number
    }
    communication?: number
    depth?: number
    structure?: number
    evidence_quote?: string
    flags?: string[]
  } | null
): Omit<TurnRubricScore, "id" | "timestamp"> | null {
  if (!payload) return null
  const communication = clamp10(payload.rubric?.communication ?? payload.communication)
  const depth = clamp10(payload.rubric?.depth ?? payload.depth)
  const structure = clamp10(payload.rubric?.structure ?? payload.structure)
  // If all defaulted oddly and nothing was present, still accept — caller checks presence
  const hasExplicit =
    payload.rubric?.communication != null ||
    payload.communication != null ||
    payload.rubric?.depth != null ||
    payload.depth != null
  if (!hasExplicit) return null

  const overall = Math.round(((communication + depth + structure) / 3) * 10) / 10
  return {
    turnIndex: input.turnIndex,
    phase: input.phase,
    question: input.question.slice(0, 240),
    answerExcerpt: input.answer.slice(0, 280),
    communication,
    depth,
    structure,
    overall,
    evidenceQuote: (payload.evidence_quote || input.answer.slice(0, 140)).trim(),
    flags: Array.isArray(payload.flags) ? payload.flags.slice(0, 6).map(String) : [],
  }
}

/** Tiny background scorer — never await on the live interview path. */
export function buildBackgroundTurnScorePrompt(input: TurnScoreInput): string {
  return `Score this interview answer for a ${input.difficulty} interview. Return ONLY JSON:
{
  "communication": 0-10,
  "depth": 0-10,
  "structure": 0-10,
  "evidence_quote": "short verbatim snippet from the answer",
  "flags": ["string"]
}
Question: ${input.question.slice(0, 400)}
Answer: ${input.answer.slice(0, 1200)}
Be strict but fair. structure = STAR / clarity of arc. depth = specifics, metrics, tradeoffs. communication = clarity.`
}

/**
 * Fire-and-forget turn scoring. Does not block the interview loop.
 * Returns a promise only so callers can track pending work before final report.
 */
export function enqueueBackgroundTurnScore(
  api: APIRouter,
  input: TurnScoreInput,
  onDone: (score: Omit<TurnRubricScore, "id" | "timestamp">) => void
): Promise<void> {
  const run = async () => {
    try {
      const raw = await api.call(
        [{ role: "user", content: buildBackgroundTurnScorePrompt(input) }],
        { json: true, maxTokens: 400, temperature: 0.2 }
      )
      const parsed = extractJson<{
        communication?: number
        depth?: number
        structure?: number
        evidence_quote?: string
        flags?: string[]
      }>(raw)
      const score = turnScoreFromEvalPayload(input, parsed ?? {})
      if (score) onDone(score)
    } catch {
      // Silent — report can still use transcript
    }
  }
  return run()
}

export function formatTurnScoresForReport(
  scores: TurnRubricScore[]
): string {
  if (!scores.length) return "(no live turn scores captured)"
  return scores
    .map(
      (s, i) =>
        `Turn ${i + 1} [${s.phase}] C=${s.communication} D=${s.depth} S=${s.structure} avg=${s.overall}
Q: ${s.question}
Evidence: "${s.evidenceQuote}"
Flags: ${s.flags.join(", ") || "none"}
Excerpt: ${s.answerExcerpt}`
    )
    .join("\n\n")
}

export function averagesFromTurnScores(scores: TurnRubricScore[]) {
  if (!scores.length) return null
  const avg = (key: "communication" | "depth" | "structure") =>
    Math.round((scores.reduce((a, s) => a + s[key], 0) / scores.length) * 10) / 10
  return {
    communication: avg("communication"),
    depth: avg("depth"),
    structure: avg("structure"),
  }
}
