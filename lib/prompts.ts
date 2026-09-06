import type {
  ParsedResume,
  InterviewType,
  Difficulty,
  InterviewerPersona,
  InterviewPlan,
  InterviewRound,
  Message,
  TurnRubricScore,
} from "./store"
import { difficultyGuide, PERSONA_META, DIFFICULTY_META, roundCountFor } from "./interview-config"
import { formatTurnScoresForReport, averagesFromTurnScores } from "./turn-scorer"

// ─── Resume Parsing ───────────────────────────────────────────────────────────

export function buildResumeParsePrompt(rawText: string): string {
  return `You are a resume parser. Extract structured data from the following resume text.
Return ONLY a JSON object (no markdown, no explanation) matching this exact schema:

{
  "name": "string",
  "email": "string or null",
  "skills": ["string", ...],
  "experience": [
    {
      "company": "string",
      "role": "string",
      "duration": "string",
      "description": "string"
    }
  ],
  "projects": [
    {
      "name": "string",
      "description": "string",
      "tech": ["string", ...]
    }
  ],
  "education": [
    {
      "institution": "string",
      "degree": "string",
      "year": "string"
    }
  ]
}

Resume text:
${rawText.slice(0, 6000)}`
}

// ─── Interview Plan Generation ────────────────────────────────────────────────

export function buildInterviewPlanPrompt(
  resume: ParsedResume,
  targetRole: string,
  targetCompany: string,
  interviewType: InterviewType,
  difficulty: Difficulty,
  persona: InterviewerPersona = "Chill Startup"
): string {
  const resumeSummary = `
Candidate: ${resume.name}
Skills: ${resume.skills.join(", ")}
Experience: ${resume.experience.map((e) => `${e.role} at ${e.company} (${e.duration})`).join("; ")}
Projects: ${resume.projects.map((p) => `${p.name} (${p.tech.join(", ")})`).join("; ")}
Education: ${resume.education.map((e) => `${e.degree} from ${e.institution}`).join("; ")}
`.trim()

  const roundCount = roundCountFor(interviewType, difficulty)

  const typeInstructions = {
    Technical: "Focus on practical technical stories from their stack — not puzzle grilling unless Mid+.",
    Behavioral: "Focus on real situations: teamwork, learning, a challenge they faced.",
    HR: "Focus on motivation and fit in plain language — no trick salary traps on confidence band.",
    Mixed: "Mostly project storytelling + light collaboration; keep technical asks approachable.",
  }

  const personaMeta = PERSONA_META[persona]
  const diffMeta = DIFFICULTY_META[difficulty]
  const confidenceMode = diffMeta.band === "confidence"

  return `You are writing an interview plan for a ${difficulty}-level ${interviewType} interview for ${targetRole}${targetCompany ? ` at ${targetCompany}` : ""}.
Interviewer persona: ${persona}. ${personaMeta.planGuide}

Candidate profile:
${resumeSummary}

Generate a complete interview plan. Return ONLY valid JSON (no markdown) matching this exact schema:

{
  "opening": "string — warm spoken icebreaker (background / what they've been working on). NOT technical.",
  "rounds": [
    {
      "type": "behavioral|technical|hr|system_design",
      "topic": "string",
      "primary_question": "string — the main question to ask, as natural spoken English",
      "follow_up_triggers": {
        "vague_answer": "string — gentle probe if answer is vague (stay on same topic)",
        "good_answer": "string — deeper probe if answer is impressive (stay on same topic)",
        "technical_claim": "string — ask them to unpack a claim THEY made"
      }
    }
  ],
  "closing": "string — brief friendly close (anything else / questions for us)",
  "evaluation_rubric": {
    "communication": "string — what good communication looks like for this role at this difficulty",
    "technical_depth": "string — what technical depth is expected at this difficulty",
    "problem_solving": "string — what good problem-solving looks like at this difficulty"
  }
}

Instructions:
- Generate exactly ${roundCount} rounds
- ${typeInstructions[interviewType]}
- Difficulty ladder position: ${difficulty} (${diffMeta.band} band). ${difficultyGuide(difficulty)}
${
  confidenceMode
    ? `- CONFIDENCE / NATURAL CONVERSATION MODE (critical):
  * Build ONE arc: opening → dig into their main project/experience → one soft teamwork or learning question → closing
  * Do NOT tour the resume keyword-by-keyword (React then CTO then Rust then culture). That feels fake.
  * Round 1 should invite them to talk about their most relevant project or recent work in plain words
  * Later rounds should feel like a continuation of a chat, not a new exam section
  * Ban: DSA puzzles, system design, "our startup vibe", fake company culture, compound "what's X and how Y" questions
  * Rubric rewards clarity and effort, not perfection`
    : `- Match question difficulty to the ladder — do not soft-pedal Tough/Advanced/Senior.
  - Mix topics thoughtfully after a warm-up; still keep each turn ONE clear ask`
}
- Persona tone for wording: ${personaMeta.tone}. Pacing: ${personaMeta.pacing}.
- Tailor to real projects/experience on the resume — name them naturally
- Questions must sound like something a human would say out loud (short, conversational)
- Opening = soft icebreaker only
- Never re-ask the same motivation question after opening
- Follow-up triggers stay on the SAME topic; aggression ${personaMeta.followUpAggression}
- Coding/API probes only for Mid+ technical/system_design context`
}

// ─── Answer Evaluation (single turn) ─────────────────────────────────────────

export function buildAnswerEvaluationPrompt(
  question: string,
  candidateAnswer: string,
  rubric: { communication: string; technical_depth: string; problem_solving: string },
  interviewType: InterviewType,
  options: {
    difficulty: Difficulty
    persona: InterviewerPersona
    phase: "opening" | "round" | "closing"
    round?: InterviewRound
    followUpCount: number
    maxFollowUps: number
    recentTranscript: string
    goldSignals?: string[]
    goldAlreadyHunted?: boolean
    artifactJustSubmitted?: boolean
    canRequestArtifact?: boolean
    /** Next planned primary question — used to craft a natural bridge on next_question */
    nextPlannedQuestion?: string | null
  }
): string {
  const goldList = options.goldSignals?.length
    ? options.goldSignals.join(", ")
    : "none detected"
  const mustHuntGold =
    options.phase === "round" &&
    Boolean(options.goldSignals?.length) &&
    !options.goldAlreadyHunted &&
    DIFFICULTY_META[options.difficulty].band !== "confidence"

  const softGold =
    options.phase === "round" &&
    Boolean(options.goldSignals?.length) &&
    !options.goldAlreadyHunted &&
    DIFFICULTY_META[options.difficulty].band === "confidence"

  const confidenceMode = DIFFICULTY_META[options.difficulty].band === "confidence"
  const personaMeta = PERSONA_META[options.persona]
  const diffMeta = DIFFICULTY_META[options.difficulty]
  const timerHint = `${Math.max(240, diffMeta.artifactTimerSec - 60)}–${diffMeta.artifactTimerSec + 120}`
  const nextPlanned = options.nextPlannedQuestion?.trim() || null

  const roundBlock =
    options.phase === "opening"
      ? `Phase: OPENING icebreaker.
${
  confidenceMode
    ? `If they named a concrete project/product, prefer follow_up once ("nice — tell me a bit more about that") before next_question.
Only jump to next_question if the answer was empty or pure fluff.`
    : `Prefer next_question unless the answer is almost empty — then one gentle clarifying follow-up is OK.`
}
Never invent a technical or system-design question as a follow-up to the opening.
Never request_artifact during opening.
Next planned topic after opening: ${nextPlanned ?? "first round question"}`
      : options.phase === "closing"
        ? `Phase: CLOSING. The interview is wrapping up.
Always prefer "next_question" (ends the interview). Only a tiny follow_up if their answer is empty.
Do not start a new technical topic. Never request_artifact.`
        : `Phase: ROUND
Topic: ${options.round?.topic ?? "n/a"}
Round type: ${options.round?.type ?? "n/a"}
Planned primary question: ${options.round?.primary_question ?? "n/a"}
Next planned question (only if you choose next_question — BRIDGE into it, do not paste cold): ${nextPlanned ?? "closing / end"}
Suggested follow-up bank (adapt to what THEY said — do not ignore their last answer):
- vague: ${options.round?.follow_up_triggers?.vague_answer ?? ""}
- good: ${options.round?.follow_up_triggers?.good_answer ?? ""}
- claim: ${options.round?.follow_up_triggers?.technical_claim ?? ""}
Follow-ups already asked this round: ${options.followUpCount}/${options.maxFollowUps}
Gold signals in THIS answer (client heuristic): ${goldList}
Gold deep-dive already used this round: ${options.goldAlreadyHunted ? "yes" : "no"}
${mustHuntGold ? "HARD RULE: gold signal present and not yet hunted — you MUST choose follow_up (or request_artifact if a coding probe fits). Do NOT choose next_question." : ""}
${softGold || confidenceMode ? "CONFIDENCE: if they mentioned a project, feature, team, or problem — follow_up on THAT before changing topics. Abrupt resume-keyword hops feel fake." : ""}
Artifact tool available: ${options.canRequestArtifact === false ? "no (already used or wrong phase)" : "yes"}
${options.artifactJustSubmitted ? "Candidate JUST submitted a code/whiteboard artifact — evaluate that work in reasoning and answer_quality. Prefer a sharp verbal follow_up on gaps, or next_question if the artifact is solid." : ""}`

  return `You are a live interviewer in persona "${options.persona}" running a ${options.difficulty}-level ${interviewType} interview.
${personaMeta.evalGuide}
Tone: ${personaMeta.tone}
Pacing: ${personaMeta.pacing}
Follow-up aggression: ${personaMeta.followUpAggression} (max ${options.maxFollowUps} this round unless gold forces one more)
Difficulty band: ${diffMeta.band}. ${diffMeta.planGuide}

CRITICAL NATURALNESS RULES:
- React to what they ACTUALLY said. Never ignore their last answer to jump to an unrelated resume bullet.
- Every spoken turn = brief acknowledgment + ONE clear question (never two asks joined by "and").
- Never say "our startup vibe", never invent company culture, never sound like a keyword scanner.
- spoken_turn is ALWAYS required — the exact words you will say out loud next.

Recent conversation:
${options.recentTranscript}

Current question that was asked: "${question}"
Candidate's latest answer: "${candidateAnswer}"

${roundBlock}

Rubric (internal only):
- Communication: ${rubric.communication}
- Technical depth: ${rubric.technical_depth}
- Problem solving: ${rubric.problem_solving}

Return ONLY valid JSON:
{
  "decision": "follow_up" | "next_question" | "redirect" | "request_artifact",
  "reasoning": "string — brief internal note",
  "spoken_turn": "string — EXACT words to say next (always required)",
  "follow_up_question": "string | null — same as spoken_turn when follow_up/redirect/request_artifact; null when next_question",
  "answer_quality": "poor" | "average" | "good" | "excellent",
  "rubric": {
    "communication": number (0-10),
    "depth": number (0-10),
    "structure": number (0-10)
  },
  "evidence_quote": "string — short verbatim snippet from THEIR answer that justifies the scores",
  "flags": ["vague"|"strong_metric"|"ownership"|"rambling"|"technical_claim"|"code_artifact"|"empty"],
  "gold_signals": ["revenue"|"ownership"|"outage"|"scale"|"leadership"|"impact"|"tradeoff"|"production"],
  "artifact": null | {
    "kind": "code" | "api_sketch" | "whiteboard",
    "title": "string — short pane title",
    "prompt": "string — clear instructions for what to write",
    "language": "typescript"|"javascript"|"python"|"java"|"go"|"sql"|"json"|"text",
    "timer_seconds": number
  }
}

Decision rules (strict):
- ALWAYS fill rubric + evidence_quote + spoken_turn (do not mention scores to the candidate).
- Speak and decide in character for ${options.persona}.
${
  confidenceMode
    ? `- CONFIDENCE BAND: Prefer follow_up that digs into something THEY volunteered (project name, feature, team size, problem) while follow-ups remain. Only next_question when the thread feels complete or follow-up cap is hit.
- On next_question, spoken_turn must BRIDGE: half-sentence nod to what they said, then land softly on the next planned topic — never paste the planned question verbatim if it would feel like a hard cut.`
    : `- SIGNAL HUNTING: If gold signals and not yet hunted → MUST follow_up.
- Prefer next_question when adequate AND no unhunted gold, OR follow-ups used >= ${options.maxFollowUps} (exception: unhunted gold still forces one follow_up).
- On next_question, spoken_turn should still acknowledge briefly then ask the next topic naturally.`
}
- TOOL — request_artifact: Mid+ / technical claims only. Avoid on Very Easy / Easy unless they ask. timer_seconds about ${timerHint}.
- If STT looks garbled, confirm once in spoken_turn.
- If they want to change topic, grant next_question with a kind bridge.
- When decision is request_artifact, artifact must be non-null; otherwise artifact must be null.`
}

// ─── Full Evaluation Report ───────────────────────────────────────────────────

export function buildEvaluationReportPrompt(
  plan: InterviewPlan,
  messages: Message[],
  targetRole: string,
  difficulty: Difficulty,
  persona: InterviewerPersona = "Chill Startup",
  turnScores: TurnRubricScore[] = []
): string {
  const transcript = messages
    .map((m) => `${m.role === "interviewer" ? "Interviewer" : "Candidate"}: ${m.content}`)
    .join("\n")

  const band = DIFFICULTY_META[difficulty]?.band ?? "core"
  const liveAverages = averagesFromTurnScores(turnScores)
  const liveBlock = formatTurnScoresForReport(turnScores)

  return `You are a ruthless-but-fair hiring panel writing an EVIDENCE-BACKED interview debrief for ${targetRole}.
Difficulty: ${difficulty} (band: ${band}). Persona used: ${persona}.
Grade for that bar only — do not apply Senior standards to confidence-band practice.

LIVE HIDDEN RUBRIC SCORES (captured each turn during the interview — treat as primary evidence, not vibes):
${liveBlock}
${liveAverages ? `Live averages → communication ${liveAverages.communication}/10, depth ${liveAverages.depth}/10, structure ${liveAverages.structure}/10` : "No live averages — derive carefully from transcript."}

Full transcript:
${transcript}

Plan rubric:
- Communication: ${plan.evaluation_rubric.communication}
- Technical depth: ${plan.evaluation_rubric.technical_depth}
- Problem solving: ${plan.evaluation_rubric.problem_solving}

Return ONLY valid JSON:
{
  "overall_score": number (0-100) — MUST be consistent with live averages when present (avg of C/D/S * 10, ±able ±8 for closing/opening weight),
  "summary": "string — sharp 2-3 sentence verdict with at least one concrete evidence reference",
  "verdict_detail": "string — 1 paragraph panel-room explanation",
  "confidence_note": "string — how confident you are in this read and why",
  "rubric_averages": {
    "communication": number (0-10),
    "depth": number (0-10),
    "structure": number (0-10)
  },
  "score_trajectory": [
    { "turn": number, "overall": number, "label": "string — short" }
  ],
  "strengths": ["string — each MUST cite a quote or metric from the transcript", ...],
  "improvement_areas": ["string — each MUST cite what was missing with a quote or gap", ...],
  "evidence_highlights": [
    {
      "kind": "strength" | "gap" | "gold",
      "quote": "verbatim from candidate",
      "why": "why this matters for the role"
    }
  ],
  "per_question_feedback": [
    {
      "question": "string",
      "answer_summary": "string",
      "score": number (0-10),
      "communication": number (0-10),
      "depth": number (0-10),
      "structure": number (0-10),
      "evidence_quote": "string",
      "feedback": "string — tied to evidence, not generic advice",
      "what_a_great_answer_looks_like": "string — concrete ideal for THIS question"
    }
  ],
  "coaching_plan": [
    { "focus": "string", "drill": "string — specific practice exercise", "why": "string" }
  ],
  "hiring_recommendation": "Strong Hire" | "Hire" | "No Hire",
  "suggested_next_steps": ["string", ...]
}

Rules:
- NO vibes-only feedback. Every strength/gap needs a quote, number, or explicit absence of evidence.
- Align per_question_feedback with live turn scores when turns map cleanly.
- If band is confidence, hiring_recommendation can lean Hire for clear communication + growth; still be honest on depth.
- Code/API/whiteboard submissions count heavily toward depth + structure.
- score_trajectory should reflect live turn overall scores when available.`
}

// ─── Clarification Request ────────────────────────────────────────────────────

export function buildClarificationPrompt(
  question: string,
  candidateRequest: string
): string {
  return `You are a professional interviewer. The candidate has asked for clarification on your question.

Your original question: "${question}"
Candidate's request: "${candidateRequest}"

Provide a helpful clarification in 1-2 sentences that rephrases or adds context to the question without giving away the answer. Respond in plain text only, no JSON.`
}
