import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, name: true, email: true, image: true, username: true, isPublic: true },
    })
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 })

    return NextResponse.json(user)
  } catch (err) {
    console.error("[GET /api/me]", err)
    return NextResponse.json({ error: "Failed to load user" }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const body = await req.json()
    const { isPublic, username } = body

    // Validate username if provided
    if (username !== undefined && username !== null && username !== "") {
      if (typeof username !== "string" || !/^[a-z0-9-]{3,24}$/.test(username)) {
        return NextResponse.json(
          { error: "Username must be 3–24 characters: lowercase letters, numbers, and hyphens only." },
          { status: 400 }
        )
      }
      // Check uniqueness (excluding self)
      const existing = await prisma.user.findUnique({ where: { username } })
      if (existing && existing.id !== session.user.id) {
        return NextResponse.json({ error: "Username is already taken." }, { status: 409 })
      }
    }

    const updated = await prisma.user.update({
      where: { id: session.user.id },
      data: {
        ...(typeof isPublic === "boolean" ? { isPublic } : {}),
        ...(username !== undefined ? { username: username || null } : {}),
      },
      select: { id: true, name: true, email: true, image: true, username: true, isPublic: true },
    })

    return NextResponse.json(updated)
  } catch (err) {
    console.error("[PATCH /api/me]", err)
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to update profile" }, { status: 500 })
  }
}
