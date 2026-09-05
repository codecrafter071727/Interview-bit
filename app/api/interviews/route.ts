import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const interviews = await prisma.interview.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
    })

    const mapped = interviews.map((i) => {
      const report = (i.reportJson ?? null) as { overall_score?: number; hiring_recommendation?: string } | null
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
        totalInterviews: mapped.length,
        avgScore,
        strongHires: mapped.filter((i) => i.hiringRecommendation === "Strong Hire").length,
        hires: mapped.filter((i) => i.hiringRecommendation === "Hire").length,
        noHires: mapped.filter((i) => i.hiringRecommendation === "No Hire").length,
      },
      latestResume,
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image,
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

export async function POST(req: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await req.json()
    const {
      targetRole,
      targetCompany,
      interviewType,
      difficulty,
      resume,
      plan,
      messages,
      report,
    } = body

    if (!targetRole || !interviewType || !difficulty) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    const overallScore =
      typeof report?.overall_score === "number" ? Math.round(report.overall_score) : null
    const hiringRecommendation =
      typeof report?.hiring_recommendation === "string" ? report.hiring_recommendation : null

    const interview = await prisma.interview.create({
      data: {
        userId: session.user.id,
        targetRole: String(targetRole),
        targetCompany: targetCompany ? String(targetCompany) : null,
        interviewType: String(interviewType),
        difficulty: String(difficulty),
        status: "done",
        overallScore,
        hiringRecommendation,
        resumeJson: resume ?? undefined,
        planJson: plan ?? undefined,
        messagesJson: messages ?? undefined,
        reportJson: report ?? undefined,
      },
      select: { id: true },
    })

    return NextResponse.json({ id: interview.id })
  } catch (err) {
    console.error("[POST /api/interviews]", err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save interview" },
      { status: 500 }
    )
  }
}
