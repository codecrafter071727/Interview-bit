"use client"

import { useEffect, type ReactNode } from "react"
import { SessionProvider, useSession } from "next-auth/react"
import { useSettingsStore } from "../lib/store"

/** Pull BYOK + aiKeyMode from DB whenever the user is signed in. */
function ByokHydrator() {
  const { status } = useSession()
  const setAiKeyMode = useSettingsStore((s) => s.setAiKeyMode)
  const setCustomGroqKeys = useSettingsStore((s) => s.setCustomGroqKeys)
  const setCustomGeminiKeys = useSettingsStore((s) => s.setCustomGeminiKeys)

  useEffect(() => {
    if (status !== "authenticated") return
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch("/api/me/keys")
        if (!res.ok) return
        const data = await res.json()
        if (cancelled) return
        setAiKeyMode(data.aiKeyMode === "custom" ? "custom" : "master")
        if (Array.isArray(data.groqKeys)) {
          setCustomGroqKeys(data.groqKeys.length ? data.groqKeys : [""])
        }
        if (Array.isArray(data.geminiKeys)) {
          setCustomGeminiKeys(data.geminiKeys.length ? data.geminiKeys : [""])
        }
      } catch {
        // local settings remain as fallback
      }
    })()
    return () => {
      cancelled = true
    }
  }, [status, setAiKeyMode, setCustomGroqKeys, setCustomGeminiKeys])

  return null
}

export default function AuthSessionProvider({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <ByokHydrator />
      {children}
    </SessionProvider>
  )
}
