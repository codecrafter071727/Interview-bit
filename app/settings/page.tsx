"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { useSession } from "next-auth/react"
import { useSettingsStore } from "../../lib/store"

export default function SettingsPage() {
  const { data: session } = useSession()
  const { groqKeys, geminiKeys, deepgramKey, inputMode, setGroqKeys, setGeminiKeys, setDeepgramKey, setInputMode } = useSettingsStore()

  const [validating, setValidating] = useState<string | null>(null)
  const [validationResults, setValidationResults] = useState<Record<string, "valid" | "invalid" | "pending">>({})

  // Public profile state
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
        body: JSON.stringify({ model: "openai/gpt-oss-20b", messages: [{ role: "user", content: "Hi" }], max_tokens: 5 }),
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
      const res = await fetch("https://api.deepgram.com/v1/auth/token", {
        headers: { Authorization: `Token ${deepgramKey}` },
      })
      setValidationResults((prev) => ({ ...prev, deepgram: res.ok ? "valid" : "invalid" }))
    } catch {
      setValidationResults((prev) => ({ ...prev, deepgram: "invalid" }))
    } finally {
      setValidating(null)
    }
  }

  return (
    <div className="w-full min-h-screen bg-[#F7F5F3] flex flex-col">
      {/* Nav */}
      <div className="w-full flex justify-center py-4 px-6 border-b border-[rgba(55,50,47,0.12)] bg-white/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="w-full max-w-[1060px] flex items-center justify-between">
          <Link href="/" className="text-[#37322F] text-base font-medium font-sans">InterviewAI</Link>
          <Link href="/setup" className="px-4 py-2 bg-[#37322F] rounded-full text-white text-sm font-medium hover:bg-[#2A2520] transition-colors">
            Start Interview
          </Link>
        </div>
      </div>

      <div className="flex-1 py-12 px-4">
        <div className="w-full max-w-[640px] mx-auto flex flex-col gap-8">
          <div>
            <h1 className="text-[#37322F] text-2xl font-semibold font-sans mb-2">Settings</h1>
            <p className="text-[#605A57] text-sm font-sans leading-relaxed">
              All keys are stored only in your browser&apos;s <code className="bg-[#EAE7E4] px-1 rounded text-xs">localStorage</code>. They are never sent to any server.
            </p>
          </div>

          {/* ── Groq Keys ── */}
          <SettingsCard
            title="Groq API Keys"
            description="Used for AI question generation and answer evaluation. Multiple keys are rotated round-robin for higher throughput."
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
                        className="w-full px-4 py-2.5 rounded-xl border border-[rgba(55,50,47,0.15)] bg-[#F7F5F3] text-[#37322F] text-sm font-sans placeholder-[#C5BDB9] focus:outline-none focus:border-[#37322F] pr-10"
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
                      className="px-3 py-2 border border-[rgba(55,50,47,0.2)] rounded-xl text-[#605A57] text-xs font-medium hover:border-[#37322F] transition-colors disabled:opacity-40"
                    >
                      {validating === id ? "..." : "Test"}
                    </button>
                    <button
                      onClick={() => removeGroqKey(i)}
                      className="p-2 text-[#C5BDB9] hover:text-red-500 transition-colors"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
                    </button>
                  </div>
                )
              })}
              <button
                onClick={addGroqKey}
                className="flex items-center gap-1.5 text-[#605A57] text-xs font-medium hover:text-[#37322F] transition-colors"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
                Add another key
              </button>
            </div>
          </SettingsCard>

          {/* ── Gemini Keys ── */}
          <SettingsCard
            title="Gemini API Keys (fallback)"
            description="Used when all Groq keys are rate-limited. Gemini 3.5 Flash Lite is the fallback model."
            docsHref="https://aistudio.google.com/app/apikey"
            docsLabel="Get free Gemini key →"
          >
            <div className="flex flex-col gap-3">
              {(geminiKeys.length ? geminiKeys : [""]).map((key, i) => {
                const id = `gemini-${i}`
                return (
                  <div key={i} className="flex gap-2">
                    <div className="flex-1 relative">
                      <input
                        type="password"
                        value={key}
                        onChange={(e) => {
                          const next = [...(geminiKeys.length ? geminiKeys : [""])]
                          next[i] = e.target.value
                          setGeminiKeys(next)
                        }}
                        placeholder="AIza..."
                        className="w-full px-4 py-2.5 rounded-xl border border-[rgba(55,50,47,0.15)] bg-[#F7F5F3] text-[#37322F] text-sm font-sans placeholder-[#C5BDB9] focus:outline-none focus:border-[#37322F]"
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </SettingsCard>

          {/* ── Deepgram Key ── */}
          <SettingsCard
            title="Deepgram API Key"
            description="Powers voice-to-text (Nova-2 STT) when you speak your answers, and text-to-speech (Aura-asteria-en TTS) for the interviewer's voice. Without this key, the app falls back to browser TTS and text-only input."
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
                  className="w-full px-4 py-2.5 rounded-xl border border-[rgba(55,50,47,0.15)] bg-[#F7F5F3] text-[#37322F] text-sm font-sans placeholder-[#C5BDB9] focus:outline-none focus:border-[#37322F] pr-10"
                />
                {validationResults["deepgram"] && (
                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    <StatusDot status={validationResults["deepgram"]} />
                  </div>
                )}
              </div>
              <button
                onClick={validateDeepgramKey}
                disabled={!deepgramKey.trim() || validating === "deepgram"}
                className="px-3 py-2 border border-[rgba(55,50,47,0.2)] rounded-xl text-[#605A57] text-xs font-medium hover:border-[#37322F] transition-colors disabled:opacity-40"
              >
                {validating === "deepgram" ? "..." : "Test"}
              </button>
            </div>
          </SettingsCard>

          {/* ── Voice Preference ── */}
          <SettingsCard
            title="Default input mode"
            description="Choose whether the interview starts in voice mode (microphone) or text mode. You can toggle this during the interview too."
          >
            <div className="flex gap-3">
              {(["voice", "text"] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setInputMode(mode)}
                  className={`flex-1 py-3 rounded-xl border text-sm font-medium transition-all ${inputMode === mode ? "bg-[#37322F] text-white border-[#37322F]" : "border-[rgba(55,50,47,0.2)] text-[#605A57] hover:border-[#37322F]"}`}
                >
                  {mode === "voice" ? "🎙️ Voice (recommended)" : "⌨️ Text only"}
                </button>
              ))}
            </div>
          </SettingsCard>

          {/* ── Public Profile ── */}
          {session && (
            <SettingsCard
              title="Public Profile & Leaderboard"
              description="Opt in to make your scores visible publicly. Your resume data and interview messages are never shared — only your scores, roles, and stats."
            >
              {!profileLoaded ? (
                <div className="h-8 flex items-center">
                  <div className="w-5 h-5 border border-[rgba(55,50,47,0.3)] border-t-[#37322F] rounded-full animate-spin" />
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {/* Toggle */}
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[#37322F] text-sm font-medium">Show on leaderboard</div>
                      <div className="text-[#8A827C] text-xs mt-0.5">Appear on <Link href="/leaderboard" className="underline hover:text-[#37322F]">the public leaderboard</Link> and get a shareable profile URL</div>
                    </div>
                    <button
                      id="public-profile-toggle"
                      onClick={() => setIsPublic((v) => !v)}
                      className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${isPublic ? "bg-[#37322F]" : "bg-[rgba(55,50,47,0.15)]"}`}
                    >
                      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${isPublic ? "translate-x-5" : "translate-x-0"}`} />
                    </button>
                  </div>

                  {/* Username */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[#37322F] text-xs font-medium">Username <span className="text-[#C5BDB9]">(optional)</span></label>
                    <input
                      id="username-input"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 24))}
                      placeholder="e.g. vishupratap"
                      className="w-full px-4 py-2.5 rounded-xl border border-[rgba(55,50,47,0.15)] bg-[#F7F5F3] text-[#37322F] text-sm font-sans placeholder-[#C5BDB9] focus:outline-none focus:border-[#37322F]"
                    />
                    <div className="text-[#C5BDB9] text-[11px]">
                      3–24 chars · lowercase letters, numbers, hyphens · Profile URL:{" "}
                      <span className="font-mono">/u/{session?.user?.id?.slice(0, 8)}…</span>
                    </div>
                  </div>

                  {/* Save */}
                  <div className="flex items-center gap-3">
                    <button
                      id="save-profile-btn"
                      onClick={saveProfile}
                      disabled={profileSaving}
                      className="px-5 py-2 bg-[#37322F] rounded-xl text-white text-sm font-medium hover:bg-[#2A2520] transition-colors disabled:opacity-50"
                    >
                      {profileSaving ? "Saving…" : "Save profile settings"}
                    </button>
                    {profileMsg && (
                      <span className={`text-sm ${profileMsg.type === "ok" ? "text-green-600" : "text-red-500"}`}>{profileMsg.text}</span>
                    )}
                  </div>

                  {isPublic && (
                    <div className="flex items-center gap-2 text-[#605A57] text-xs">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
                      Public profile: <Link href={`/u/${session?.user?.id}`} target="_blank" className="underline hover:text-[#37322F] font-medium">/u/{session?.user?.id}</Link>
                    </div>
                  )}
                </div>
              )}
            </SettingsCard>
          )}

          {/* Provider note */}
          <div className="text-[#C5BDB9] text-xs font-sans leading-relaxed text-center">
            Groq and Gemini have free tiers. Deepgram offers $200 in free credits.
            <br />
            Your keys never leave your browser.
          </div>
        </div>
      </div>
    </div>
  )
}

function SettingsCard({
  title, description, docsHref, docsLabel, children,
}: {
  title: string; description: string; docsHref?: string; docsLabel?: string; children: React.ReactNode
}) {
  return (
    <div className="bg-white rounded-2xl border border-[rgba(55,50,47,0.12)] p-6 flex flex-col gap-5">
      <div>
        <div className="text-[#37322F] text-base font-semibold font-sans mb-1">{title}</div>
        <div className="text-[#605A57] text-sm font-sans leading-relaxed">{description}</div>
        {docsHref && (
          <a href={docsHref} target="_blank" rel="noopener noreferrer" className="text-[#37322F] text-xs font-medium underline mt-1.5 inline-block hover:opacity-70 transition-opacity">
            {docsLabel}
          </a>
        )}
      </div>
      {children}
    </div>
  )
}

function StatusDot({ status }: { status: "valid" | "invalid" | "pending" }) {
  if (status === "pending") return <div className="w-3 h-3 border border-[#37322F]/30 border-t-[#37322F] rounded-full animate-spin" />
  if (status === "valid") return (
    <div className="w-4 h-4 rounded-full bg-green-500 flex items-center justify-center">
      <svg width="8" height="6" viewBox="0 0 8 6" fill="none"><path d="M1 3l2 2 4-4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </div>
  )
  return (
    <div className="w-4 h-4 rounded-full bg-red-500 flex items-center justify-center">
      <svg width="8" height="8" viewBox="0 0 8 8" fill="none"><path d="M1 1l6 6M7 1L1 7" stroke="white" strokeWidth="1.5" strokeLinecap="round"/></svg>
    </div>
  )
}
