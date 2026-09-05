import type { ParsedResume, InterviewType, Difficulty, InterviewPlan, Message } from "./store"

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

  return `You are an expert interviewer at ${targetCompany || "a top tech company"} conducting a ${difficulty}-level ${interviewType} interview for the role of ${targetRole}.

Candidate profile:
${resumeSummary}

Generate a complete interview plan. Return ONLY valid JSON (no markdown) matching this exact schema:

{
  "opening": "string — a warm intro question to ease the candidate in",
  "rounds": [
    {
      "type": "behavioral|technical|hr|system_design",
      "topic": "string",
      "primary_question": "string — the main question to ask",
      "follow_up_triggers": {
        "vague_answer": "string — follow-up if answer is vague",
        "good_answer": "string — deeper probe if answer is impressive",
        "technical_claim": "string — follow-up if they make a specific technical claim"
      }
    }
  ],
  "closing": "string — a closing question (e.g. do you have questions for us?)",
  "evaluation_rubric": {
    "communication": "string — what good communication looks like for this role",
    "technical_depth": "string — what technical depth is expected",
    "problem_solving": "string — what good problem-solving looks like"
  }
}

Instructions:
- Generate exactly ${roundCount} rounds
- ${typeInstructions[interviewType]}
- Tailor questions to this candidate's actual experience and projects
- Make questions feel natural and conversational, not exam-like
- Difficulty level: ${difficulty}`
}

// ─── Answer Evaluation (single turn) ─────────────────────────────────────────

export function buildAnswerEvaluationPrompt(
  question: string,
  candidateAnswer: string,
  rubric: { communication: string; technical_depth: string; problem_solving: string },
  interviewType: InterviewType
): string {
  return `You are an expert interviewer evaluating a candidate's answer.

Question asked: "${question}"
Candidate's answer: "${candidateAnswer}"

Evaluation rubric:
- Communication: ${rubric.communication}
- Technical depth: ${rubric.technical_depth}
- Problem solving: ${rubric.problem_solving}

Based on this answer, decide what to do next. Return ONLY valid JSON:

{
  "decision": "follow_up" | "next_question" | "redirect",
  "reasoning": "string — brief internal note on why",
  "follow_up_question": "string — only if decision is follow_up or redirect, otherwise null",
  "answer_quality": "poor" | "average" | "good" | "excellent"
}

Decision rules:
- "follow_up": answer mentions something interesting/deep-diveable, or is vague and needs more detail
- "next_question": answer is complete and satisfactory
- "redirect": answer missed the point entirely
- Interview type: ${interviewType}`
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
