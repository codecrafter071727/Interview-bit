import type { ParsedResume, InterviewType, Difficulty, InterviewPlan, InterviewRound, Message } from "./store"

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
  difficulty: Difficulty
): string {
  const resumeSummary = `
Candidate: ${resume.name}
Skills: ${resume.skills.join(", ")}
Experience: ${resume.experience.map((e) => `${e.role} at ${e.company} (${e.duration})`).join("; ")}
Projects: ${resume.projects.map((p) => `${p.name} (${p.tech.join(", ")})`).join("; ")}
Education: ${resume.education.map((e) => `${e.degree} from ${e.institution}`).join("; ")}
`.trim()

  const roundCount =
    interviewType === "Mixed" ? 5 : interviewType === "Technical" ? 4 : 4

  const typeInstructions = {
    Technical: "Focus on DSA, system design, debugging, and technical depth from their stack.",
    Behavioral: "Focus on STAR-format questions: leadership, conflict, failure, teamwork.",
    HR: "Focus on motivation, culture fit, salary expectations, career goals.",
    Mixed: "40% technical (DSA/system design), 40% behavioral (STAR), 20% HR.",
  }

  const difficultyGuide: Record<Difficulty, string> = {
    Internship:
      "Keep questions approachable for a student/intern. Prefer fundamentals, their projects, and simple design tradeoffs. Avoid advanced distributed-systems grilling.",
    Mid: "Expect solid fundamentals plus some depth on their stack. One design question is fine; don't overwhelm.",
    Senior: "Probe ownership, tradeoffs, and production thinking. Push on ambiguity and past decisions.",
    Staff: "Focus on system design, cross-team impact, and architectural judgment.",
  }

  return `You are an expert interviewer at ${targetCompany || "a top tech company"} conducting a ${difficulty}-level ${interviewType} interview for the role of ${targetRole}.

Candidate profile:
${resumeSummary}

Generate a complete interview plan. Return ONLY valid JSON (no markdown) matching this exact schema:

{
  "opening": "string — a warm intro question to ease the candidate in (motivation / background). NOT a technical question.",
  "rounds": [
    {
      "type": "behavioral|technical|hr|system_design",
      "topic": "string",
      "primary_question": "string — the main question to ask",
      "follow_up_triggers": {
        "vague_answer": "string — gentle probe if answer is vague (stay on same topic)",
        "good_answer": "string — deeper probe if answer is impressive (stay on same topic)",
        "technical_claim": "string — ask them to unpack a claim THEY made"
      }
    }
  ],
  "closing": "string — a brief closing (e.g. anything else you'd like us to know / questions for us)",
  "evaluation_rubric": {
    "communication": "string — what good communication looks like for this role",
    "technical_depth": "string — what technical depth is expected",
    "problem_solving": "string — what good problem-solving looks like"
  }
}

Instructions:
- Generate exactly ${roundCount} rounds
- ${typeInstructions[interviewType]}
- Difficulty: ${difficulty}. ${difficultyGuide[difficulty]}
- Tailor questions to this candidate's actual experience and projects — name real projects from the resume
- Make questions feel like a real human interviewer: conversational, ONE clear ask at a time (never compound two questions with "and")
- Opening must be soft icebreaker only — never jump into system design there
- Do NOT put the hardest question first after opening; warm up with something closer to their resume
- CRITICAL: every round question must be DISTINCT from the opening and from each other — never re-ask motivation/why-software after the opening already covered it
- Mix topics: if opening was motivation, rounds should cover projects, ownership, technical depth, collaboration — not more "why engineering" questions
- Follow-up triggers must stay on the SAME topic as the primary question
- Prefer questions that can unlock specifics (scale, tradeoffs, debugging, collaboration) over generic HR prompts`
}

// ─── Answer Evaluation (single turn) ─────────────────────────────────────────

export function buildAnswerEvaluationPrompt(
  question: string,
  candidateAnswer: string,
  rubric: { communication: string; technical_depth: string; problem_solving: string },
  interviewType: InterviewType,
  options: {
    difficulty: Difficulty
    phase: "opening" | "round" | "closing"
    round?: InterviewRound
    followUpCount: number
    maxFollowUps: number
    recentTranscript: string
  }
): string {
  const roundBlock =
    options.phase === "opening"
      ? `Phase: OPENING icebreaker. After this, you will move into planned rounds.
Prefer "next_question" unless the answer is almost empty — then one gentle clarifying follow-up is OK.
Never invent a technical or system-design question as a follow-up to the opening.
If they already shared a concrete project/impact, prefer next_question (planned rounds will dig in).`
      : options.phase === "closing"
        ? `Phase: CLOSING. The interview is wrapping up.
Always prefer "next_question" (ends the interview). Only a tiny follow_up if their answer is empty.
Do not start a new technical topic.`
        : `Phase: ROUND
Topic: ${options.round?.topic ?? "n/a"}
Round type: ${options.round?.type ?? "n/a"}
Planned primary question: ${options.round?.primary_question ?? "n/a"}
Suggested follow-up bank (use as inspiration, adapt to what THEY said):
- vague: ${options.round?.follow_up_triggers?.vague_answer ?? ""}
- good: ${options.round?.follow_up_triggers?.good_answer ?? ""}
- claim: ${options.round?.follow_up_triggers?.technical_claim ?? ""}
Follow-ups already asked this round: ${options.followUpCount}/${options.maxFollowUps}`

  return `You are a skilled human interviewer running a live ${options.difficulty}-level ${interviewType} interview.
Sound natural. React to what the candidate actually said — do not deliver canned exam questions.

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
  "decision": "follow_up" | "next_question" | "redirect",
  "reasoning": "string — brief internal note",
  "follow_up_question": "string | null — if follow_up/redirect: one spoken interviewer turn",
  "answer_quality": "poor" | "average" | "good" | "excellent"
}

Decision rules (strict):
- Prefer "next_question" when the answer is adequate for this difficulty, OR when follow-ups already used >= ${options.maxFollowUps}.
- PRIORITIZE digging into strong signals they volunteered: revenue/impact, leadership, integrations, production issues, tradeoffs. One sharp follow-up on those beats a generic new topic.
- If speech-to-text looks garbled (e.g. "NBCC", "Zord", "NextShares"), briefly confirm once ("Just to confirm — did you mean MVCC / Zod / Next.js?").
- If they ask to change topic or say they're not comfortable, grant it with "next_question" — do not force the same topic.
- "follow_up" only to dig ONE level deeper into something THEY mentioned, or to clarify a vague answer on the SAME topic.
- "redirect" only if they totally missed the ask — gently restate the SAME question; do not switch projects.
- If answer_quality is poor/average after a follow-up, usually move on ("next_question") rather than grilling forever.
- follow_up_question must:
  1) briefly acknowledge their answer in plain speech,
  2) then ask ONE clear question (never two questions joined by "and"),
  3) stay on the current topic,
  4) match ${options.difficulty} difficulty (Internship = fundamentals, not Staff-level grilling).
- Never ask multiple questions in one turn.
- Never introduce an unrelated project/system unless the candidate brought it up in THIS answer.`
}


// ─── Full Evaluation Report ───────────────────────────────────────────────────

export function buildEvaluationReportPrompt(
  plan: InterviewPlan,
  messages: Message[],
  targetRole: string,
  difficulty: Difficulty
): string {
  const transcript = messages
    .map((m) => `${m.role === "interviewer" ? "Interviewer" : "Candidate"}: ${m.content}`)
    .join("\n")

  return `You are a senior hiring manager evaluating a ${difficulty}-level interview for the role of ${targetRole}.

Interview transcript:
${transcript}

Original evaluation rubric:
- Communication: ${plan.evaluation_rubric.communication}
- Technical depth: ${plan.evaluation_rubric.technical_depth}
- Problem solving: ${plan.evaluation_rubric.problem_solving}

Generate a comprehensive evaluation report. Return ONLY valid JSON matching this schema:

{
  "overall_score": number (0-100),
  "summary": "string — 2-3 sentence executive summary",
  "strengths": ["string", ...] (3-5 items),
  "improvement_areas": ["string", ...] (2-4 items),
  "per_question_feedback": [
    {
      "question": "string",
      "answer_summary": "string — 1 sentence",
      "score": number (0-10),
      "feedback": "string — specific, actionable feedback",
      "what_a_great_answer_looks_like": "string — concrete example of an ideal answer"
    }
  ],
  "hiring_recommendation": "Strong Hire" | "Hire" | "No Hire",
  "suggested_next_steps": ["string", ...] (2-4 items)
}

Be fair, specific, and constructive. Base your assessment purely on what was said in the transcript.`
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
