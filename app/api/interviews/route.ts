import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Count words in a string */
function wordCount(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length
}

/** Truncate a date to UTC midnight */
function toUtcMidnight(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

/** Compute running average: given old avg, old count, and new value → new avg */
function newAvg(oldAvg: number | null, oldCount: number, newScore: number): number {
  if (oldAvg === null || oldCount === 0) return newScore
  return (oldAvg * oldCount + newScore) / (oldCount + 1)
}

// ── GET /api/interviews — private profile data ────────────────────────────────

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const [interviews, user] = await Promise.all([
      prisma.interview.findMany({
        where: { userId: session.user.id },
        orderBy: { createdAt: "desc" },
      }),
      prisma.user.findUnique({
        where: { id: session.user.id },
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
          username: true,
          isPublic: true,
          totalInterviews: true,
          avgScore: true,
          bestScore: true,
          currentStreak: true,
          longestStreak: true,
          lastInterviewAt: true,
        },
      }),
    ])

    const mapped = interviews.map((i) => {
      const report = (i.reportJson ?? null) as {
        overall_score?: number
        hiring_recommendation?: string
      } | null
      const overallScore =
        i.overallScore ??
        (typeof report?.overall_score === "number" ? Math.round(report.overall_score) : null)
      const hiringRecommendation =
        i.hiringRecommendation ??
        (typeof report?.hiring_recommendation === "string" ? report.hiring_recommendation : null)

      return {
        id: i.id,
        targetRole: i.targetRole,
        targetCompany: i.targetCompany,
        interviewType: i.interviewType,
        difficulty: i.difficulty,
        status: i.status,
        overallScore,
        hiringRecommendation,
        createdAt: i.createdAt,
        resumeJson: i.resumeJson,
      }
    })

    const scored = mapped.filter((i) => typeof i.overallScore === "number")
    const avgScore =
      scored.length > 0
        ? Math.round(scored.reduce((s, i) => s + (i.overallScore ?? 0), 0) / scored.length)
        : null

    const latestResume = mapped.find((i) => i.resumeJson)?.resumeJson ?? null

    return NextResponse.json({
      interviews: mapped.map(({ resumeJson: _r, ...rest }) => rest),
      analytics: {
        totalInterviews: user?.totalInterviews ?? mapped.length,
        avgScore: user?.avgScore != null ? Math.round(user.avgScore) : avgScore,
        bestScore: user?.bestScore ?? null,
        strongHires: mapped.filter((i) => i.hiringRecommendation === "Strong Hire").length,
        hires: mapped.filter((i) => i.hiringRecommendation === "Hire").length,
        noHires: mapped.filter((i) => i.hiringRecommendation === "No Hire").length,
        currentStreak: user?.currentStreak ?? 0,
        longestStreak: user?.longestStreak ?? 0,
      },
      latestResume,
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image,
        isPublic: user?.isPublic ?? false,
      },
    })
  } catch (err) {
    console.error("[GET /api/interviews]", err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load interviews" },
      { status: 500 }
    )
  }
}

// ── POST /api/interviews — save completed interview ───────────────────────────

export async function POST(req: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await req.json()
    const { targetRole, targetCompany, interviewType, difficulty, resume, plan, messages, report, startedAt } = body

    if (!targetRole || !interviewType || !difficulty) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    const userId = session.user.id
    const now = new Date()

    // ── Extract scalars from report JSON ─────────────────────────────────────
    const overallScore =
      typeof report?.overall_score === "number" ? Math.round(report.overall_score) : null
    const hiringRecommendation =
      typeof report?.hiring_recommendation === "string" ? report.hiring_recommendation : null

    // Per-rubric scores: derived from per_question_feedback averages by category
    // The prompts generate per-question scores (0-10); we bucket them by round type
    const perQFeedback: Array<{
      question: string
      answer_summary: string
      score: number
      feedback: string
      what_a_great_answer_looks_like: string
    }> = Array.isArray(report?.per_question_feedback) ? report.per_question_feedback : []

    // Map plan rounds to types for rubric bucketing
    const planRounds: Array<{ type: string; topic?: string; primary_question?: string }> =
      Array.isArray(plan?.rounds) ? plan.rounds : []

    // Infer rubric scores from per-question scores + plan round types
    const byType: Record<string, number[]> = {}
    perQFeedback.forEach((qf, idx) => {
      // idx 0 = opening, 1..n = rounds, last = closing
      let type = "hr"
      if (idx === 0) type = "opening"
      else if (idx === perQFeedback.length - 1) type = "closing"
      else {
        const roundIdx = idx - 1
        type = planRounds[roundIdx]?.type ?? "hr"
      }
      if (!byType[type]) byType[type] = []
      byType[type].push(qf.score)
    })

    const avg = (arr: number[]) =>
      arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null

    // Map to our 4 rubric axes (rough approximation from types)
    const techScores = [...(byType["technical"] ?? []), ...(byType["system_design"] ?? [])]
    const behavScores = [...(byType["behavioral"] ?? []), ...(byType["opening"] ?? [])]
    const hrScores = [...(byType["hr"] ?? []), ...(byType["closing"] ?? [])]

    const scoreDepth = avg(techScores)
    const scoreCommunication = avg([...behavScores, ...hrScores])
    // Relevance + structure: use overall score normalised to 0-10 as a proxy when not enough data
    const scoreFallback = overallScore != null ? overallScore / 10 : null
    const scoreRelevance = avg(perQFeedback.map((q) => q.score)) ?? scoreFallback
    const scoreStructure =
      perQFeedback.length > 0 ? avg(perQFeedback.map((q) => q.score)) : scoreFallback

    // ── Session stats ─────────────────────────────────────────────────────────
    const candidateMessages: Array<{ role: string; content: string }> = Array.isArray(messages)
      ? messages.filter((m: { role: string }) => m.role === "candidate")
      : []

    const avgAnswerWordCount =
      candidateMessages.length > 0
        ? Math.round(
            candidateMessages.reduce((sum, m) => sum + wordCount(m.content), 0) /
              candidateMessages.length
          )
        : null

    const followUpCount = Array.isArray(messages)
      ? messages.filter((m: { role: string; isFollowUp?: boolean }) => m.isFollowUp).length
      : null

    const startedDate = startedAt ? new Date(startedAt) : null
    const durationSeconds =
      startedDate ? Math.round((now.getTime() - startedDate.getTime()) / 1000) : null

    const totalQuestions = perQFeedback.length || null

    // ── Run everything in a single transaction ────────────────────────────────
    const result = await prisma.$transaction(async (tx) => {
      // 1. Create the interview row
      const interview = await tx.interview.create({
        data: {
          userId,
          targetRole: String(targetRole),
          targetCompany: targetCompany ? String(targetCompany) : null,
          interviewType: String(interviewType),
          difficulty: String(difficulty),
          status: "done",
          overallScore,
          hiringRecommendation,
          scoreRelevance,
          scoreDepth,
          scoreStructure,
          scoreCommunication,
          totalQuestions,
          followUpCount,
          avgAnswerWordCount,
          durationSeconds,
          startedAt: startedDate,
          completedAt: now,
          resumeJson: resume ?? undefined,
          planJson: plan ?? undefined,
          messagesJson: messages ?? undefined,
          reportJson: report ?? undefined,
        },
        select: { id: true },
      })

      // 2. Create normalized InterviewQuestion rows
      if (perQFeedback.length > 0) {
        const questionRows = perQFeedback.map((qf, idx) => {
          let questionType = "hr"
          let topic: string | null = null
          let questionText = qf.question

          if (idx === 0) {
            questionType = "opening"
            topic = "Introduction"
            questionText = plan?.opening ?? qf.question
          } else if (idx === perQFeedback.length - 1) {
            questionType = "closing"
            topic = "Closing"
            questionText = plan?.closing ?? qf.question
          } else {
            const roundIdx = idx - 1
            const round = planRounds[roundIdx]
            questionType = round?.type ?? "hr"
            topic = round?.topic ?? null
          }

          return {
            interviewId: interview.id,
            questionIndex: idx,
            questionType,
            topic,
            questionText: String(questionText).slice(0, 2000),
            score: typeof qf.score === "number" ? qf.score : null,
            answerSummary: qf.answer_summary?.slice(0, 500) ?? null,
            feedback: qf.feedback?.slice(0, 2000) ?? null,
            idealAnswer: qf.what_a_great_answer_looks_like?.slice(0, 2000) ?? null,
          }
        })

        await tx.interviewQuestion.createMany({ data: questionRows })
      }

      // 3. Upsert DailyActivity
      const today = toUtcMidnight(now)
      const scoreToAdd = overallScore ?? 0
      const existing = await tx.dailyActivity.findUnique({
        where: { userId_date: { userId, date: today } },
      })

      if (existing) {
        const newTotal = existing.totalScore + scoreToAdd
        const newCount = existing.interviewCount + 1
        await tx.dailyActivity.update({
          where: { userId_date: { userId, date: today } },
          data: {
            interviewCount: newCount,
            totalScore: newTotal,
            avgScore: overallScore != null ? newTotal / newCount : existing.avgScore,
          },
        })
      } else {
        await tx.dailyActivity.create({
          data: {
            userId,
            date: today,
            interviewCount: 1,
            totalScore: scoreToAdd,
            avgScore: overallScore,
          },
        })
      }

      // 4. Update User denormalized fields
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: {
          totalInterviews: true,
          avgScore: true,
          bestScore: true,
          currentStreak: true,
          longestStreak: true,
          lastInterviewAt: true,
        },
      })

      if (user) {
        const newTotal = user.totalInterviews + 1
        const newAvgScore =
          overallScore != null ? newAvg(user.avgScore, user.totalInterviews, overallScore) : user.avgScore
        const newBest =
          overallScore != null
            ? Math.max(user.bestScore ?? 0, overallScore)
            : user.bestScore

        // Streak logic
        const yesterday = toUtcMidnight(new Date(now.getTime() - 86400_000))
        const lastDay = user.lastInterviewAt ? toUtcMidnight(user.lastInterviewAt) : null
        let newStreak = user.currentStreak
        if (!lastDay) {
          newStreak = 1
        } else if (lastDay.getTime() === yesterday.getTime()) {
          newStreak = user.currentStreak + 1
        } else if (lastDay.getTime() === today.getTime()) {
          // Already did one today — keep streak
          newStreak = user.currentStreak
        } else {
          // Gap of >1 day — reset
          newStreak = 1
        }

        const newLongest = Math.max(user.longestStreak, newStreak)

        await tx.user.update({
          where: { id: userId },
          data: {
            totalInterviews: newTotal,
            avgScore: newAvgScore,
            bestScore: newBest,
            currentStreak: newStreak,
            longestStreak: newLongest,
            lastInterviewAt: now,
          },
        })
      }

      return interview
    })

    return NextResponse.json({ id: result.id })
  } catch (err) {
    console.error("[POST /api/interviews]", err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save interview" },
      { status: 500 }
    )
  }
}
