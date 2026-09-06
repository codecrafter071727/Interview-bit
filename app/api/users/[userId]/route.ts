import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export async function GET(_req: Request, { params }: { params: { userId: string } }) {
  try {
    const { userId } = params

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        image: true,
        username: true,
        isPublic: true,
        createdAt: true,
        interviews: {
          where: { status: "done" },
          select: {
            id: true,
            targetRole: true,
            targetCompany: true,
            interviewType: true,
            difficulty: true,
            overallScore: true,
            hiringRecommendation: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
      },
    })

    if (!user || !user.isPublic) {
      return NextResponse.json({ error: "Profile not found or is private" }, { status: 404 })
    }

    const scored = user.interviews.filter((i) => typeof i.overallScore === "number")
    const scores = scored.map((i) => i.overallScore as number)
    const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null
    const bestScore = scores.length > 0 ? Math.max(...scores) : null
    const strongHires = user.interviews.filter((i) => i.hiringRecommendation === "Strong Hire").length
    const hires = user.interviews.filter((i) => i.hiringRecommendation === "Hire").length
    const noHires = user.interviews.filter((i) => i.hiringRecommendation === "No Hire").length

    // Score trend: last 20 scored interviews in chronological order
    const trend = scored.slice().reverse().slice(-20).map((i) => ({
      date: i.createdAt,
      score: i.overallScore,
      role: i.targetRole,
    }))

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        image: user.image,
        username: user.username,
        memberSince: user.createdAt,
      },
      analytics: {
        totalInterviews: user.interviews.length,
        avgScore,
        bestScore,
        strongHires,
        hires,
        noHires,
      },
      trend,
      interviews: user.interviews.map((i) => ({
        id: i.id,
        targetRole: i.targetRole,
        targetCompany: i.targetCompany,
        interviewType: i.interviewType,
        difficulty: i.difficulty,
        overallScore: i.overallScore,
        hiringRecommendation: i.hiringRecommendation,
        createdAt: i.createdAt,
      })),
    })
  } catch (err) {
    console.error("[GET /api/users/:userId]", err)
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to load profile" }, { status: 500 })
  }
}
