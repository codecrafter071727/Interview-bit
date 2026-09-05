import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await Promise.resolve(params)

  const interview = await prisma.interview.findFirst({
    where: { id, userId: session.user.id },
  })

  if (!interview) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  return NextResponse.json(interview)
}
