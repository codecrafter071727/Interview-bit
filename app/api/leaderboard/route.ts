import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const period = searchParams.get("period") // "month" | null

    const session = await auth()
    const currentUserId = session?.user?.id ?? null

    const dateFilter =
      period === "month"
        ? {
            createdAt: {
              gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
            },
          }
        : {}

    const users = await prisma.user.findMany({
      where: { isPublic: true },
      select: {
        id: true,
        name: true,
        image: true,
        username: true,
        interviews: {
          where: { status: "done", overallScore: { not: null }, ...dateFilter },
          select: { overallScore: true, hiringRecommendation: true, targetRole: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        },
      },
    })

    const buildRow = (u: typeof users[number]) => {
      const ivs = u.interviews
      if (ivs.length === 0) return null
      const scores = ivs.map((i) => i.overallScore as number)
      const avgScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      const bestScore = Math.max(...scores)
      const strongHires = ivs.filter((i) => i.hiringRecommendation === "Strong Hire").length
      const roleCounts: Record<string, number> = {}
      for (const i of ivs) roleCounts[i.targetRole] = (roleCounts[i.targetRole] ?? 0) + 1
      const topRoles = Object.entries(roleCounts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([r]) => r)
      return { userId: u.id, name: u.name, image: u.image, username: u.username, avgScore, bestScore, totalInterviews: ivs.length, strongHires, topRoles, isCurrentUser: u.id === currentUserId }
    }

    const allRanked = users.map(buildRow).filter(Boolean).sort((a, b) => (b!.avgScore ?? 0) - (a!.avgScore ?? 0))
    const leaderboard = allRanked.slice(0, 50)

    const currentUserRank = currentUserId ? (allRanked.findIndex((r) => r?.userId === currentUserId) >= 0 ? allRanked.findIndex((r) => r?.userId === currentUserId) + 1 : null) : null

    return NextResponse.json({ leaderboard, currentUserRank, period: period ?? "all" })
  } catch (err) {
    console.error("[GET /api/leaderboard]", err)
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to load leaderboard" }, { status: 500 })
  }
}
