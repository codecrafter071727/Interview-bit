"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { useSession } from "next-auth/react"
import { useSettingsStore } from "../../lib/store"
import AppShell, { PageHeader, Surface } from "../../components/app-shell"

export default function SettingsPage() {
  const { data: session } = useSession()
  const {
    groqKeys,
    geminiKeys,
    deepgramKey,
    inputMode,
    setGroqKeys,
    setGeminiKeys,
    setDeepgramKey,
    setInputMode,
  } = useSettingsStore()

  const [validating, setValidating] = useState<string | null>(null)
  const [validationResults, setValidationResults] = useState<
    Record<string, "valid" | "invalid" | "pending">
  >({})

  const [isPublic, setIsPublic] = useState(false)
  const [username, setUsername] = useState("")
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileMsg, setProfileMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null)
  const [profileLoaded, setProfileLoaded] = useState(false)

  useEffect(() => {
    if (!session) return
    ;(async () => {
      try {
        const res = await fetch("/api/me")
        if (res.ok) {
          const data = await res.json()
          setIsPublic(data.isPublic ?? false)
          setUsername(data.username ?? "")
        }
      } catch {
        // ignore
      } finally {
        setProfileLoaded(true)
      }
    })()
  }, [session])

  const saveProfile = async () => {
    setProfileSaving(true)
    setProfileMsg(null)
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublic, username: username.trim() || null }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Failed to save")
      setProfileMsg({ type: "ok", text: "Saved!" })
      setTimeout(() => setProfileMsg(null), 3000)
    } catch (err) {
      setProfileMsg({ type: "err", text: (err as Error).message })
    } finally {
      setProfileSaving(false)
    }
  }

  const updateGroqKey = (i: number, val: string) => {
    const next = [...groqKeys]
    next[i] = val
    setGroqKeys(next)
  }

  const addGroqKey = () => setGroqKeys([...groqKeys, ""])
  const removeGroqKey = (i: number) => {
    const next = groqKeys.filter((_, idx) => idx !== i)
    setGroqKeys(next.length ? next : [""])
  }

  const validateGroqKey = async (key: string, id: string) => {
    if (!key.trim()) return
    setValidating(id)
    setValidationResults((prev) => ({ ...prev, [id]: "pending" }))
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: "openai/gpt-oss-20b",
          messages: [{ role: "user", content: "Hi" }],
          max_tokens: 5,
        }),
      })
      setValidationResults((prev) => ({ ...prev, [id]: res.ok ? "valid" : "invalid" }))
    } catch {
      setValidationResults((prev) => ({ ...prev, [id]: "invalid" }))
    } finally {
      setValidating(null)
    }
  }

  const validateDeepgramKey = async () => {
    if (!deepgramKey.trim()) return
    setValidating("deepgram")
    setValidationResults((prev) => ({ ...prev, deepgram: "pending" }))
    try {
      const res = await fetch("https://api.deepgram.com/v1/projects", {
        headers: { Authorization: `Token ${deepgramKey}` },
      })
      setValidationResults((prev) => ({ ...prev, deepgram: res.ok ? "valid" : "invalid" }))
    } catch {
      setValidationResults((prev) => ({ ...prev, deepgram: "invalid" }))
    } finally {
      setValidating(null)
    }
  }

  const field =
    "w-full px-4 py-2.5 rounded-xl border border-white/12 bg-white/5 text-white text-sm placeholder-white/25 focus:outline-none focus:border-white/35"

  return (
    <AppShell maxWidth="max-w-2xl">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="API keys stay in your browser localStorage — never sent to our servers."
      />

      <div className="flex flex-col gap-5">
        <SettingsCard
          title="Groq API Keys"
          description="Primary AI for questions and evaluation. Multiple keys rotate for throughput."
          docsHref="https://console.groq.com/keys"
          docsLabel="Get free Groq keys →"
        >
          <div className="flex flex-col gap-3">
            {groqKeys.map((key, i) => {
              const id = `groq-${i}`
              return (
                <div key={i} className="flex gap-2">
                  <div className="flex-1 relative">
                    <input
                      type="password"
                      value={key}
                      onChange={(e) => updateGroqKey(i, e.target.value)}
                      placeholder="gsk_..."
                      className={`${field} pr-10`}
                    />
                    {validationResults[id] && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        <StatusDot status={validationResults[id]} />
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => validateGroqKey(key, id)}
                    disabled={!key.trim() || validating === id}
                    className="px-3 py-2 border border-white/15 rounded-xl text-white/50 text-xs font-medium hover:border-white/35 hover:text-white transition-colors disabled:opacity-40"
                  >
                    {validating === id ? "..." : "Test"}
                  </button>
                  <button
                    onClick={() => removeGroqKey(i)}
                    className="p-2 text-white/30 hover:text-red-400 transition-colors"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                      <path
                        d="M18 6L6 18M6 6l12 12"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                </div>
              )
            })}
            <button
              onClick={addGroqKey}
              className="flex items-center gap-1.5 text-white/45 text-xs font-medium hover:text-white transition-colors"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 5v14M5 12h14"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              Add another key
            </button>
          </div>
        </SettingsCard>

        <SettingsCard
          title="Gemini API Keys"
          description="Fallback when Groq is rate-limited."
          docsHref="https://aistudio.google.com/app/apikey"
          docsLabel="Get free Gemini key →"
        >
          <div className="flex flex-col gap-3">
            {(geminiKeys.length ? geminiKeys : [""]).map((key, i) => (
              <input
                key={i}
                type="password"
                value={key}
                onChange={(e) => {
                  const next = [...(geminiKeys.length ? geminiKeys : [""])]
                  next[i] = e.target.value
                  setGeminiKeys(next)
                }}
                placeholder="AIza..."
                className={field}
              />
            ))}
          </div>
        </SettingsCard>

        <SettingsCard
          title="Deepgram API Key"
          description="Voice STT + interviewer TTS. Without it, browser TTS and text mode still work."
          docsHref="https://console.deepgram.com/"
          docsLabel="Get free Deepgram key →"
        >
          <div className="flex gap-2">
            <div className="flex-1 relative">
              <input
                type="password"
                value={deepgramKey}
                onChange={(e) => setDeepgramKey(e.target.value)}
                placeholder="deepgram_..."
                className={`${field} pr-10`}
              />
              {validationResults.deepgram && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  <StatusDot status={validationResults.deepgram} />
                </div>
              )}
            </div>
            <button
              onClick={validateDeepgramKey}
              disabled={!deepgramKey.trim() || validating === "deepgram"}
              className="px-3 py-2 border border-white/15 rounded-xl text-white/50 text-xs font-medium hover:border-white/35 hover:text-white transition-colors disabled:opacity-40"
            >
              {validating === "deepgram" ? "..." : "Test"}
            </button>
          </div>
        </SettingsCard>

        <SettingsCard title="Default input mode" description="Interviews can still toggle voice/text live.">
          <div className="flex gap-3">
            {(["voice", "text"] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setInputMode(mode)}
                className={`flex-1 py-3 rounded-xl border text-sm font-medium transition-all ${
                  inputMode === mode
                    ? "bg-white text-[#0C0B0A] border-white"
                    : "border-white/15 text-white/50 hover:border-white/35"
                }`}
              >
                {mode === "voice" ? "Voice" : "Text"}
              </button>
            ))}
          </div>
        </SettingsCard>

        {session && (
          <SettingsCard
            title="Public profile"
            description="Scores only — resume and transcripts stay private."
          >
            {!profileLoaded ? (
              <div className="w-5 h-5 border-2 border-white/20 border-t-white/70 rounded-full animate-spin" />
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-white text-sm font-medium">Show on leaderboard</div>
                    <div className="text-white/40 text-xs mt-0.5">
                      Appear on{" "}
                      <Link href="/leaderboard" className="underline hover:text-white">
                        the public leaderboard
                      </Link>
                    </div>
                  </div>
                  <button
                    onClick={() => setIsPublic((v) => !v)}
                    className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${
                      isPublic ? "bg-emerald-400" : "bg-white/15"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                        isPublic ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-white/70 text-xs font-medium">
                    Username <span className="text-white/30">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) =>
                      setUsername(
                        e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 24)
                      )
                    }
                    placeholder="e.g. vishupratap"
                    className={field}
                  />
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={saveProfile}
                    disabled={profileSaving}
                    className="px-5 py-2.5 bg-white rounded-xl text-[#0C0B0A] text-sm font-semibold hover:bg-white/90 transition-colors disabled:opacity-50"
                  >
                    {profileSaving ? "Saving…" : "Save"}
                  </button>
                  {profileMsg && (
                    <span
                      className={`text-sm ${
                        profileMsg.type === "ok" ? "text-emerald-300" : "text-red-400"
                      }`}
                    >
                      {profileMsg.text}
                    </span>
                  )}
                </div>

                {isPublic && (
                  <Link
                    href={`/u/${session?.user?.id}`}
                    target="_blank"
                    className="text-white/45 text-xs underline hover:text-white"
                  >
                    Open public profile →
                  </Link>
                )}
              </div>
            )}
          </SettingsCard>
        )}

        <p className="text-white/25 text-xs text-center leading-relaxed pt-2">
          Groq and Gemini have free tiers. Deepgram offers free credits.
          <br />
          Your keys never leave your browser.
        </p>
      </div>
    </AppShell>
  )
}

function SettingsCard({
  title,
  description,
  docsHref,
  docsLabel,
  children,
}: {
  title: string
  description: string
  docsHref?: string
  docsLabel?: string
  children: React.ReactNode
}) {
  return (
    <Surface className="p-5 sm:p-6 flex flex-col gap-5">
      <div>
        <div className="text-white text-base font-semibold mb-1">{title}</div>
        <div className="text-white/45 text-sm leading-relaxed">{description}</div>
        {docsHref && (
          <a
            href={docsHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-300/80 text-xs font-medium mt-2 inline-block hover:text-emerald-300 transition-colors"
          >
            {docsLabel}
          </a>
        )}
      </div>
      {children}
    </Surface>
  )
}

function StatusDot({ status }: { status: "valid" | "invalid" | "pending" }) {
  if (status === "pending")
    return (
      <div className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" />
    )
  if (status === "valid")
    return (
      <div className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center">
        <svg width="8" height="6" viewBox="0 0 8 6" fill="none">
          <path
            d="M1 3l2 2 4-4"
            stroke="white"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    )
  return (
    <div className="w-4 h-4 rounded-full bg-red-500 flex items-center justify-center">
      <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
        <path d="M1 1l6 6M7 1L1 7" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </div>
  )
}
