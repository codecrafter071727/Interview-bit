import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto"

export type ByokPayload = {
  groqKeys: string[]
  geminiKeys: string[]
}

function derivedKey(): Buffer {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "interviewai-dev-secret"
  return scryptSync(secret, "interviewai-byok-v1", 32)
}

/** Encrypt BYOK key lists for DB storage (AES-256-GCM). */
export function encryptByokPayload(payload: ByokPayload): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", derivedKey(), iv)
  const plaintext = Buffer.from(
    JSON.stringify({
      groqKeys: payload.groqKeys.map((k) => k.trim()).filter(Boolean),
      geminiKeys: payload.geminiKeys.map((k) => k.trim()).filter(Boolean),
    }),
    "utf8"
  )
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([iv, tag, encrypted]).toString("base64url")
}

export function decryptByokPayload(blob: string | null | undefined): ByokPayload | null {
  if (!blob) return null
  try {
    const buf = Buffer.from(blob, "base64url")
    if (buf.length < 28) return null
    const iv = buf.subarray(0, 12)
    const tag = buf.subarray(12, 28)
    const encrypted = buf.subarray(28)
    const decipher = createDecipheriv("aes-256-gcm", derivedKey(), iv)
    decipher.setAuthTag(tag)
    const plaintext = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8")
    const parsed = JSON.parse(plaintext) as Partial<ByokPayload>
    return {
      groqKeys: Array.isArray(parsed.groqKeys)
        ? parsed.groqKeys.map(String).filter(Boolean)
        : [],
      geminiKeys: Array.isArray(parsed.geminiKeys)
        ? parsed.geminiKeys.map(String).filter(Boolean)
        : [],
    }
  } catch {
    return null
  }
}
