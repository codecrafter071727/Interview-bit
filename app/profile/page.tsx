"use client"

import { useEffect, useState, useCallback, useMemo } from "react"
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

function scoreTone(s: number | null) {
  if (s == null) return "text-white/40"
  if (s >= 80) return "text-emerald-300"
  if (s >= 60) return "text-amber-300"
  return "text-red-300"
}

function hireTone(rec: string | null) {
  if (rec === "Strong Hire") return "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
  if (rec === "Hire") return "border-sky-400/30 bg-sky-400/10 text-sky-300"
  if (rec === "No Hire") return "border-red-400/30 bg-red-400/10 text-red-300"
  return "border-white/10 bg-white/5 text-white/45"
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

  const hireTotal = useMemo(() => {
    if (!analytics) return 0
    return (analytics.strongHires ?? 0) + (analytics.hires ?? 0) + (analytics.noHires ?? 0)
  }, [analytics])

  const recent = data?.interviews?.slice(0, 8) ?? []
  const firstName = (session?.user?.name || "there").split(" ")[0]

  return (
    <AppShell maxWidth="max-w-6xl">
      <PageHeader
        eyebrow="Workspace"
        title={`${firstName}'s profile`}
        description="Your interview history, resume snapshot, and hiring signal at a glance."
        action={
          <div className="flex items-center gap-2">
            {isPublic ? (
              <button
                type="button"
                onClick={handleShare}
                className="h-10 px-4 rounded-full border border-white/15 text-white/60 text-sm font-medium hover:text-white hover:border-white/30 transition-colors"
              >
                {copied ? "Link copied" : "Share profile"}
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
              New interview
            </Link>
          </div>
        }
      />

      {loading && (
        <div className="text-white/40 text-sm flex items-center gap-2 py-16 justify-center">
          <span className="w-4 h-4 border-2 border-white/20 border-t-emerald-400 rounded-full animate-spin" />
          Loading your workspace…
        </div>
      )}
      {error && (
        <div className="mb-6 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-red-300 text-sm">
          {error}
        </div>
      )}

      {data && (
        <div className="flex flex-col gap-8">
          {/* Hero identity */}
          <Surface className="relative overflow-hidden p-6 sm:p-8">
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse 70% 80% at 0% 0%, rgba(52,211,153,0.14), transparent 55%), radial-gradient(ellipse 50% 60% at 100% 100%, rgba(255,255,255,0.04), transparent 50%)",
              }}
            />
            <div className="relative flex flex-col lg:flex-row lg:items-center gap-8">
              <div className="flex items-center gap-5 min-w-0 flex-1">
                {session?.user?.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={session.user.image}
                    alt=""
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-[1.35rem] ring-1 ring-white/20 object-cover shadow-[0_20px_50px_rgba(0,0,0,0.45)]"
                  />
                ) : (
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-[1.35rem] bg-gradient-to-br from-white/15 to-white/5 flex items-center justify-center text-2xl font-semibold ring-1 ring-white/15">
                    {(session?.user?.name || "?").slice(0, 1)}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xl sm:text-2xl font-semibold text-white tracking-tight truncate">
                    {session?.user?.name || "Candidate"}
                  </div>
                  <div className="text-white/40 text-sm mt-1 truncate">{session?.user?.email}</div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {isPublic ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-emerald-400/25 bg-emerald-400/10 text-[11px] text-emerald-300">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        Public on leaderboard
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-white/10 bg-white/5 text-[11px] text-white/40">
                        Private account
                      </span>
                    )}
                    {resume?.skills?.[0] && (
                      <span className="px-2.5 py-1 rounded-full border border-white/10 bg-white/5 text-[11px] text-white/45">
                        {resume.skills.slice(0, 3).join(" · ")}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 w-full lg:w-auto lg:min-w-[320px]">
                <HeroMetric
                  label="Avg"
                  value={analytics?.avgScore != null ? String(analytics.avgScore) : "—"}
                  tone={scoreTone(analytics?.avgScore ?? null)}
                />
                <HeroMetric
                  label="Best"
                  value={analytics?.bestScore != null ? String(analytics.bestScore) : "—"}
                  tone="text-emerald-300"
                />
                <HeroMetric
                  label="Streak"
                  value={analytics?.currentStreak ? `${analytics.currentStreak}d` : "0"}
                  sub={analytics?.longestStreak ? `best ${analytics.longestStreak}d` : undefined}
                />
              </div>
            </div>
          </Surface>

          {/* Stats + hire funnel */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatCard label="Interviews" value={String(analytics?.totalInterviews ?? 0)} />
              <StatCard
                label="Avg score"
                value={analytics?.avgScore != null ? String(analytics.avgScore) : "—"}
                tone={scoreTone(analytics?.avgScore ?? null)}
              />
              <StatCard
                label="Best score"
                value={analytics?.bestScore != null ? String(analytics.bestScore) : "—"}
                tone="text-emerald-300"
              />
              <StatCard
                label="Completed"
                value={String(data.interviews.length)}
                sub="saved reports"
              />
            </div>

            <Surface className="p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Hiring signal</h2>
                <Link href="/analytics" className="text-[11px] text-white/35 hover:text-white transition-colors">
                  Analytics →
                </Link>
              </div>
              {hireTotal === 0 ? (
                <p className="text-white/35 text-sm leading-relaxed">
                  Complete interviews to build your Strong Hire / Hire / No Hire distribution.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  <FunnelRow
                    label="Strong Hire"
                    count={analytics?.strongHires ?? 0}
                    total={hireTotal}
                    color="bg-emerald-400"
                  />
                  <FunnelRow
                    label="Hire"
                    count={analytics?.hires ?? 0}
                    total={hireTotal}
                    color="bg-sky-400"
                  />
                  <FunnelRow
                    label="No Hire"
                    count={analytics?.noHires ?? 0}
                    total={hireTotal}
                    color="bg-red-400"
                  />
                </div>
              )}
            </Surface>
          </div>

          {/* Resume + recent */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            <Surface className="lg:col-span-2 p-5 sm:p-6 flex flex-col gap-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-white">Resume snapshot</h2>
                <span className="text-[10px] uppercase tracking-[0.14em] text-white/30">Latest</span>
              </div>
              {!resume ? (
                <div className="flex-1 flex flex-col justify-center py-6">
                  <p className="text-white/40 text-sm leading-relaxed mb-4">
                    No resume saved yet. Finish an interview while signed in to keep a profile
                    snapshot here.
                  </p>
                  <Link
                    href="/setup"
                    className="inline-flex h-9 px-4 rounded-full border border-white/15 text-white/70 text-xs font-medium hover:text-white hover:border-white/30 self-start"
                  >
                    Start with a resume →
                  </Link>
                </div>
              ) : (
                <div className="flex flex-col gap-5">
                  <div>
                    <div className="text-lg font-medium text-white">{resume.name}</div>
                    {resume.email && (
                      <div className="text-white/40 text-xs mt-0.5">{resume.email}</div>
                    )}
                  </div>
                  {resume.skills?.length > 0 && (
                    <div>
                      <SectionLabel>Skills</SectionLabel>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {resume.skills.slice(0, 18).map((s) => (
                          <span
                            key={s}
                            className="px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.04] text-white/55 text-xs"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {resume.experience?.length > 0 && (
                    <div>
                      <SectionLabel>Experience</SectionLabel>
                      <div className="mt-2 flex flex-col gap-2.5">
                        {resume.experience.slice(0, 3).map((e, i) => (
                          <div key={i} className="rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2.5">
                            <div className="text-sm text-white font-medium">{e.role}</div>
                            <div className="text-xs text-white/40 mt-0.5">
                              {e.company}
                              <span className="text-white/25"> · {e.duration}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {resume.projects?.length > 0 && (
                    <div>
                      <SectionLabel>Projects</SectionLabel>
                      <div className="mt-2 flex flex-col gap-2">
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

            <section className="lg:col-span-3 flex flex-col gap-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-white/35">
                  Interview history
                </h2>
                <span className="text-[11px] text-white/30">{data.interviews.length} saved</span>
              </div>

              {data.interviews.length === 0 ? (
                <Surface className="p-10 text-center flex-1 flex flex-col items-center justify-center">
                  <div className="w-12 h-12 rounded-2xl border border-white/10 bg-white/5 flex items-center justify-center mb-4">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="text-white/40">
                      <path
                        d="M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6L12 3z"
                        fill="currentColor"
                      />
                    </svg>
                  </div>
                  <p className="text-white/40 text-sm mb-4 max-w-sm leading-relaxed">
                    No completed interviews yet. Reports save after the session so the live room
                    stays fast.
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
                  {recent.map((row, idx) => (
                    <Link
                      key={row.id}
                      href={`/report/${row.id}`}
                      className="group relative rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 sm:px-5 py-4 flex items-center gap-4 hover:border-white/20 hover:bg-white/[0.055] transition-all"
                    >
                      <div className="hidden sm:flex flex-col items-center gap-1 w-10 shrink-0">
                        <span className={`text-lg font-semibold tabular-nums ${scoreTone(row.overallScore)}`}>
                          {row.overallScore != null ? row.overallScore : "—"}
                        </span>
                        <span className="text-[9px] uppercase tracking-wider text-white/25">score</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-white text-sm font-medium truncate group-hover:text-emerald-100 transition-colors">
                          {row.targetRole}
                          {row.targetCompany ? ` · ${row.targetCompany}` : ""}
                        </div>
                        <div className="text-white/35 text-xs mt-1 flex flex-wrap gap-x-2 gap-y-1">
                          <span>{row.interviewType}</span>
                          <span className="text-white/20">·</span>
                          <span>{row.difficulty}</span>
                          <span className="text-white/20">·</span>
                          <span>
                            {new Date(row.createdAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {row.hiringRecommendation && (
                          <span
                            className={`hidden md:inline text-[11px] px-2.5 py-1 rounded-full border ${hireTone(row.hiringRecommendation)}`}
                          >
                            {row.hiringRecommendation}
                          </span>
                        )}
                        <span className={`sm:hidden text-base font-semibold tabular-nums ${scoreTone(row.overallScore)}`}>
                          {row.overallScore != null ? row.overallScore : "—"}
                        </span>
                        <span className="text-white/25 group-hover:text-white/50 transition-colors text-sm">→</span>
                      </div>
                      {idx === 0 && (
                        <span className="absolute -top-2 left-4 px-2 py-0.5 rounded-full bg-[#0C0B0A] border border-white/15 text-[9px] uppercase tracking-wider text-white/45">
                          Latest
                        </span>
                      )}
                    </Link>
                  ))}
                  {data.interviews.length > recent.length && (
                    <p className="text-center text-[11px] text-white/30 pt-2">
                      Showing latest {recent.length} of {data.interviews.length}
                    </p>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </AppShell>
  )
}

function HeroMetric({
  label,
  value,
  tone,
  sub,
}: {
  label: string
  value: string
  tone?: string
  sub?: string
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/25 px-3 py-3 text-center">
      <div className="text-[10px] uppercase tracking-[0.14em] text-white/35">{label}</div>
      <div className={`text-xl sm:text-2xl font-semibold tabular-nums mt-1 ${tone ?? "text-white"}`}>
        {value}
      </div>
      {sub && <div className="text-[10px] text-white/30 mt-0.5">{sub}</div>}
    </div>
  )
}

function StatCard({
  label,
  value,
  tone,
  sub,
}: {
  label: string
  value: string
  tone?: string
  sub?: string
}) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-4">
      <div className="text-[10px] uppercase tracking-[0.14em] text-white/35 mb-1.5">{label}</div>
      <div className={`text-2xl font-semibold tabular-nums ${tone ?? "text-white"}`}>{value}</div>
      {sub && <div className="text-white/30 text-[11px] mt-0.5">{sub}</div>}
    </div>
  )
}

function FunnelRow({
  label,
  count,
  total,
  color,
}: {
  label: string
  count: number
  total: number
  color: string
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1.5">
        <span className="text-white/55">{label}</span>
        <span className="text-white/40 tabular-nums">
          {count} · {pct}%
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-white/8 overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[10px] uppercase tracking-[0.16em] text-white/30">{children}</div>
  )
}
