import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import type { ParsedResume } from "@/lib/store"

function resumeKey(r: ParsedResume) {
  return `${(r.name || "").toLowerCase()}|${(r.skills || []).slice(0, 8).join(",").toLowerCase()}`
}

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const interviews = await prisma.interview.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        createdAt: true,
        targetRole: true,
        resumeJson: true,
      },
      take: 30,
    })

    const seen = new Set<string>()
    const resumes: Array<{
      interviewId: string
      savedAt: string
      lastRole: string
      resume: ParsedResume
    }> = []

    for (const row of interviews) {
      const resume = row.resumeJson as ParsedResume | null
      if (!resume?.name) continue
      const key = resumeKey(resume)
      if (seen.has(key)) continue
      seen.add(key)
      resumes.push({
        interviewId: row.id,
        savedAt: row.createdAt.toISOString(),
        lastRole: row.targetRole,
        resume,
      })
    }

    return NextResponse.json({
      resumes,
      latest: resumes[0] ?? null,
    })
  } catch (err) {
    console.error("[GET /api/resumes]", err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load resumes" },
      { status: 500 }
    )
  }
}
