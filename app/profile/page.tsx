"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import AppShell, { PageHeader, Surface } from "../../components/app-shell"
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
    bestScore: number | null
    strongHires: number
    hires: number
    noHires: number
    currentStreak: number
    longestStreak: number
  }
  latestResume: ParsedResume | null
  user: {
    id: string
    name?: string | null
    email?: string | null
    image?: string | null
    isPublic?: boolean
  }
}

export default function ProfilePage() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [data, setData] = useState<ProfilePayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [isPublic, setIsPublic] = useState(false)
  const [copied, setCopied] = useState(false)

  const loadMe = useCallback(async () => {
    try {
      const res = await fetch("/api/me")
      if (res.ok) {
        const me = await res.json()
        setIsPublic(me.isPublic ?? false)
      }
    } catch {
      // ignore
    }
  }, [])

  const handleShare = async () => {
    if (!session?.user?.id) return
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/u/${session.user.id}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login?callbackUrl=/profile")
      return
    }
    if (status !== "authenticated") return

    loadMe()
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
  }, [status, router, loadMe])

  const resume = data?.latestResume
  const analytics = data?.analytics

  return (
    <AppShell>
      <PageHeader
        eyebrow="Workspace"
        title={session?.user?.name || "Your profile"}
        description={session?.user?.email || "Track interviews, scores, and your saved resume."}
        action={
          <div className="flex items-center gap-2">
            {isPublic ? (
              <button
                onClick={handleShare}
                className="h-10 px-4 rounded-full border border-white/15 text-white/60 text-sm font-medium hover:text-white hover:border-white/30 transition-colors"
              >
                {copied ? "Copied link" : "Share profile"}
              </button>
            ) : (
              <Link
                href="/settings"
                className="h-10 px-4 rounded-full border border-dashed border-white/20 text-white/40 text-sm font-medium hover:text-white/70 transition-colors inline-flex items-center"
              >
                Make public
              </Link>
            )}
            <Link
              href="/setup"
              className="h-10 px-5 rounded-full bg-white text-[#0C0B0A] text-sm font-semibold hover:bg-white/90 transition-colors inline-flex items-center"
            >
              Start interview
            </Link>
          </div>
        }
      />

      {/* Identity strip */}
      <div className="flex items-center gap-4 mb-8">
        {session?.user?.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={session.user.image}
            alt=""
            className="w-14 h-14 rounded-2xl ring-1 ring-white/15 object-cover"
          />
        ) : (
          <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center text-lg font-semibold">
            {(session?.user?.name || "?").slice(0, 1)}
          </div>
        )}
        <div className="text-sm text-white/40">
          {isPublic ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-300/80">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Public profile on
            </span>
          ) : (
            <span>Private account</span>
          )}
        </div>
      </div>

      {loading && (
        <div className="text-white/40 text-sm flex items-center gap-2">
          <span className="w-4 h-4 border-2 border-white/20 border-t-white/70 rounded-full animate-spin" />
          Loading your history…
        </div>
      )}
      {error && (
        <div className="mb-6 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-red-300 text-sm">
          {error}
        </div>
      )}

      {data && (
        <div className="flex flex-col gap-8">
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-white/35">
                Overview
              </h2>
              <Link
                href="/analytics"
                className="text-xs text-white/40 hover:text-white transition-colors"
              >
                Deep analytics →
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <Stat label="Interviews" value={String(analytics?.totalInterviews ?? 0)} />
              <Stat
                label="Avg score"
                value={analytics?.avgScore != null ? String(analytics.avgScore) : "—"}
              />
              <Stat
                label="Best score"
                value={analytics?.bestScore != null ? String(analytics.bestScore) : "—"}
                accent
              />
              <Stat label="Strong hire" value={String(analytics?.strongHires ?? 0)} />
              <Stat
                label="Hire / No hire"
                value={`${analytics?.hires ?? 0} / ${analytics?.noHires ?? 0}`}
              />
              <Stat
                label="Streak"
                value={analytics?.currentStreak ? `${analytics.currentStreak}d` : "—"}
                sub={analytics?.longestStreak ? `Best ${analytics.longestStreak}d` : undefined}
              />
            </div>
          </section>

          <Surface className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-sm font-semibold text-white">Latest resume</h2>
              <span className="text-[11px] text-white/30">From last completed interview</span>
            </div>
            {!resume ? (
              <p className="text-white/40 text-sm leading-relaxed">
                No resume saved yet. Complete an interview while signed in to store a profile
                snapshot.
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                <div>
                  <div className="text-lg font-medium text-white">{resume.name}</div>
                  {resume.email && (
                    <div className="text-white/40 text-xs mt-0.5">{resume.email}</div>
                  )}
                </div>
                {resume.skills?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {resume.skills.slice(0, 16).map((s) => (
                      <span
                        key={s}
                        className="px-2.5 py-1 rounded-lg border border-white/10 bg-white/5 text-white/55 text-xs"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                )}
                {resume.experience?.length > 0 && (
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.16em] text-white/30 mb-2">
                      Experience
                    </div>
                    <div className="flex flex-col gap-2">
                      {resume.experience.slice(0, 3).map((e, i) => (
                        <div key={i} className="text-sm text-white/55">
                          <span className="text-white font-medium">{e.role}</span>
                          <span className="text-white/30"> · </span>
                          {e.company}
                          <span className="text-white/30"> ({e.duration})</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {resume.projects?.length > 0 && (
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.16em] text-white/30 mb-2">
                      Projects
                    </div>
                    <div className="flex flex-col gap-2">
                      {resume.projects.slice(0, 3).map((p, i) => (
                        <div key={i} className="text-sm text-white/55">
                          <span className="text-white font-medium">{p.name}</span>
                          {p.tech?.length ? (
                            <span className="text-white/30"> · {p.tech.slice(0, 4).join(", ")}</span>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </Surface>

          <section>
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-white/35 mb-3">
              Interview history
            </h2>
            {data.interviews.length === 0 ? (
              <Surface className="p-10 text-center">
                <p className="text-white/40 text-sm mb-4">
                  No completed interviews yet. We only save after the report so the live room stays
                  fast.
                </p>
                <Link
                  href="/setup"
                  className="inline-flex h-10 px-5 rounded-full bg-white text-[#0C0B0A] text-sm font-semibold"
                >
                  Run your first interview
                </Link>
              </Surface>
            ) : (
              <div className="flex flex-col gap-2">
                {data.interviews.map((row) => (
                  <Link
                    key={row.id}
                    href={`/report/${row.id}`}
                    className="group rounded-2xl border border-white/[0.08] bg-white/[0.03] px-5 py-4 flex items-center justify-between gap-4 hover:border-white/20 hover:bg-white/[0.05] transition-all"
                  >
                    <div className="min-w-0">
                      <div className="text-white text-sm font-medium truncate group-hover:text-emerald-100 transition-colors">
                        {row.targetRole}
                        {row.targetCompany ? ` · ${row.targetCompany}` : ""}
                      </div>
                      <div className="text-white/35 text-xs mt-1">
                        {row.interviewType} · {row.difficulty} ·{" "}
                        {new Date(row.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {row.hiringRecommendation && (
                        <span className="hidden sm:inline text-[11px] text-white/45 border border-white/10 px-2.5 py-1 rounded-full">
                          {row.hiringRecommendation}
                        </span>
                      )}
                      <span className="text-white text-base font-semibold tabular-nums min-w-[2.5rem] text-right">
                        {row.overallScore != null ? row.overallScore : "—"}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  )
}

function Stat({
  label,
  value,
  sub,
  accent,
}: {
  label: string
  value: string
  sub?: string
  accent?: boolean
}) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-4">
      <div className="text-[10px] uppercase tracking-[0.14em] text-white/35 mb-1.5">{label}</div>
      <div
        className={`text-xl font-semibold tabular-nums ${
          accent ? "text-emerald-300" : "text-white"
        }`}
      >
        {value}
      </div>
      {sub && <div className="text-white/30 text-[11px] mt-0.5">{sub}</div>}
    </div>
  )
}
