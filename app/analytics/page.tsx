"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  BarChart,
  Bar,
  Cell,
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
} from "recharts"
import AuthButton from "../../components/auth-button"

// ── Types ─────────────────────────────────────────────────────────────────────

type AnalyticsData = {
  overview: {
    totalInterviews: number
    avgScore: number | null
    bestScore: number | null
    currentStreak: number
    longestStreak: number
    lastInterviewAt: string | null
    strongHireRate: number | null
    avgDurationSeconds: number | null
    avgFollowUps: number | null
    improvementRate: number | null
  }
  scoreTrend: Array<{ date: string; score: number | null; role: string; type: string }>
  byType: Array<{ type: string; avgScore: number | null; count: number }>
  byDifficulty: Array<{ difficulty: string; avgScore: number | null; count: number }>
  byRole: Array<{ role: string; avgScore: number | null; bestScore: number | null; count: number }>
  rubricBreakdown: { relevance: number | null; depth: number | null; structure: number | null; communication: number | null }
  questionHeatmap: Array<{ type: string; avgScore: number | null; count: number }>
  activityHeatmap: Array<{ date: string; count: number; avgScore: number | null }>
  topTopics: Array<{ topic: string; avgScore: number; count: number }>
  weakTopics: Array<{ topic: string; avgScore: number; count: number }>
}

// ── Color helpers ─────────────────────────────────────────────────────────────

const scoreColor = (s: number | null) => {
  if (s == null) return "#4B5563"
  if (s >= 80) return "#10B981"
  if (s >= 60) return "#F59E0B"
  return "#EF4444"
}

const scoreGradient = (s: number | null) => {
  if (s == null) return "text-gray-400"
  if (s >= 80) return "text-emerald-400"
  if (s >= 60) return "text-amber-400"
  return "text-red-400"
}

const CHART_COLORS = ["#6366F1", "#8B5CF6", "#EC4899", "#F59E0B", "#10B981", "#3B82F6"]

// ── Stat card ─────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  sub,
  accent,
  large,
}: {
  label: string
  value: string | number
  sub?: string
  accent?: string
  large?: boolean
}) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/3 px-5 py-4 flex flex-col gap-1">
      <div className="text-[11px] uppercase tracking-wider text-white/30">{label}</div>
      <div className={`font-bold tabular-nums leading-none ${large ? "text-4xl mt-1" : "text-2xl"} ${accent ?? "text-white"}`}>
        {value}
      </div>
      {sub && <div className="text-white/30 text-xs mt-0.5">{sub}</div>}
    </div>
  )
}

// ── Chart wrapper ─────────────────────────────────────────────────────────────

function ChartCard({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/3 p-5 flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-white text-sm font-semibold">{title}</h2>
        {sub && <span className="text-white/25 text-xs">{sub}</span>}
      </div>
      {children}
    </div>
  )
}

// ── Tooltip styles ────────────────────────────────────────────────────────────

const tooltipStyle = {
  contentStyle: {
    background: "#13141f",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 12,
    color: "#fff",
    fontSize: 12,
    boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
  },
}

// ── Activity Heatmap (GitHub-style) ──────────────────────────────────────────

function ActivityHeatmap({ data }: { data: Array<{ date: string; count: number; avgScore: number | null }> }) {
  const map = new Map(data.map((d) => [d.date.slice(0, 10), d]))

  // Build 52 weeks × 7 days grid
  const today = new Date()
  const weeks: Array<Array<{ date: string; count: number; avgScore: number | null } | null>> = []

  for (let w = 51; w >= 0; w--) {
    const week: typeof weeks[0] = []
    for (let d = 6; d >= 0; d--) {
      const date = new Date(today)
      date.setDate(date.getDate() - (w * 7 + d))
      const key = date.toISOString().slice(0, 10)
      week.push(map.get(key) ?? { date: key, count: 0, avgScore: null })
    }
    weeks.push(week)
  }

  const cellColor = (count: number) => {
    if (count === 0) return "bg-white/5"
    if (count === 1) return "bg-indigo-500/30"
    if (count === 2) return "bg-indigo-500/55"
    return "bg-indigo-500"
  }

  return (
    <div className="flex gap-[3px] overflow-x-auto pb-1">
      {weeks.map((week, wi) => (
        <div key={wi} className="flex flex-col gap-[3px]">
          {week.map((day, di) =>
            day ? (
              <div
                key={di}
                title={`${day.date}: ${day.count} interview${day.count !== 1 ? "s" : ""}${day.avgScore != null ? ` · avg ${day.avgScore}` : ""}`}
                className={`w-[10px] h-[10px] rounded-[2px] cursor-default ${cellColor(day.count)}`}
              />
            ) : (
              <div key={di} className="w-[10px] h-[10px]" />
            )
          )}
        </div>
      ))}
    </div>
  )
}

// ── Topic bar ─────────────────────────────────────────────────────────────────

function TopicBar({ topic, score, count, color }: { topic: string; score: number; count: number; color: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="text-white/50 text-xs w-32 truncate flex-shrink-0">{topic}</div>
      <div className="flex-1 h-1.5 bg-white/8 rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width: `${(score / 10) * 100}%`, background: color }} />
      </div>
      <div className="text-white text-xs tabular-nums w-8 text-right">{score.toFixed(1)}</div>
      <div className="text-white/25 text-[10px] w-12 text-right">{count}x</div>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function AnalyticsPage() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/analytics")
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Failed to load")
      setData(json)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login?callbackUrl=/analytics")
    if (status === "authenticated") load()
  }, [status, router, load])

  const ov = data?.overview

  // Radar data
  const radarData = [
    { axis: "Relevance", value: (data?.rubricBreakdown.relevance ?? 0) * 10 },
    { axis: "Depth", value: (data?.rubricBreakdown.depth ?? 0) * 10 },
    { axis: "Structure", value: (data?.rubricBreakdown.structure ?? 0) * 10 },
    { axis: "Communication", value: (data?.rubricBreakdown.communication ?? 0) * 10 },
  ]

  const hasRadar = Object.values(data?.rubricBreakdown ?? {}).some((v) => v != null)

  const difficultyOrder = [
    "Very Easy",
    "Easy",
    "Beginner",
    "Mid",
    "Tough",
    "Advanced",
    "Senior",
    // legacy
    "Internship",
    "Staff",
  ]
  const sortedDifficulty = [...(data?.byDifficulty ?? [])].sort(
    (a, b) => difficultyOrder.indexOf(a.difficulty) - difficultyOrder.indexOf(b.difficulty)
  )

  return (
    <div className="w-full min-h-screen bg-[#0D0E14] text-white flex flex-col">
      {/* Nav */}
      <div className="w-full flex justify-center py-4 px-6 border-b border-white/5 bg-[#0D0E14]/90 backdrop-blur-sm sticky top-0 z-30">
        <div className="w-full max-w-[1080px] flex items-center justify-between">
          <Link href="/" className="text-white text-lg font-semibold tracking-tight">InterviewAI</Link>
          <div className="flex items-center gap-4">
            <Link href="/profile" className="text-sm text-white/50 hover:text-white transition-colors">Profile</Link>
            <Link href="/leaderboard" className="text-sm text-white/50 hover:text-white transition-colors">Leaderboard</Link>
            <Link href="/setup" className="px-4 py-2 bg-indigo-500 rounded-full text-white text-sm font-medium hover:bg-indigo-400 transition-colors">New interview →</Link>
            <AuthButton />
          </div>
        </div>
      </div>

      {/* Hero */}
      <div className="relative w-full flex flex-col items-center pt-12 pb-8 px-4 overflow-hidden">
        <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse 50% 35% at 50% 0%, rgba(99,102,241,0.15), transparent 65%)" }} />
        <div className="relative z-10 text-center">
          <div className="text-[11px] uppercase tracking-[0.18em] text-indigo-400/70 mb-3">Your performance</div>
          <h1 className="text-4xl font-bold tracking-tight bg-gradient-to-b from-white to-white/60 bg-clip-text text-transparent">
            Analytics
          </h1>
          <p className="text-white/35 text-sm mt-2">Every data point from every interview, visualized.</p>
        </div>
      </div>

      <div className="flex-1 w-full max-w-[1080px] mx-auto px-4 pb-20 flex flex-col gap-6">
        {loading && (
          <div className="flex items-center justify-center py-32">
            <div className="w-8 h-8 border-2 border-indigo-400/30 border-t-indigo-400 rounded-full animate-spin" />
          </div>
        )}
        {error && <p className="text-red-400 text-sm text-center py-8">{error}</p>}

        {!loading && data && (
          <>
            {/* ── Overview strip ──────────────────────────────────────────── */}
            {data.overview.totalInterviews === 0 ? (
              <div className="flex flex-col items-center gap-4 py-24 text-center">
                <div className="text-5xl">📊</div>
                <h2 className="text-white text-xl font-semibold">No data yet</h2>
                <p className="text-white/40 text-sm max-w-sm">Complete your first interview to see your analytics. Everything gets tracked automatically.</p>
                <Link href="/setup" className="mt-2 px-6 py-3 bg-indigo-500 rounded-full text-white text-sm font-medium hover:bg-indigo-400 transition-colors">Start first interview →</Link>
              </div>
            ) : (
              <>
                {/* Stats grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  <StatCard
                    label="Avg Score"
                    value={ov?.avgScore != null ? ov.avgScore : "—"}
                    sub="out of 100"
                    accent={scoreGradient(ov?.avgScore ?? null)}
                    large
                  />
                  <StatCard label="Best Score" value={ov?.bestScore ?? "—"} sub="all time" />
                  <StatCard label="Total interviews" value={ov?.totalInterviews ?? 0} />
                  <StatCard
                    label="Current streak"
                    value={`${ov?.currentStreak ?? 0}🔥`}
                    sub={`Best: ${ov?.longestStreak ?? 0} days`}
                  />
                  <StatCard
                    label="Strong hire rate"
                    value={ov?.strongHireRate != null ? `${ov.strongHireRate}%` : "—"}
                    sub={ov?.improvementRate != null ? `${ov.improvementRate > 0 ? "+" : ""}${ov.improvementRate} pts/interview` : undefined}
                    accent={ov?.improvementRate != null && ov.improvementRate > 0 ? "text-emerald-400" : undefined}
                  />
                </div>

                {/* Session meta row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <StatCard
                    label="Avg session length"
                    value={ov?.avgDurationSeconds ? `${Math.round(ov.avgDurationSeconds / 60)}m` : "—"}
                    sub="per interview"
                  />
                  <StatCard
                    label="Avg follow-ups per session"
                    value={ov?.avgFollowUps ?? "—"}
                    sub="AI probed deeper"
                  />
                  <StatCard
                    label="Improvement trend"
                    value={ov?.improvementRate != null ? `${ov.improvementRate > 0 ? "+" : ""}${ov.improvementRate}` : "—"}
                    sub="pts per interview (slope)"
                    accent={ov?.improvementRate != null && ov.improvementRate > 0 ? "text-emerald-400" : "text-red-400"}
                  />
                  <StatCard
                    label="Last interview"
                    value={ov?.lastInterviewAt ? new Date(ov.lastInterviewAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—"}
                    sub={ov?.lastInterviewAt ? new Date(ov.lastInterviewAt).toLocaleDateString("en-US", { year: "numeric" }) : undefined}
                  />
                </div>

                {/* ── Score trend + Radar ─────────────────────────────────── */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2">
                    <ChartCard title="Score trend" sub={`Last ${data.scoreTrend.length} scored interviews`}>
                      {data.scoreTrend.length >= 2 ? (
                        <ResponsiveContainer width="100%" height={200}>
                          <LineChart data={data.scoreTrend} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                            <CartesianGrid stroke="rgba(255,255,255,0.04)" strokeDasharray="4 4" vertical={false} />
                            <XAxis
                              dataKey="date"
                              tickFormatter={(v) => new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                              tick={{ fill: "rgba(255,255,255,0.2)", fontSize: 10 }}
                              axisLine={false}
                              tickLine={false}
                              interval="preserveStartEnd"
                            />
                            <YAxis domain={[0, 100]} tick={{ fill: "rgba(255,255,255,0.2)", fontSize: 10 }} axisLine={false} tickLine={false} />
                            <Tooltip {...tooltipStyle} formatter={(v: number) => [v, "Score"]} labelFormatter={(v) => new Date(v).toLocaleDateString()} />
                            <Line
                              type="monotone"
                              dataKey="score"
                              stroke="#6366f1"
                              strokeWidth={2.5}
                              dot={{ fill: "#6366f1", r: 3, strokeWidth: 0 }}
                              activeDot={{ r: 5, strokeWidth: 0, fill: "#818cf8" }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-[200px] flex items-center justify-center text-white/25 text-sm">Complete more interviews to see your trend</div>
                      )}
                    </ChartCard>
                  </div>

                  <ChartCard title="Skill radar" sub="Avg 0–10 per rubric">
                    {hasRadar ? (
                      <ResponsiveContainer width="100%" height={200}>
                        <RadarChart data={radarData} margin={{ top: 0, right: 20, left: 20, bottom: 0 }}>
                          <PolarGrid stroke="rgba(255,255,255,0.08)" />
                          <PolarAngleAxis dataKey="axis" tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 11 }} />
                          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                          <Radar dataKey="value" stroke="#6366f1" fill="#6366f1" fillOpacity={0.2} strokeWidth={2} />
                          <Tooltip {...tooltipStyle} formatter={(v: number) => [`${(v / 10).toFixed(1)}/10`, ""]} />
                        </RadarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-[200px] flex items-center justify-center text-white/25 text-sm">Appears after first interview</div>
                    )}
                  </ChartCard>
                </div>

                {/* ── By type + By difficulty ─────────────────────────────── */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <ChartCard title="Score by interview type">
                    {data.byType.length > 0 ? (
                      <ResponsiveContainer width="100%" height={160}>
                        <BarChart data={data.byType} margin={{ top: 4, right: 4, left: -20, bottom: 0 }} barSize={28}>
                          <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
                          <XAxis dataKey="type" tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 11 }} axisLine={false} tickLine={false} />
                          <YAxis domain={[0, 100]} tick={{ fill: "rgba(255,255,255,0.2)", fontSize: 10 }} axisLine={false} tickLine={false} />
                          <Tooltip {...tooltipStyle} formatter={(v: number, _n, p) => [`${v} avg (${p.payload.count} sessions)`, "Score"]} />
                          <Bar dataKey="avgScore" radius={[6, 6, 0, 0]}>
                            {data.byType.map((entry, i) => (
                              <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-[160px] flex items-center justify-center text-white/25 text-sm">No data yet</div>
                    )}
                  </ChartCard>

                  <ChartCard title="Score by difficulty">
                    {sortedDifficulty.length > 0 ? (
                      <ResponsiveContainer width="100%" height={160}>
                        <BarChart data={sortedDifficulty} margin={{ top: 4, right: 4, left: -20, bottom: 0 }} barSize={28}>
                          <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
                          <XAxis dataKey="difficulty" tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 11 }} axisLine={false} tickLine={false} />
                          <YAxis domain={[0, 100]} tick={{ fill: "rgba(255,255,255,0.2)", fontSize: 10 }} axisLine={false} tickLine={false} />
                          <Tooltip {...tooltipStyle} formatter={(v: number, _n, p) => [`${v} avg (${p.payload.count} sessions)`, "Score"]} />
                          <Bar dataKey="avgScore" radius={[6, 6, 0, 0]}>
                            {sortedDifficulty.map((entry, i) => (
                              <Cell key={i} fill={CHART_COLORS[(i + 2) % CHART_COLORS.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-[160px] flex items-center justify-center text-white/25 text-sm">No data yet</div>
                    )}
                  </ChartCard>
                </div>

                {/* ── Top roles ───────────────────────────────────────────── */}
                {data.byRole.length > 0 && (
                  <ChartCard title="Top roles by avg score" sub="Up to 10 most-practiced">
                    <div className="flex flex-col gap-2.5">
                      {data.byRole.map((r, i) => (
                        <div key={i} className="flex items-center gap-3">
                          <div className="text-white/30 text-xs w-5 text-right tabular-nums">{i + 1}</div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-white text-xs font-medium truncate">{r.role}</span>
                              <span className={`text-xs font-bold tabular-nums flex-shrink-0 ${scoreGradient(r.avgScore)}`}>{r.avgScore ?? "—"}</span>
                            </div>
                            <div className="h-1 bg-white/6 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${((r.avgScore ?? 0) / 100) * 100}%`,
                                  background: scoreColor(r.avgScore),
                                  opacity: 0.7,
                                }}
                              />
                            </div>
                          </div>
                          <div className="text-white/25 text-[10px] w-12 text-right flex-shrink-0">{r.count}x</div>
                        </div>
                      ))}
                    </div>
                  </ChartCard>
                )}

                {/* ── Strong / weak topics ────────────────────────────────── */}
                {(data.topTopics.length > 0 || data.weakTopics.length > 0) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {data.topTopics.length > 0 && (
                      <ChartCard title="💪 Strongest topics" sub="Avg per-question score (0–10)">
                        <div className="flex flex-col gap-3">
                          {data.topTopics.map((t, i) => (
                            <TopicBar key={i} topic={t.topic} score={t.avgScore} count={t.count} color="#10B981" />
                          ))}
                        </div>
                      </ChartCard>
                    )}
                    {data.weakTopics.length > 0 && (
                      <ChartCard title="📈 Topics to improve" sub="Avg per-question score (0–10)">
                        <div className="flex flex-col gap-3">
                          {data.weakTopics.map((t, i) => (
                            <TopicBar key={i} topic={t.topic} score={t.avgScore} count={t.count} color="#F59E0B" />
                          ))}
                        </div>
                      </ChartCard>
                    )}
                  </div>
                )}

                {/* ── Activity heatmap ─────────────────────────────────────── */}
                <ChartCard title="Interview activity" sub="Last 52 weeks · darker = more interviews">
                  <div className="overflow-x-auto">
                    <ActivityHeatmap data={data.activityHeatmap} />
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-white/25 text-[10px]">Less</span>
                    {["bg-white/5", "bg-indigo-500/30", "bg-indigo-500/55", "bg-indigo-500"].map((c, i) => (
                      <div key={i} className={`w-3 h-3 rounded-[2px] ${c}`} />
                    ))}
                    <span className="text-white/25 text-[10px]">More</span>
                  </div>
                </ChartCard>

                {/* ── CTA ──────────────────────────────────────────────────── */}
                <div className="rounded-2xl border border-indigo-500/20 bg-indigo-500/5 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div>
                    <div className="text-white font-semibold">Ready to improve your score?</div>
                    <div className="text-white/40 text-sm mt-1">Every interview adds data points to your analytics.</div>
                  </div>
                  <Link href="/setup" className="px-6 py-3 bg-indigo-500 rounded-xl text-white text-sm font-semibold hover:bg-indigo-400 transition-colors whitespace-nowrap">
                    Start new interview →
                  </Link>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}
