import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { decryptByokPayload, encryptByokPayload } from "@/lib/byok-crypto"

function sanitizeKeys(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  return input
    .map((k) => (typeof k === "string" ? k.trim() : ""))
    .filter(Boolean)
    .slice(0, 12)
}

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { aiKeyMode: true, byokPayload: true },
    })

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    const payload = decryptByokPayload(user.byokPayload)
    return NextResponse.json({
      aiKeyMode: user.aiKeyMode === "custom" ? "custom" : "master",
      groqKeys: payload?.groqKeys?.length ? payload.groqKeys : [""],
      geminiKeys: payload?.geminiKeys?.length ? payload.geminiKeys : [""],
    })
  } catch (err) {
    console.error("[GET /api/me/keys]", err)
    return NextResponse.json({ error: "Failed to load keys" }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await req.json()
    const aiKeyMode = body.aiKeyMode === "custom" ? "custom" : "master"
    const groqKeys = sanitizeKeys(body.groqKeys)
    const geminiKeys = sanitizeKeys(body.geminiKeys)

    if (aiKeyMode === "custom" && groqKeys.length === 0 && geminiKeys.length === 0) {
      return NextResponse.json(
        { error: "Add at least one Groq or Gemini key before saving BYOK mode." },
        { status: 400 }
      )
    }

    // Keep previously saved keys when switching to master (so BYOK can be restored later)
    const existing = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { byokPayload: true },
    })

    const byokPayload =
      groqKeys.length > 0 || geminiKeys.length > 0
        ? encryptByokPayload({ groqKeys, geminiKeys })
        : existing?.byokPayload ?? null

    await prisma.user.update({
      where: { id: session.user.id },
      data: {
        aiKeyMode,
        byokPayload,
      },
    })

    const stored = decryptByokPayload(byokPayload)
    return NextResponse.json({
      ok: true,
      aiKeyMode,
      groqKeys: stored?.groqKeys?.length ? stored.groqKeys : groqKeys.length ? groqKeys : [""],
      geminiKeys: stored?.geminiKeys?.length
        ? stored.geminiKeys
        : geminiKeys.length
          ? geminiKeys
          : [""],
    })
  } catch (err) {
    console.error("[PUT /api/me/keys]", err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save keys" },
      { status: 500 }
    )
  }
}
