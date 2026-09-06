"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import {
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
  Area,
  AreaChart,
} from "recharts"
import AppShell, { PageHeader, Surface } from "../../components/app-shell"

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
  rubricBreakdown: {
    relevance: number | null
    depth: number | null
    structure: number | null
    communication: number | null
  }
  questionHeatmap: Array<{ type: string; avgScore: number | null; count: number }>
  activityHeatmap: Array<{ date: string; count: number; avgScore: number | null }>
  topTopics: Array<{ topic: string; avgScore: number; count: number }>
  weakTopics: Array<{ topic: string; avgScore: number; count: number }>
}

const scoreColor = (s: number | null) => {
  if (s == null) return "#4B5563"
  if (s >= 80) return "#34D399"
  if (s >= 60) return "#F59E0B"
  return "#F87171"
}

const scoreGradient = (s: number | null) => {
  if (s == null) return "text-white/40"
  if (s >= 80) return "text-emerald-300"
  if (s >= 60) return "text-amber-300"
  return "text-red-300"
}

const CHART_COLORS = ["#34D399", "#2DD4BF", "#60A5FA", "#A78BFA", "#FBBF24", "#F472B6"]

const tooltipStyle = {
  contentStyle: {
    background: "#141210",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 12,
    color: "#fff",
    fontSize: 12,
    boxShadow: "0 12px 40px rgba(0,0,0,0.5)",
  },
  itemStyle: { color: "#fff" },
  labelStyle: { color: "rgba(255,255,255,0.45)" },
}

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
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-5 py-4 flex flex-col gap-1 relative overflow-hidden">
      {large && (
        <div
          className="pointer-events-none absolute inset-0 opacity-80"
          style={{
            background: "radial-gradient(ellipse 80% 70% at 100% 0%, rgba(52,211,153,0.12), transparent 60%)",
          }}
        />
      )}
      <div className="relative text-[11px] uppercase tracking-[0.14em] text-white/30">{label}</div>
      <div
        className={`relative font-semibold tabular-nums leading-none ${large ? "text-4xl mt-1.5" : "text-2xl"} ${accent ?? "text-white"}`}
      >
        {value}
      </div>
      {sub && <div className="relative text-white/30 text-xs mt-1">{sub}</div>}
    </div>
  )
}

function ChartCard({
  title,
  sub,
  children,
  className = "",
}: {
  title: string
  sub?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <Surface className={`p-5 sm:p-6 flex flex-col gap-4 ${className}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-white text-sm font-semibold">{title}</h2>
        {sub && <span className="text-white/25 text-xs">{sub}</span>}
      </div>
      {children}
    </Surface>
  )
}

function ActivityHeatmap({
  data,
}: {
  data: Array<{ date: string; count: number; avgScore: number | null }>
}) {
  const map = new Map(data.map((d) => [d.date.slice(0, 10), d]))
  const today = new Date()
  const weeks: Array<Array<{ date: string; count: number; avgScore: number | null } | null>> = []

  for (let w = 51; w >= 0; w--) {
    const week: (typeof weeks)[0] = []
    for (let d = 6; d >= 0; d--) {
      const date = new Date(today)
      date.setDate(date.getDate() - (w * 7 + d))
      const key = date.toISOString().slice(0, 10)
      week.push(map.get(key) ?? { date: key, count: 0, avgScore: null })
    }
    weeks.push(week)
  }

  const cellColor = (count: number) => {
    if (count === 0) return "bg-white/[0.04]"
    if (count === 1) return "bg-emerald-500/25"
    if (count === 2) return "bg-emerald-500/50"
    return "bg-emerald-400"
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

function TopicBar({
  topic,
  score,
  count,
  color,
}: {
  topic: string
  score: number
  count: number
  color: string
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="text-white/50 text-xs w-28 sm:w-36 truncate flex-shrink-0">{topic}</div>
      <div className="flex-1 h-1.5 bg-white/8 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${(score / 10) * 100}%`, background: color }}
        />
      </div>
      <div className="text-white text-xs tabular-nums w-8 text-right">{score.toFixed(1)}</div>
      <div className="text-white/25 text-[10px] w-10 text-right">{count}x</div>
    </div>
  )
}

function RubricBar({ label, value }: { label: string; value: number | null }) {
  const v = value ?? 0
  const pct = Math.min(100, (v / 10) * 100)
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1.5">
        <span className="text-white/55">{label}</span>
        <span className={`tabular-nums font-medium ${scoreGradient(value != null ? value * 10 : null)}`}>
          {value != null ? `${value.toFixed(1)}/10` : "—"}
        </span>
      </div>
      <div className="h-2 rounded-full bg-white/8 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-500/70 to-emerald-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

export default function AnalyticsPage() {
  const { status } = useSession()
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

  const radarData = [
    { axis: "Relevance", value: (data?.rubricBreakdown.relevance ?? 0) * 10 },
    { axis: "Depth", value: (data?.rubricBreakdown.depth ?? 0) * 10 },
    { axis: "Structure", value: (data?.rubricBreakdown.structure ?? 0) * 10 },
    { axis: "Comm", value: (data?.rubricBreakdown.communication ?? 0) * 10 },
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
    "Internship",
    "Staff",
  ]
  const sortedDifficulty = [...(data?.byDifficulty ?? [])].sort(
    (a, b) => difficultyOrder.indexOf(a.difficulty) - difficultyOrder.indexOf(b.difficulty)
  )

  const insight =
    ov?.improvementRate != null && ov.improvementRate > 0
      ? `You're trending up about ${ov.improvementRate} pts per interview. Keep the streak going.`
      : ov?.avgScore != null && ov.avgScore >= 80
        ? "Strong average. Push difficulty or try a tougher persona next."
        : data?.weakTopics?.length
          ? "Focus your next session on the weaker topics below."
          : "Every completed interview sharpens this dashboard."

  return (
    <AppShell maxWidth="max-w-6xl">
      <PageHeader
        eyebrow="Performance"
        title="Analytics"
        description="Scores, streaks, rubrics, and practice patterns from every saved interview."
        action={
          <Link
            href="/setup"
            className="h-10 px-5 rounded-full bg-white text-[#0C0B0A] text-sm font-semibold hover:bg-white/90 transition-colors inline-flex items-center"
          >
            New interview
          </Link>
        }
      />

      {loading && (
        <div className="flex items-center justify-center py-28">
          <div className="w-8 h-8 border-2 border-emerald-400/30 border-t-emerald-400 rounded-full animate-spin" />
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-red-300 text-sm mb-6">
          {error}
        </div>
      )}

      {!loading && data && (
        <div className="flex flex-col gap-6">
          {data.overview.totalInterviews === 0 ? (
            <Surface className="p-12 sm:p-16 text-center relative overflow-hidden">
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "radial-gradient(ellipse 60% 50% at 50% 0%, rgba(52,211,153,0.12), transparent 60%)",
                }}
              />
              <div className="relative">
                <div className="mx-auto w-14 h-14 rounded-2xl border border-white/10 bg-white/5 flex items-center justify-center mb-5">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="text-emerald-300/80">
                    <path
                      d="M4 19V5M4 19h16M8 15v4M12 11v8M16 7v12"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <h2 className="text-white text-xl font-semibold mb-2">No analytics yet</h2>
                <p className="text-white/40 text-sm max-w-md mx-auto leading-relaxed mb-6">
                  Finish your first interview and we&apos;ll chart scores, topics, streaks, and hiring
                  signals automatically.
                </p>
                <Link
                  href="/setup"
                  className="inline-flex h-10 px-5 rounded-full bg-white text-[#0C0B0A] text-sm font-semibold"
                >
                  Start first interview →
                </Link>
              </div>
            </Surface>
          ) : (
            <>
              {/* Insight banner */}
              <Surface className="relative overflow-hidden p-5 sm:p-6">
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "radial-gradient(ellipse 50% 80% at 0% 50%, rgba(52,211,153,0.12), transparent 55%)",
                  }}
                />
                <div className="relative flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
                  <div>
                    <div className="text-[11px] uppercase tracking-[0.16em] text-emerald-300/70 mb-1.5">
                      Snapshot
                    </div>
                    <p className="text-white text-[15px] sm:text-base font-medium leading-relaxed max-w-2xl">
                      {insight}
                    </p>
                  </div>
                  <div className="flex items-center gap-6 shrink-0">
                    <div className="text-center">
                      <div className={`text-3xl font-semibold tabular-nums ${scoreGradient(ov?.avgScore ?? null)}`}>
                        {ov?.avgScore ?? "—"}
                      </div>
                      <div className="text-[10px] uppercase tracking-wider text-white/30 mt-1">avg</div>
                    </div>
                    <div className="w-px h-10 bg-white/10" />
                    <div className="text-center">
                      <div className="text-3xl font-semibold tabular-nums text-white">
                        {ov?.totalInterviews ?? 0}
                      </div>
                      <div className="text-[10px] uppercase tracking-wider text-white/30 mt-1">sessions</div>
                    </div>
                  </div>
                </div>
              </Surface>

              {/* Primary stats */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <StatCard
                  label="Avg score"
                  value={ov?.avgScore != null ? ov.avgScore : "—"}
                  sub="out of 100"
                  accent={scoreGradient(ov?.avgScore ?? null)}
                  large
                />
                <StatCard label="Best score" value={ov?.bestScore ?? "—"} sub="all time" />
                <StatCard label="Interviews" value={ov?.totalInterviews ?? 0} />
                <StatCard
                  label="Current streak"
                  value={`${ov?.currentStreak ?? 0}d`}
                  sub={`Best ${ov?.longestStreak ?? 0}d`}
                />
                <StatCard
                  label="Strong hire rate"
                  value={ov?.strongHireRate != null ? `${ov.strongHireRate}%` : "—"}
                  sub={
                    ov?.improvementRate != null
                      ? `${ov.improvementRate > 0 ? "+" : ""}${ov.improvementRate} pts/session`
                      : undefined
                  }
                  accent={
                    ov?.improvementRate != null && ov.improvementRate > 0
                      ? "text-emerald-300"
                      : undefined
                  }
                />
              </div>

              {/* Meta row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <StatCard
                  label="Avg session"
                  value={ov?.avgDurationSeconds ? `${Math.round(ov.avgDurationSeconds / 60)}m` : "—"}
                  sub="duration"
                />
                <StatCard
                  label="Avg follow-ups"
                  value={ov?.avgFollowUps ?? "—"}
                  sub="per session"
                />
                <StatCard
                  label="Trend slope"
                  value={
                    ov?.improvementRate != null
                      ? `${ov.improvementRate > 0 ? "+" : ""}${ov.improvementRate}`
                      : "—"
                  }
                  sub="pts per interview"
                  accent={
                    ov?.improvementRate == null
                      ? undefined
                      : ov.improvementRate > 0
                        ? "text-emerald-300"
                        : "text-red-300"
                  }
                />
                <StatCard
                  label="Last interview"
                  value={
                    ov?.lastInterviewAt
                      ? new Date(ov.lastInterviewAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })
                      : "—"
                  }
                  sub={
                    ov?.lastInterviewAt
                      ? new Date(ov.lastInterviewAt).toLocaleDateString("en-US", {
                          year: "numeric",
                        })
                      : undefined
                  }
                />
              </div>

              {/* Trend + radar / rubric */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <ChartCard
                  title="Score trend"
                  sub={`Last ${data.scoreTrend.length} scored`}
                  className="lg:col-span-2"
                >
                  {data.scoreTrend.length >= 2 ? (
                    <ResponsiveContainer width="100%" height={220}>
                      <AreaChart
                        data={data.scoreTrend}
                        margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#34D399" stopOpacity={0.35} />
                            <stop offset="100%" stopColor="#34D399" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          stroke="rgba(255,255,255,0.05)"
                          strokeDasharray="4 4"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="date"
                          tickFormatter={(v) =>
                            new Date(v).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                            })
                          }
                          tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                          interval="preserveStartEnd"
                        />
                        <YAxis
                          domain={[0, 100]}
                          tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          {...tooltipStyle}
                          formatter={(v: number) => [v, "Score"]}
                          labelFormatter={(v) => new Date(v).toLocaleDateString()}
                        />
                        <Area
                          type="monotone"
                          dataKey="score"
                          stroke="#34D399"
                          strokeWidth={2.5}
                          fill="url(#scoreFill)"
                          dot={{ fill: "#34D399", r: 3, strokeWidth: 0 }}
                          activeDot={{ r: 5, strokeWidth: 0, fill: "#6EE7B7" }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-[220px] flex items-center justify-center text-white/25 text-sm">
                      Complete more interviews to see your trend
                    </div>
                  )}
                </ChartCard>

                <ChartCard title="Skill shape" sub="Rubric averages">
                  {hasRadar ? (
                    <div className="flex flex-col gap-5">
                      <ResponsiveContainer width="100%" height={160}>
                        <RadarChart data={radarData} margin={{ top: 8, right: 24, left: 24, bottom: 0 }}>
                          <PolarGrid stroke="rgba(255,255,255,0.08)" />
                          <PolarAngleAxis
                            dataKey="axis"
                            tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 10 }}
                          />
                          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                          <Radar
                            dataKey="value"
                            stroke="#34D399"
                            fill="#34D399"
                            fillOpacity={0.22}
                            strokeWidth={2}
                          />
                          <Tooltip
                            {...tooltipStyle}
                            formatter={(v: number) => [`${(v / 10).toFixed(1)}/10`, ""]}
                          />
                        </RadarChart>
                      </ResponsiveContainer>
                      <div className="flex flex-col gap-2.5">
                        <RubricBar label="Relevance" value={data.rubricBreakdown.relevance} />
                        <RubricBar label="Depth" value={data.rubricBreakdown.depth} />
                        <RubricBar label="Structure" value={data.rubricBreakdown.structure} />
                        <RubricBar
                          label="Communication"
                          value={data.rubricBreakdown.communication}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="h-[220px] flex items-center justify-center text-white/25 text-sm">
                      Appears after first interview
                    </div>
                  )}
                </ChartCard>
              </div>

              {/* Type + difficulty */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ChartCard title="Score by interview type">
                  {data.byType.length > 0 ? (
                    <ResponsiveContainer width="100%" height={180}>
                      <BarChart
                        data={data.byType}
                        margin={{ top: 4, right: 4, left: -20, bottom: 0 }}
                        barSize={28}
                      >
                        <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                        <XAxis
                          dataKey="type"
                          tick={{ fill: "rgba(255,255,255,0.35)", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, 100]}
                          tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          {...tooltipStyle}
                          formatter={(v: number, _n, p) => [
                            `${v} avg (${p.payload.count} sessions)`,
                            "Score",
                          ]}
                        />
                        <Bar dataKey="avgScore" radius={[8, 8, 0, 0]}>
                          {data.byType.map((_, i) => (
                            <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-[180px] flex items-center justify-center text-white/25 text-sm">
                      No data yet
                    </div>
                  )}
                </ChartCard>

                <ChartCard title="Score by difficulty">
                  {sortedDifficulty.length > 0 ? (
                    <ResponsiveContainer width="100%" height={180}>
                      <BarChart
                        data={sortedDifficulty}
                        margin={{ top: 4, right: 4, left: -20, bottom: 0 }}
                        barSize={22}
                      >
                        <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                        <XAxis
                          dataKey="difficulty"
                          tick={{ fill: "rgba(255,255,255,0.35)", fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, 100]}
                          tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          {...tooltipStyle}
                          formatter={(v: number, _n, p) => [
                            `${v} avg (${p.payload.count} sessions)`,
                            "Score",
                          ]}
                        />
                        <Bar dataKey="avgScore" radius={[8, 8, 0, 0]}>
                          {sortedDifficulty.map((_, i) => (
                            <Cell key={i} fill={CHART_COLORS[(i + 1) % CHART_COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-[180px] flex items-center justify-center text-white/25 text-sm">
                      No data yet
                    </div>
                  )}
                </ChartCard>
              </div>

              {/* Roles */}
              {data.byRole.length > 0 && (
                <ChartCard title="Roles practiced" sub="By average score">
                  <div className="flex flex-col gap-3">
                    {data.byRole.map((r, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <div className="text-white/30 text-xs w-5 text-right tabular-nums">
                          {i + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="text-white text-xs font-medium truncate">{r.role}</span>
                            <span
                              className={`text-xs font-semibold tabular-nums flex-shrink-0 ${scoreGradient(r.avgScore)}`}
                            >
                              {r.avgScore ?? "—"}
                            </span>
                          </div>
                          <div className="h-1.5 bg-white/6 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${((r.avgScore ?? 0) / 100) * 100}%`,
                                background: scoreColor(r.avgScore),
                              }}
                            />
                          </div>
                        </div>
                        <div className="text-white/25 text-[10px] w-10 text-right flex-shrink-0">
                          {r.count}x
                        </div>
                      </div>
                    ))}
                  </div>
                </ChartCard>
              )}

              {/* Topics */}
              {(data.topTopics.length > 0 || data.weakTopics.length > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {data.topTopics.length > 0 && (
                    <ChartCard title="Strongest topics" sub="0–10 question scores">
                      <div className="flex flex-col gap-3">
                        {data.topTopics.map((t, i) => (
                          <TopicBar
                            key={i}
                            topic={t.topic}
                            score={t.avgScore}
                            count={t.count}
                            color="#34D399"
                          />
                        ))}
                      </div>
                    </ChartCard>
                  )}
                  {data.weakTopics.length > 0 && (
                    <ChartCard title="Topics to improve" sub="0–10 question scores">
                      <div className="flex flex-col gap-3">
                        {data.weakTopics.map((t, i) => (
                          <TopicBar
                            key={i}
                            topic={t.topic}
                            score={t.avgScore}
                            count={t.count}
                            color="#FBBF24"
                          />
                        ))}
                      </div>
                    </ChartCard>
                  )}
                </div>
              )}

              {/* Heatmap */}
              <ChartCard title="Practice calendar" sub="Last 52 weeks">
                <div className="overflow-x-auto">
                  <ActivityHeatmap data={data.activityHeatmap} />
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-white/25 text-[10px]">Less</span>
                  {[
                    "bg-white/[0.04]",
                    "bg-emerald-500/25",
                    "bg-emerald-500/50",
                    "bg-emerald-400",
                  ].map((c, i) => (
                    <div key={i} className={`w-3 h-3 rounded-[2px] ${c}`} />
                  ))}
                  <span className="text-white/25 text-[10px]">More</span>
                </div>
              </ChartCard>

              {/* CTA */}
              <Surface className="relative overflow-hidden p-6 sm:p-7">
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "radial-gradient(ellipse 60% 100% at 100% 50%, rgba(52,211,153,0.1), transparent 55%)",
                  }}
                />
                <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-white font-semibold text-base">Ready for another round?</div>
                    <div className="text-white/40 text-sm mt-1 max-w-md leading-relaxed">
                      Push a harder difficulty or switch persona. Every session feeds this dashboard.
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href="/profile"
                      className="h-10 px-4 rounded-full border border-white/15 text-white/60 text-sm font-medium hover:text-white hover:border-white/30 inline-flex items-center"
                    >
                      Profile
                    </Link>
                    <Link
                      href="/setup"
                      className="h-10 px-5 rounded-full bg-white text-[#0C0B0A] text-sm font-semibold hover:bg-white/90 inline-flex items-center whitespace-nowrap"
                    >
                      Start interview →
                    </Link>
                  </div>
                </div>
              </Surface>
            </>
          )}
        </div>
      )}
    </AppShell>
  )
}
