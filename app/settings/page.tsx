"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { useSession } from "next-auth/react"
import {
  useSettingsStore,
  getEnvGroqKeys,
  getEnvGeminiKeys,
  getMasterVoiceKey,
  type AiKeyMode,
} from "../../lib/store"
import AppShell, { PageHeader, Surface } from "../../components/app-shell"

export default function SettingsPage() {
  const { data: session } = useSession()
  const {
    aiKeyMode,
    voiceKeyMode,
    customGroqKeys,
    customGeminiKeys,
    inputMode,
    setAiKeyMode,
    setVoiceKeyMode,
    setCustomGroqKeys,
    setCustomGeminiKeys,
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

  const masterAiReady = getEnvGroqKeys().length > 0 || getEnvGeminiKeys().length > 0
  const masterVoiceReady = Boolean(getMasterVoiceKey())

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
    const next = [...customGroqKeys]
    next[i] = val
    setCustomGroqKeys(next)
  }

  const updateGeminiKey = (i: number, val: string) => {
    const next = [...(customGeminiKeys.length ? customGeminiKeys : [""])]
    next[i] = val
    setCustomGeminiKeys(next)
  }

  const addGroqKey = () => setCustomGroqKeys([...customGroqKeys, ""])
  const addGeminiKey = () =>
    setCustomGeminiKeys([...(customGeminiKeys.length ? customGeminiKeys : [""]), ""])

  const removeGroqKey = (i: number) => {
    const next = customGroqKeys.filter((_, idx) => idx !== i)
    setCustomGroqKeys(next.length ? next : [""])
  }

  const removeGeminiKey = (i: number) => {
    const next = (customGeminiKeys.length ? customGeminiKeys : [""]).filter((_, idx) => idx !== i)
    setCustomGeminiKeys(next.length ? next : [""])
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

  const validateGeminiKey = async (key: string, id: string) => {
    if (!key.trim()) return
    setValidating(id)
    setValidationResults((prev) => ({ ...prev, [id]: "pending" }))
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: "Hi" }] }],
          generationConfig: { maxOutputTokens: 5 },
        }),
      })
      setValidationResults((prev) => ({ ...prev, [id]: res.ok ? "valid" : "invalid" }))
    } catch {
      setValidationResults((prev) => ({ ...prev, [id]: "invalid" }))
    } finally {
      setValidating(null)
    }
  }

  const field =
    "w-full px-4 py-2.5 rounded-xl border border-white/12 bg-white/5 text-white text-sm placeholder-white/25 focus:outline-none focus:border-white/35"

  const selectAiMode = (mode: AiKeyMode) => {
    if (mode === "master" && !masterAiReady) return
    setAiKeyMode(mode)
  }

  return (
    <AppShell maxWidth="max-w-2xl">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Choose Vishu's master keys or bring your own. Custom keys stay in your browser only."
      />

      <div className="flex flex-col gap-5">
        {/* ── AI keys ── */}
        <SettingsCard
          title="AI keys"
          description="Powers interview planning, follow-ups, and scoring. Pick one mode."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <ModeCard
              selected={aiKeyMode === "master"}
              disabled={!masterAiReady}
              title="Use Vishu's master keys"
              subtitle={
                masterAiReady
                  ? "Ready to go. No setup required."
                  : "Master keys aren't available on this deploy."
              }
              onClick={() => selectAiMode("master")}
            />
            <ModeCard
              selected={aiKeyMode === "custom"}
              title="Bring your own keys"
              subtitle="Add multiple Groq and Gemini keys. We rotate them for you."
              onClick={() => selectAiMode("custom")}
            />
          </div>

          {aiKeyMode === "master" && (
            <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-4 py-3 text-[13px] text-emerald-100/80 leading-relaxed">
              Using Vishu&apos;s master AI keys. Interviews run without you pasting anything.
            </div>
          )}

          {aiKeyMode === "custom" && (
            <div className="flex flex-col gap-6 pt-1">
              <div className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <div className="text-white text-sm font-medium">Groq keys</div>
                    <div className="text-white/40 text-xs mt-0.5">
                      Primary model. Add several to rotate through rate limits.
                    </div>
                  </div>
                  <a
                    href="https://console.groq.com/keys"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-300/80 text-xs font-medium hover:text-emerald-300 shrink-0"
                  >
                    Get keys →
                  </a>
                </div>
                {(customGroqKeys.length ? customGroqKeys : [""]).map((key, i) => {
                  const id = `groq-${i}`
                  return (
                    <div key={id} className="flex gap-2">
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
                        type="button"
                        onClick={() => validateGroqKey(key, id)}
                        disabled={!key.trim() || validating === id}
                        className="px-3 py-2 border border-white/15 rounded-xl text-white/50 text-xs font-medium hover:border-white/35 hover:text-white transition-colors disabled:opacity-40"
                      >
                        {validating === id ? "…" : "Test"}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeGroqKey(i)}
                        className="p-2 text-white/30 hover:text-red-400 transition-colors"
                        aria-label="Remove Groq key"
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  )
                })}
                <button
                  type="button"
                  onClick={addGroqKey}
                  className="flex items-center gap-1.5 text-white/45 text-xs font-medium hover:text-white transition-colors self-start"
                >
                  <PlusIcon /> Add another Groq key
                </button>
              </div>

              <div className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <div className="text-white text-sm font-medium">Gemini keys</div>
                    <div className="text-white/40 text-xs mt-0.5">
                      Fallback when Groq is busy. Multiple keys supported.
                    </div>
                  </div>
                  <a
                    href="https://aistudio.google.com/app/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-300/80 text-xs font-medium hover:text-emerald-300 shrink-0"
                  >
                    Get keys →
                  </a>
                </div>
                {(customGeminiKeys.length ? customGeminiKeys : [""]).map((key, i) => {
                  const id = `gemini-${i}`
                  return (
                    <div key={id} className="flex gap-2">
                      <div className="flex-1 relative">
                        <input
                          type="password"
                          value={key}
                          onChange={(e) => updateGeminiKey(i, e.target.value)}
                          placeholder="AIza..."
                          className={`${field} pr-10`}
                        />
                        {validationResults[id] && (
                          <div className="absolute right-3 top-1/2 -translate-y-1/2">
                            <StatusDot status={validationResults[id]} />
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => validateGeminiKey(key, id)}
                        disabled={!key.trim() || validating === id}
                        className="px-3 py-2 border border-white/15 rounded-xl text-white/50 text-xs font-medium hover:border-white/35 hover:text-white transition-colors disabled:opacity-40"
                      >
                        {validating === id ? "…" : "Test"}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeGeminiKey(i)}
                        className="p-2 text-white/30 hover:text-red-400 transition-colors"
                        aria-label="Remove Gemini key"
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  )
                })}
                <button
                  type="button"
                  onClick={addGeminiKey}
                  className="flex items-center gap-1.5 text-white/45 text-xs font-medium hover:text-white transition-colors self-start"
                >
                  <PlusIcon /> Add another Gemini key
                </button>
              </div>
            </div>
          )}
        </SettingsCard>

        {/* ── Voice ── */}
        <SettingsCard
          title="Voice (TTS & STT)"
          description="Speech for the interviewer and live captions for you. Master keys only."
        >
          <ModeCard
            selected={voiceKeyMode === "master"}
            disabled={!masterVoiceReady}
            title="Use Vishu's master TTS & STT keys"
            subtitle={
              masterVoiceReady
                ? "Selected. Voice interviews and captions are ready."
                : "Master voice keys aren't available on this deploy. Use text mode."
            }
            onClick={() => masterVoiceReady && setVoiceKeyMode("master")}
          />
          {voiceKeyMode === "master" && masterVoiceReady && (
            <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-4 py-3 text-[13px] text-emerald-100/80 leading-relaxed">
              Using Vishu&apos;s master voice keys for speech-to-text and text-to-speech.
            </div>
          )}
        </SettingsCard>

        <SettingsCard title="Default input mode" description="You can still switch voice/text during an interview.">
          <div className="flex gap-3">
            {(["voice", "text"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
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
            description="Scores only. Resume and transcripts stay private."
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
                    type="button"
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
                    type="button"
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
          Custom AI keys never leave your browser.
          <br />
          Voice always uses Vishu&apos;s master TTS &amp; STT.
        </p>
      </div>
    </AppShell>
  )
}

function ModeCard({
  selected,
  disabled,
  title,
  subtitle,
  onClick,
}: {
  selected: boolean
  disabled?: boolean
  title: string
  subtitle: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`text-left rounded-2xl border px-4 py-4 transition-all ${
        selected
          ? "border-emerald-400/50 bg-emerald-400/10 shadow-[0_0_0_1px_rgba(52,211,153,0.15)]"
          : "border-white/10 bg-white/[0.02] hover:border-white/25"
      } ${disabled ? "opacity-40 cursor-not-allowed" : ""}`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
            selected ? "border-emerald-400 bg-emerald-400" : "border-white/25"
          }`}
        >
          {selected && <span className="h-1.5 w-1.5 rounded-full bg-[#0C0B0A]" />}
        </span>
        <div>
          <div className="text-sm font-semibold text-white">{title}</div>
          <div className="text-xs text-white/45 mt-1 leading-relaxed">{subtitle}</div>
        </div>
      </div>
    </button>
  )
}

function SettingsCard({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <Surface className="p-5 sm:p-6 flex flex-col gap-5">
      <div>
        <div className="text-white text-base font-semibold mb-1">{title}</div>
        <div className="text-white/45 text-sm leading-relaxed">{description}</div>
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

function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M18 6L6 18M6 6l12 12"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}
