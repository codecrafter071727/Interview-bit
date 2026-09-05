# PRD: AI Interview Platform
**Product Name:** InterviewAI (working title)
**Author:** Vishu / TheHXD
**Version:** 1.0
**Date:** September 2026

---

## 1. Overview

An AI-powered interview platform where a 3D avatar (a looping lipsync video of the interviewer) conducts realistic end-to-end job interviews. The user uploads their resume, the AI parses it and generates a structured interview plan, then conducts the session — asking questions, following up intelligently, and evaluating performance — all powered by a multi-provider AI backend with automatic rotation and cooldown logic to avoid rate limits.

---

## 2. Problem Statement

Mock interviews are either too static (question banks), too expensive (paid coaches), or too dumb (basic chatbots). Candidates need a product that genuinely simulates the feel of a real interview — a face to talk to, dynamic questioning that responds to *their* answers, and a structured debrief at the end.

---

## 3. Goals

- Deliver an immersive, realistic interview experience via a 3D avatar face
- Auto-generate personalized interview structure from resume + target role
- Support follow-up questioning (not just linear Q&A)
- Provide a detailed post-interview evaluation report
- Keep infrastructure costs at $0 using free tier AI APIs with smart rotation
- Be production-ready as a SaaS — multiple users, concurrent sessions

---

## 4. Non-Goals (v1)

- No real-time video analysis of the candidate's face/expressions
- No voice input from candidate (text only, v1)
- No integration with ATS or recruiter-facing dashboards
- No multi-interviewer panel simulation

---

## 5. Target Users

- Final-year CS students prepping for placements
- Experienced devs targeting FAANG/startup roles
- Career switchers prepping for behavioral rounds
- Job seekers who can't afford mock interview coaches

---

## 6. Core Features

### 6.1 Resume Intake & Parsing

- **Upload:** PDF, DOCX support
- **Parsing:** Extract structured data — name, skills, experience (company, role, duration, description), projects, education, certifications
- **Role targeting:** User selects or types target role/company before starting
- **AI enrichment:** After parsing, AI infers gaps, strengths, and interview-relevant angles from the resume content

**Implementation:**
- Client-side PDF parsing via `pdf.js` / `mammoth.js` (no server upload for free tier)
- Extracted text passed to AI for structured JSON extraction
- Store parsed resume as session state

---

### 6.2 AI Interview Planner

Before the interview starts, AI generates a complete **interview structure** based on:
- Parsed resume
- Target role/company
- Interview type selected (Technical, Behavioral, System Design, HR, Mixed)
- Difficulty level (Internship, Mid, Senior, Staff)

**Interview plan output:**
```
{
  "opening": "intro question",
  "rounds": [
    {
      "type": "behavioral",
      "topic": "teamwork",
      "primary_question": "...",
      "follow_up_triggers": {
        "vague_answer": "...",
        "good_answer": "...",
        "technical_claim": "..."
      }
    },
    ...
  ],
  "closing": "do you have questions for us?",
  "evaluation_rubric": {
    "communication": "...",
    "technical_depth": "...",
    "problem_solving": "..."
  }
}
```

This plan is generated once and cached for the session.

---

### 6.3 3D Avatar Interface

- A **10-second looping lipsync video** of the interviewer (Vishu's pre-recorded video)
- During question delivery: video plays in loop
- During candidate typing / idle: avatar switches to a neutral "listening" still frame or slow breathing loop
- Avatar transitions: smooth CSS crossfade between states
- Optionally: TTS (browser `speechSynthesis` API, free) reads questions aloud while avatar plays

**Video states:**
| State | Asset |
|---|---|
| `speaking` | 10s lipsync loop |
| `listening` | Static frame or slow blink loop |
| `thinking` | Slight nod or pause clip (optional) |

**Implementation:**
- HTML5 `<video>` tag with loop
- State machine: `idle → speaking → listening → evaluating → speaking`
- Video hosted on CDN (Cloudflare R2 free tier or Vercel blob)

---

### 6.4 Interview Session Engine

The core conversation loop:

```
[Avatar asks question]
  → [Candidate types answer]
    → AI evaluates answer
      → Decision:
          A. Follow-up (if answer is vague/interesting/deep-diveable)
          B. Next question (if answer is complete)
          C. Redirect (if answer misses the point)
      → [Avatar delivers next prompt]
```

**Candidate controls (always visible):**
- `Answer & Continue` — submit typed answer, let AI decide follow-up vs next
- `Skip to Next Question` — explicitly move forward
- `Ask for Clarification` — candidate can ask the interviewer to clarify

**Follow-up intelligence:**
The AI evaluates the answer against the question's rubric and chooses:
- **Probe deeper** — if candidate mentioned something interesting ("I optimized the query" → "Walk me through exactly how")
- **Move on** — if answer is comprehensive
- **Push back** — if answer is contradictory or vague

---

### 6.5 Multi-API Rotation Engine

**Supported providers (free tier):**
| Provider | Model | Free RPM | Free RPD |
|---|---|---|---|
| Groq | llama-3.3-70b | 30 | 14,400 |
| Groq | gemma2-9b-it | 30 | 14,400 |
| Google Gemini | gemini-1.5-flash | 15 | 1,500 |
| Google Gemini | gemini-2.0-flash-lite | 30 | 1,500 |

**Rotation logic:**

```typescript
interface ProviderConfig {
  name: string;
  model: string;
  apiKey: string;
  rpm: number;           // requests per minute limit
  cooldownUntil: number; // timestamp
  requestsThisMinute: number;
  lastMinuteReset: number;
}

class APIRouter {
  rotate(): ProviderConfig  // picks next available provider
  markCooling(provider, retryAfterMs): void
  call(prompt): Promise<string>  // auto-rotates on 429
}
```

**Behavior:**
- Round-robin by default
- On `429` → mark provider as cooling (60s default, or `retry-after` header value)
- On `503/500` → skip to next, retry same provider after 30s
- All providers failing → queue request, retry after shortest cooldown
- Client-side state so no backend needed — API keys stored in env vars or user-entered in settings

**Key design:** Each session gets a router instance. The router tracks per-minute request counts and resets windows automatically. Groq gets priority (higher RPM), Gemini is fallback.

---

### 6.6 Post-Interview Evaluation Report

After all rounds complete, AI generates a structured evaluation:

```
{
  "overall_score": 74,
  "summary": "...",
  "strengths": ["..."],
  "improvement_areas": ["..."],
  "per_question_feedback": [
    {
      "question": "...",
      "answer_summary": "...",
      "score": 8,
      "feedback": "...",
      "what_a_great_answer_looks_like": "..."
    }
  ],
  "hiring_recommendation": "Strong Hire / Hire / No Hire",
  "suggested_next_steps": ["..."]
}
```

Rendered as a clean report page with downloadable PDF option.

---

## 7. User Flow

```
Landing Page
  → Upload Resume + Select Role + Select Interview Type
    → Resume Parsed (loading state with avatar intro)
      → AI generates interview plan
        → Interview starts
          [Avatar asks Q1]
          [User types answer]
          [AI decides: follow-up or next]
          ... repeat for all rounds ...
          [Closing question]
        → Evaluation loading (avatar "thinking" state)
          → Report Page
            → Share / Download / Retry
```

---

## 8. Tech Stack

| Layer | Choice | Reason |
|---|---|---|
| Frontend | Next.js 14 (App Router) | SSR, file-based routing, easy deploy |
| Styling | Tailwind CSS | Fast iteration |
| State | Zustand | Session state, router state |
| Resume Parsing | `pdf.js` + `mammoth.js` | Client-side, no upload needed |
| AI calls | Fetch to Groq/Gemini APIs | Direct from client or edge route |
| Avatar video | HTML5 video + CSS state machine | Zero cost, full control |
| TTS | `window.speechSynthesis` | Free, browser-native |
| PDF report | `jspdf` or `html2canvas` | Client-side export |
| Hosting | Vercel | Free tier, edge functions |
| Video CDN | Cloudflare R2 or Vercel Blob | Free egress for small video |

---

## 9. API Key Strategy

**Option A — Developer mode (v1):**
- User pastes their own Groq + Gemini API keys in settings (localStorage)
- Keys never leave the browser
- Zero backend cost

**Option B — SaaS mode (v2):**
- Keys stored server-side in Vercel env
- Rate limit per session via Redis (Upstash free tier)
- Unauthenticated users get limited sessions (3/day)

Start with Option A for MVP, ship Option B when monetizing.

---

## 10. Pages & Routes

| Route | Description |
|---|---|
| `/` | Landing — hero, how it works, CTA |
| `/setup` | Resume upload + role selection + interview type |
| `/interview` | Main interview session |
| `/report/[id]` | Post-interview evaluation report |
| `/settings` | API keys input (Option A) |

---

## 11. Interview Types (v1)

- **Technical** — DSA, system design, debugging scenarios (pulled from resume's tech stack)
- **Behavioral** — STAR-format questions (leadership, conflict, failure)
- **HR / Culture Fit** — motivation, goals, salary expectations
- **Mixed** — 40% technical, 40% behavioral, 20% HR (default)

---

## 12. Edge Cases & Error Handling

| Scenario | Handling |
|---|---|
| All APIs rate-limited | Show "Interviewer is thinking..." with delay + retry |
| Resume parse failure | Fallback to manual text input |
| User submits empty answer | Prompt to type something or skip |
| Session drop / refresh | Warn before leaving; optionally persist to localStorage |
| API key invalid | Clear error in settings with link to get new key |

---

## 13. Evaluation Rubric (AI Prompt Design)

The evaluation AI gets:
- The original question
- The expected answer criteria (from interview plan)
- The candidate's actual answer
- Any follow-up exchange

It scores on:
- **Relevance** (0–10): Did they answer what was asked?
- **Depth** (0–10): How technically/situationally detailed?
- **Structure** (0–10): Was it organized (STAR for behavioral, approach-first for technical)?
- **Communication** (0–10): Clarity, brevity, no rambling

---

## 14. Milestones

| Milestone | Scope | ETA |
|---|---|---|
| M1: Static shell | Landing, setup flow, avatar video loop | Week 1 |
| M2: Resume parsing | PDF/DOCX intake → structured JSON | Week 1 |
| M3: Interview engine | Question loop, follow-up logic, session state | Week 2 |
| M4: API router | Multi-provider rotation + cooldown | Week 2 |
| M5: Evaluation report | Post-interview scoring + report page | Week 3 |
| M6: Polish + deploy | TTS, transitions, Vercel deploy, error states | Week 3 |

---

## 15. Success Metrics (post-launch)

- Session completion rate > 60%
- Average session length > 12 minutes
- User-reported realism score > 4/5
- Zero cost to operate at <500 MAU (free tier ceiling)
- Organic shares from report page

---

## 16. Open Questions

1. Should follow-up questions be fully AI-generated each time, or selected from a pre-generated bank (faster, cheaper)?
2. Voice input from candidate in v1.5? (browser `SpeechRecognition` API — free, no backend)
3. Should the avatar video have multiple clips for different "emotions" (impressed, confused, neutral)?
4. Leaderboard / social sharing of scores?

---

## 17. Risks

| Risk | Mitigation |
|---|---|
| Gemini/Groq change free tier limits | Abstract provider layer — easy to add OpenRouter, Together AI |
| Lipsync video feels uncanny | Offer a static avatar fallback toggle |
| Resume parsing fails on complex layouts | Manual text paste fallback always available |
| Users abuse free API keys | Option A (user's own keys) eliminates this for MVP |