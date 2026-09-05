"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import AuthButton from "../../components/auth-button"
import type { ParsedResume } from "../../lib/store"

type InterviewRow = {
  id: string
  targetRole: string
  targetCompany: string | null
  interviewType: string
  difficulty: string
  status: string
  overallScore: number | null
  hiringRecommendation: string | null
  createdAt: string
}

type ProfilePayload = {
  interviews: InterviewRow[]
  analytics: {
    totalInterviews: number
    avgScore: number | null
    strongHires: number
    hires: number
    noHires: number
  }
  latestResume: ParsedResume | null
  user: {
    id: string
    name?: string | null
    email?: string | null
    image?: string | null
  }
}

export default function ProfilePage() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [data, setData] = useState<ProfilePayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login?callbackUrl=/profile")
      return
    }
    if (status !== "authenticated") return

    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        const res = await fetch("/api/interviews")
        const json = await res.json()
        if (!res.ok) throw new Error(json?.error || "Failed to load profile")
        if (!cancelled) setData(json as ProfilePayload)
      } catch (err) {
        if (!cancelled) setError((err as Error).message)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [status, router])

  const resume = data?.latestResume
  const analytics = data?.analytics

  return (
    <div className="w-full min-h-screen bg-[#F7F5F3] flex flex-col relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          background:
            "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(55,50,47,0.08), transparent 55%)",
        }}
      />

      <div className="relative z-10 w-full flex justify-center py-4 px-6 border-b border-[rgba(55,50,47,0.1)] bg-[#F7F5F3]/80 backdrop-blur-sm">
        <div className="w-full max-w-[960px] flex items-center justify-between">
          <Link href="/" className="text-[#37322F] text-lg font-medium tracking-tight">
            InterviewAI
          </Link>
          <div className="flex items-center gap-4">
            <Link href="/setup" className="text-sm text-[#605A57] hover:text-[#37322F]">
              New interview
            </Link>
            <AuthButton />
          </div>
        </div>
      </div>

      <div className="relative z-10 flex-1 py-10 px-4">
        <div className="w-full max-w-[960px] mx-auto flex flex-col gap-8">
          <header className="flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
            <div className="flex items-center gap-4">
              {session?.user?.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={session.user.image}
                  alt=""
                  className="w-14 h-14 rounded-2xl border border-[rgba(55,50,47,0.12)]"
                />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-[#37322F] text-white flex items-center justify-center text-lg font-medium">
                  {(session?.user?.name || "?").slice(0, 1)}
                </div>
              )}
              <div>
                <div className="text-[11px] uppercase tracking-[0.14em] text-[#8A827C] mb-1">Profile</div>
                <h1 className="text-[#37322F] text-2xl font-semibold tracking-tight">
                  {session?.user?.name || "Your account"}
                </h1>
                <p className="text-[#8A827C] text-sm">{session?.user?.email}</p>
              </div>
            </div>
            <Link
              href="/setup"
              className="h-11 px-5 bg-[#37322F] rounded-2xl text-white text-sm font-medium inline-flex items-center justify-center hover:bg-[#2A2520] transition-colors"
            >
              Start interview →
            </Link>
          </header>

          {loading && <p className="text-[#8A827C] text-sm">Loading your history…</p>}
          {error && (
            <p className="text-red-600 text-sm bg-red-50 border border-red-200 rounded-xl px-4 py-3">{error}</p>
          )}

          {data && (
            <>
              {/* Analytics */}
              <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Stat label="Interviews" value={String(analytics?.totalInterviews ?? 0)} />
                <Stat
                  label="Avg score"
                  value={analytics?.avgScore != null ? String(analytics.avgScore) : "—"}
                />
                <Stat label="Strong hire" value={String(analytics?.strongHires ?? 0)} />
                <Stat label="Hire / No hire" value={`${analytics?.hires ?? 0} / ${analytics?.noHires ?? 0}`} />
              </section>

              {/* Latest parsed resume */}
              <section className="rounded-2xl border border-[rgba(55,50,47,0.1)] bg-white/90 p-5 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[#37322F] text-sm font-semibold">Latest parsed resume</h2>
                  <span className="text-[11px] text-[#8A827C]">Saved with your last completed interview</span>
                </div>
                {!resume ? (
                  <p className="text-[#8A827C] text-sm">
                    No resume saved yet. Complete an interview while signed in to store your profile snapshot.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="text-[#37322F] text-base font-medium">{resume.name}</div>
                    {resume.email && <div className="text-[#8A827C] text-xs">{resume.email}</div>}
                    {resume.skills?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {resume.skills.slice(0, 16).map((s) => (
                          <span
                            key={s}
                            className="px-2 py-0.5 border border-[rgba(55,50,47,0.12)] bg-[#F7F5F3] text-[#605A57] text-xs"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    )}
                    {resume.experience?.length > 0 && (
                      <div className="flex flex-col gap-2 mt-1">
                        <div className="text-[11px] uppercase tracking-wider text-[#8A827C]">Experience</div>
                        {resume.experience.slice(0, 3).map((e, i) => (
                          <div key={i} className="text-sm text-[#605A57]">
                            <span className="text-[#37322F] font-medium">{e.role}</span> · {e.company}{" "}
                            <span className="text-[#8A827C]">({e.duration})</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {resume.projects?.length > 0 && (
                      <div className="flex flex-col gap-2 mt-1">
                        <div className="text-[11px] uppercase tracking-wider text-[#8A827C]">Projects</div>
                        {resume.projects.slice(0, 3).map((p, i) => (
                          <div key={i} className="text-sm text-[#605A57]">
                            <span className="text-[#37322F] font-medium">{p.name}</span>
                            {p.tech?.length ? ` · ${p.tech.slice(0, 4).join(", ")}` : ""}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Interview history */}
              <section className="flex flex-col gap-3">
                <h2 className="text-[#37322F] text-sm font-semibold">Interview history</h2>
                {data.interviews.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[rgba(55,50,47,0.2)] p-8 text-center text-[#8A827C] text-sm">
                    No completed interviews yet. Finish one while signed in — we only save after the report so the live session stays fast.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {data.interviews.map((row) => (
                      <Link
                        key={row.id}
                        href={`/report/${row.id}`}
                        className="rounded-2xl border border-[rgba(55,50,47,0.1)] bg-white/90 px-5 py-4 flex items-center justify-between gap-4 hover:border-[rgba(55,50,47,0.28)] transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-[#37322F] text-sm font-medium truncate">
                            {row.targetRole}
                            {row.targetCompany ? ` · ${row.targetCompany}` : ""}
                          </div>
                          <div className="text-[#8A827C] text-xs mt-0.5">
                            {row.interviewType} · {row.difficulty} ·{" "}
                            {new Date(row.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 flex-shrink-0">
                          {row.hiringRecommendation && (
                            <span className="hidden sm:inline text-[11px] text-[#605A57] border border-[rgba(55,50,47,0.12)] px-2 py-0.5 rounded-lg">
                              {row.hiringRecommendation}
                            </span>
                          )}
                          <span className="text-[#37322F] text-sm font-semibold tabular-nums">
                            {row.overallScore != null ? row.overallScore : "—"}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[rgba(55,50,47,0.1)] bg-white/90 px-4 py-4">
      <div className="text-[11px] uppercase tracking-wider text-[#8A827C] mb-1">{label}</div>
      <div className="text-[#37322F] text-xl font-semibold tabular-nums">{value}</div>
    </div>
  )
}
