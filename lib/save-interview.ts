import type {
  EvaluationReport,
  InterviewPlan,
  Message,
  ParsedResume,
} from "./store"

/** Persist a finished interview for signed-in users. Fire-and-forget safe; returns DB id or null. */
export async function saveCompletedInterview(payload: {
  targetRole: string
  targetCompany: string
  interviewType: string
  difficulty: string
  persona?: string
  resume: ParsedResume | null
  plan: (InterviewPlan & { persona?: string }) | null
  messages: Message[]
  report: EvaluationReport | null
  startedAt?: number | null
  followUpCount?: number
  turnScores?: unknown[]
}): Promise<string | null> {
  try {
    const res = await fetch("/api/interviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { id?: string }
    return data.id ?? null
  } catch {
    return null
  }
}
