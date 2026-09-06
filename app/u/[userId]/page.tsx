"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts"

type PublicProfile = {
  user: {
    id: string
    name: string | null
    image: string | null
    username: string | null
    memberSince: string
  }
  analytics: {
    totalInterviews: number
    avgScore: number | null
    bestScore: number | null
    strongHires: number
    hires: number
    noHires: number
  }
  trend: Array<{ date: string; score: number; role: string }>
  interviews: Array<{
    id: string
    targetRole: string
    targetCompany: string | null
    interviewType: string
    difficulty: string
    overallScore: number | null
    hiringRecommendation: string | null
    createdAt: string
  }>
}

function initials(name: string | null) {
  if (!name) return "?"
  return name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()
}

function Avatar({ image, name, size = 80 }: { image: string | null; name: string | null; size?: number }) {
  if (image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt={name ?? ""} width={size} height={size} className="rounded-2xl object-cover border-2 border-white/10 flex-shrink-0" style={{ width: size, height: size }} />
  }
  return (
    <div className="rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center flex-shrink-0 border-2 border-white/10 text-white font-bold" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials(name)}
    </div>
  )
}

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/3 px-4 py-4 flex flex-col gap-1">
      <div className="text-[11px] uppercase tracking-wider text-white/30">{label}</div>
      <div className="text-white text-xl font-bold tabular-nums">{value}</div>
      {sub && <div className="text-white/30 text-xs">{sub}</div>}
    </div>
  )
}

function HiringBadge({ rec }: { rec: string | null }) {
  if (!rec) return null
  const map: Record<string, string> = {
    "Strong Hire": "bg-emerald-500/15 text-emerald-400 border-emerald-500/20",
    "Hire": "bg-blue-500/15 text-blue-400 border-blue-500/20",
    "No Hire": "bg-red-500/15 text-red-400 border-red-500/20",
  }
  return (
    <span className={`text-[11px] px-2 py-0.5 rounded-lg border font-medium ${map[rec] ?? "bg-white/5 text-white/40 border-white/10"}`}>{rec}</span>
  )
}

export default function PublicProfilePage() {
  const params = useParams()
  const userId = params?.userId as string
  const [data, setData] = useState<PublicProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/users/${userId}`)
        const json = await res.json()
        if (!res.ok) throw new Error(json?.error || "Profile not found")
        if (!cancelled) setData(json)
      } catch (err) {
        if (!cancelled) setError((err as Error).message)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [userId])

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore
    }
  }

  return (
    <div className="w-full min-h-screen bg-[#0D0E14] text-white flex flex-col">
      {/* Nav */}
      <div className="w-full flex justify-center py-4 px-6 border-b border-white/5 bg-[#0D0E14]/90 backdrop-blur-sm sticky top-0 z-30">
        <div className="w-full max-w-[960px] flex items-center justify-between">
          <Link href="/" className="text-white text-lg font-semibold tracking-tight">InterviewAI</Link>
          <div className="flex items-center gap-4">
            <Link href="/leaderboard" className="text-sm text-white/50 hover:text-white transition-colors">Leaderboard</Link>
            <Link href="/setup" className="px-4 py-2 bg-indigo-500 rounded-full text-white text-sm font-medium hover:bg-indigo-400 transition-colors">
              Try it yourself →
            </Link>
          </div>
        </div>
      </div>

      <div className="flex-1 w-full max-w-[960px] mx-auto px-4 py-10 flex flex-col gap-8">
        {loading && (
          <div className="flex items-center justify-center py-32">
            <div className="w-8 h-8 border-2 border-indigo-400/30 border-t-indigo-400 rounded-full animate-spin" />
          </div>
        )}

        {error && (
          <div className="flex flex-col items-center justify-center py-32 gap-4">
            <div className="text-5xl">🔒</div>
            <h1 className="text-white text-xl font-semibold">Profile not found</h1>
            <p className="text-white/40 text-sm">This profile is either private or doesn't exist.</p>
            <Link href="/leaderboard" className="mt-2 px-5 py-2 bg-indigo-500 rounded-full text-white text-sm font-medium hover:bg-indigo-400 transition-colors">View Leaderboard</Link>
          </div>
        )}

        {data && (
          <>
            {/* Profile header */}
            <div className="flex flex-col sm:flex-row sm:items-end gap-6 justify-between">
              <div className="flex items-center gap-5">
                <Avatar image={data.user.image} name={data.user.name} size={80} />
                <div>
                  <h1 className="text-white text-2xl font-bold tracking-tight">{data.user.name ?? "Anonymous"}</h1>
                  {data.user.username && <div className="text-white/40 text-sm mt-0.5">@{data.user.username}</div>}
                  <div className="text-white/30 text-xs mt-1.5">Member since {new Date(data.user.memberSince).toLocaleDateString("en-US", { month: "long", year: "numeric" })}</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={handleShare}
                  className="flex items-center gap-2 px-4 py-2.5 border border-white/10 rounded-xl text-white/60 text-sm font-medium hover:border-white/20 hover:text-white transition-all"
                >
                  {copied ? (
                    <><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M20 6L9 17l-5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg> Copied!</>
                  ) : (
                    <><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8M16 6l-4-4-4 4M12 2v13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg> Share profile</>
                  )}
                </button>
                <Link
                  href={`/setup`}
                  className="flex items-center gap-2 px-4 py-2.5 bg-indigo-500 rounded-xl text-white text-sm font-medium hover:bg-indigo-400 transition-colors"
                >
                  Challenge yourself →
                </Link>
              </div>
            </div>

            {/* Analytics */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <StatCard label="Total interviews" value={String(data.analytics.totalInterviews)} />
              <StatCard label="Avg score" value={data.analytics.avgScore != null ? String(data.analytics.avgScore) : "—"} sub="out of 100" />
              <StatCard label="Best score" value={data.analytics.bestScore != null ? String(data.analytics.bestScore) : "—"} />
              <StatCard label="Strong hire" value={String(data.analytics.strongHires)} />
              <StatCard label="Hire" value={String(data.analytics.hires)} />
              <StatCard label="No hire" value={String(data.analytics.noHires)} />
            </div>

            {/* Score trend chart */}
            {data.trend.length >= 2 && (
              <div className="rounded-2xl border border-white/8 bg-white/3 p-5 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-white text-sm font-semibold">Score trend</h2>
                  <span className="text-white/30 text-xs">Last {data.trend.length} scored interviews</span>
                </div>
                <ResponsiveContainer width="100%" height={160}>
                  <LineChart data={data.trend} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.04)" strokeDasharray="4 4" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(v) => new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis domain={[0, 100]} tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ background: "#1a1b25", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, color: "#fff", fontSize: 12 }}
                      formatter={(val: number) => [val, "Score"]}
                      labelFormatter={(v) => new Date(v).toLocaleDateString()}
                    />
                    <Line type="monotone" dataKey="score" stroke="#6366f1" strokeWidth={2} dot={{ fill: "#6366f1", r: 3, strokeWidth: 0 }} activeDot={{ r: 5, strokeWidth: 0 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Interview history */}
            <div className="flex flex-col gap-3">
              <h2 className="text-white text-sm font-semibold">Interview history</h2>
              {data.interviews.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-white/30 text-sm">No interviews yet.</div>
              ) : (
                <div className="flex flex-col gap-2">
                  {data.interviews.map((row) => (
                    <div key={row.id} className="rounded-2xl border border-white/8 bg-white/2 px-5 py-4 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-white text-sm font-medium truncate">
                          {row.targetRole}{row.targetCompany ? ` · ${row.targetCompany}` : ""}
                        </div>
                        <div className="text-white/30 text-xs mt-0.5">
                          {row.interviewType} · {row.difficulty} · {new Date(row.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <HiringBadge rec={row.hiringRecommendation} />
                        <span className="text-white font-bold tabular-nums text-sm min-w-[30px] text-right">
                          {row.overallScore != null ? row.overallScore : "—"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
