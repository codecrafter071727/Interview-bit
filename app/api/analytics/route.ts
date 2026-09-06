import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userId = session.user.id

    // Run all queries in parallel — all hit indexed columns only
    const [user, interviews, questions, activityRows] = await Promise.all([
      // 1. Denormalized user stats (single row read, zero aggregation)
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          totalInterviews: true,
          avgScore: true,
          bestScore: true,
          currentStreak: true,
          longestStreak: true,
          lastInterviewAt: true,
        },
      }),

      // 2. All scored interviews for trend + breakdowns
      prisma.interview.findMany({
        where: { userId, status: "done" },
        select: {
          id: true,
          targetRole: true,
          interviewType: true,
          difficulty: true,
          overallScore: true,
          hiringRecommendation: true,
          scoreRelevance: true,
          scoreDepth: true,
          scoreStructure: true,
          scoreCommunication: true,
          totalQuestions: true,
          followUpCount: true,
          avgAnswerWordCount: true,
          durationSeconds: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      }),

      // 3. All questions for topic breakdown
      prisma.interviewQuestion.findMany({
        where: { interview: { userId } },
        select: {
          questionType: true,
          topic: true,
          score: true,
        },
      }),

      // 4. Daily activity last 365 days for heatmap
      prisma.dailyActivity.findMany({
        where: {
          userId,
          date: { gte: new Date(Date.now() - 365 * 86400_000) },
        },
        select: { date: true, interviewCount: true, avgScore: true },
        orderBy: { date: "asc" },
      }),
    ])

    const scored = interviews.filter((i) => typeof i.overallScore === "number")

    // ── Score trend (last 30 scored interviews) ───────────────────────────────
    const scoreTrend = scored.slice(-30).map((i) => ({
      date: i.createdAt,
      score: i.overallScore,
      role: i.targetRole,
      type: i.interviewType,
    }))

    // ── By interview type ─────────────────────────────────────────────────────
    const typeMap: Record<string, { scores: number[]; count: number }> = {}
    for (const i of interviews) {
      if (!typeMap[i.interviewType]) typeMap[i.interviewType] = { scores: [], count: 0 }
      typeMap[i.interviewType].count++
      if (i.overallScore != null) typeMap[i.interviewType].scores.push(i.overallScore)
    }
    const byType = Object.entries(typeMap).map(([type, { scores, count }]) => ({
      type,
      avgScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      count,
    }))

    // ── By difficulty ─────────────────────────────────────────────────────────
    const diffMap: Record<string, { scores: number[]; count: number }> = {}
    for (const i of interviews) {
      if (!diffMap[i.difficulty]) diffMap[i.difficulty] = { scores: [], count: 0 }
      diffMap[i.difficulty].count++
      if (i.overallScore != null) diffMap[i.difficulty].scores.push(i.overallScore)
    }
    const byDifficulty = Object.entries(diffMap).map(([difficulty, { scores, count }]) => ({
      difficulty,
      avgScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      count,
    }))

    // ── By role (top 10) ──────────────────────────────────────────────────────
    const roleMap: Record<string, { scores: number[]; count: number }> = {}
    for (const i of interviews) {
      if (!roleMap[i.targetRole]) roleMap[i.targetRole] = { scores: [], count: 0 }
      roleMap[i.targetRole].count++
      if (i.overallScore != null) roleMap[i.targetRole].scores.push(i.overallScore)
    }
    const byRole = Object.entries(roleMap)
      .map(([role, { scores, count }]) => ({
        role,
        avgScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
        bestScore: scores.length ? Math.max(...scores) : null,
        count,
      }))
      .sort((a, b) => (b.avgScore ?? 0) - (a.avgScore ?? 0))
      .slice(0, 10)

    // ── Rubric breakdown (radar) — avg of stored per-interview values ─────────
    const rubricScores = {
      relevance: [] as number[],
      depth: [] as number[],
      structure: [] as number[],
      communication: [] as number[],
    }
    for (const i of interviews) {
      if (i.scoreRelevance != null) rubricScores.relevance.push(i.scoreRelevance)
      if (i.scoreDepth != null) rubricScores.depth.push(i.scoreDepth)
      if (i.scoreStructure != null) rubricScores.structure.push(i.scoreStructure)
      if (i.scoreCommunication != null) rubricScores.communication.push(i.scoreCommunication)
    }
    const avg = (arr: number[]) =>
      arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null

    const rubricBreakdown = {
      relevance: avg(rubricScores.relevance),
      depth: avg(rubricScores.depth),
      structure: avg(rubricScores.structure),
      communication: avg(rubricScores.communication),
    }

    // ── Per-question type breakdown ───────────────────────────────────────────
    const qTypeMap: Record<string, number[]> = {}
    for (const q of questions) {
      if (!qTypeMap[q.questionType]) qTypeMap[q.questionType] = []
      if (q.score != null) qTypeMap[q.questionType].push(q.score)
    }
    const questionHeatmap = Object.entries(qTypeMap).map(([type, scores]) => ({
      type,
      avgScore: avg(scores),
      count: scores.length,
    }))

    // ── Topic breakdown — strongest and weakest ───────────────────────────────
    const topicMap: Record<string, number[]> = {}
    for (const q of questions) {
      if (!q.topic || q.score == null) continue
      if (!topicMap[q.topic]) topicMap[q.topic] = []
      topicMap[q.topic].push(q.score)
    }
    const topicList = Object.entries(topicMap)
      .filter(([, scores]) => scores.length >= 2) // only topics with multiple data points
      .map(([topic, scores]) => ({
        topic,
        avgScore: avg(scores) ?? 0,
        count: scores.length,
      }))
      .sort((a, b) => (b.avgScore ?? 0) - (a.avgScore ?? 0))

    const topTopics = topicList.slice(0, 5)
    const weakTopics = topicList.slice(-5).reverse()

    // ── Activity heatmap ──────────────────────────────────────────────────────
    const activityHeatmap = activityRows.map((r) => ({
      date: r.date,
      count: r.interviewCount,
      avgScore: r.avgScore,
    }))

    // ── Improvement rate — linear regression slope on score over time ─────────
    let improvementRate: number | null = null
    if (scoreTrend.length >= 3) {
      const n = scoreTrend.length
      const xs = scoreTrend.map((_, i) => i)
      const ys = scoreTrend.map((t) => t.score ?? 0)
      const sumX = xs.reduce((a, b) => a + b, 0)
      const sumY = ys.reduce((a, b) => a + b, 0)
      const sumXY = xs.reduce((acc, x, i) => acc + x * ys[i], 0)
      const sumX2 = xs.reduce((acc, x) => acc + x * x, 0)
      const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX)
      improvementRate = Math.round(slope * 10) / 10
    }

    // ── Session stats ─────────────────────────────────────────────────────────
    const avgDuration =
      interviews.filter((i) => i.durationSeconds).length > 0
        ? Math.round(
            interviews
              .filter((i) => i.durationSeconds)
              .reduce((sum, i) => sum + (i.durationSeconds ?? 0), 0) /
              interviews.filter((i) => i.durationSeconds).length
          )
        : null

    const avgFollowUps =
      interviews.filter((i) => i.followUpCount != null).length > 0
        ? Math.round(
            interviews
              .filter((i) => i.followUpCount != null)
              .reduce((sum, i) => sum + (i.followUpCount ?? 0), 0) /
              interviews.filter((i) => i.followUpCount != null).length
          )
        : null

    const strongHireRate =
      scored.length > 0
        ? Math.round(
            (scored.filter((i) => i.hiringRecommendation === "Strong Hire").length / scored.length) * 100
          )
        : null

    return NextResponse.json({
      overview: {
        totalInterviews: user?.totalInterviews ?? 0,
        avgScore: user?.avgScore != null ? Math.round(user.avgScore * 10) / 10 : null,
        bestScore: user?.bestScore ?? null,
        currentStreak: user?.currentStreak ?? 0,
        longestStreak: user?.longestStreak ?? 0,
        lastInterviewAt: user?.lastInterviewAt ?? null,
        strongHireRate,
        avgDurationSeconds: avgDuration,
        avgFollowUps,
        improvementRate,
      },
      scoreTrend,
      byType,
      byDifficulty,
      byRole,
      rubricBreakdown,
      questionHeatmap,
      activityHeatmap,
      topTopics,
      weakTopics,
    })
  } catch (err) {
    console.error("[GET /api/analytics]", err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load analytics" },
      { status: 500 }
    )
  }
}
