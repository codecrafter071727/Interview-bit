import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const interviews = await prisma.interview.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      targetRole: true,
      targetCompany: true,
      interviewType: true,
      difficulty: true,
      status: true,
      overallScore: true,
      hiringRecommendation: true,
      createdAt: true,
      resumeJson: true,
    },
  })

  const scored = interviews.filter((i) => typeof i.overallScore === "number")
  const avgScore =
    scored.length > 0
      ? Math.round(scored.reduce((s, i) => s + (i.overallScore ?? 0), 0) / scored.length)
      : null

  const latestResume = interviews.find((i) => i.resumeJson)?.resumeJson ?? null

  return NextResponse.json({
    interviews: interviews.map(({ resumeJson: _r, ...rest }) => rest),
    analytics: {
      totalInterviews: interviews.length,
      avgScore,
      strongHires: interviews.filter((i) => i.hiringRecommendation === "Strong Hire").length,
      hires: interviews.filter((i) => i.hiringRecommendation === "Hire").length,
      noHires: interviews.filter((i) => i.hiringRecommendation === "No Hire").length,
    },
    latestResume,
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image,
    },
  })
}

export async function POST(req: Request) {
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
}
