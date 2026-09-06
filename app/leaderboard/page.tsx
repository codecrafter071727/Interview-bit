"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import { useSession } from "next-auth/react"
import AuthButton from "../../components/auth-button"

type LeaderboardRow = {
  userId: string
  name: string | null
  image: string | null
  username: string | null
  avgScore: number
  bestScore: number
  totalInterviews: number
  strongHires: number
  topRoles: string[]
  isCurrentUser: boolean
}

type LeaderboardData = {
  leaderboard: LeaderboardRow[]
  currentUserRank: number | null
  period: string
}

const MEDAL = ["🥇", "🥈", "🥉"]
const MEDAL_BG = [
  "bg-gradient-to-br from-yellow-400/20 to-amber-500/10 border-yellow-400/30",
  "bg-gradient-to-br from-slate-300/20 to-slate-400/10 border-slate-400/30",
  "bg-gradient-to-br from-orange-400/20 to-amber-600/10 border-orange-400/30",
]
const MEDAL_SCORE = ["text-yellow-300", "text-slate-300", "text-orange-300"]

function initials(name: string | null) {
  if (!name) return "?"
  return name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()
}

function Avatar({ image, name, size = 48 }: { image: string | null; name: string | null; size?: number }) {
  if (image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt={name ?? ""} width={size} height={size} className="rounded-full object-cover border-2 border-white/10 flex-shrink-0" style={{ width: size, height: size }} />
  }
  return (
    <div className="rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center flex-shrink-0 border-2 border-white/10 text-white font-bold" style={{ width: size, height: size, fontSize: size * 0.35 }}>
      {initials(name)}
    </div>
  )
}

export default function LeaderboardPage() {
  const { data: session } = useSession()
  const [data, setData] = useState<LeaderboardData | null>(null)
  const [period, setPeriod] = useState<"all" | "month">("all")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const load = useCallback(async (p: "all" | "month") => {
    setLoading(true)
    setError("")
    try {
      const res = await fetch(`/api/leaderboard?period=${p}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Failed to load")
      setData(json)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load(period) }, [period, load])

  const top3 = data?.leaderboard.slice(0, 3) ?? []
  const rest = data?.leaderboard.slice(3) ?? []

  return (
    <div className="w-full min-h-screen bg-[#0D0E14] text-white flex flex-col">
      {/* Nav */}
      <div className="w-full flex justify-center py-4 px-6 border-b border-white/5 bg-[#0D0E14]/90 backdrop-blur-sm sticky top-0 z-30">
        <div className="w-full max-w-[960px] flex items-center justify-between">
          <Link href="/" className="text-white text-lg font-semibold tracking-tight">InterviewAI</Link>
          <div className="flex items-center gap-4">
            <Link href="/setup" className="text-sm text-white/50 hover:text-white transition-colors">New interview</Link>
            {session && (
              <Link href="/profile" className="text-sm text-white/50 hover:text-white transition-colors">Profile</Link>
            )}
            <AuthButton />
          </div>
        </div>
      </div>

      {/* Header */}
      <div className="relative w-full flex flex-col items-center pt-16 pb-10 px-4 overflow-hidden">
        <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse 60% 40% at 50% 0%, rgba(99,102,241,0.18), transparent 70%)" }} />
        <div className="relative z-10 flex flex-col items-center gap-3 text-center">
          <div className="text-4xl mb-1">🏆</div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight bg-gradient-to-b from-white to-white/70 bg-clip-text text-transparent">Global Leaderboard</h1>
          <p className="text-white/50 text-base max-w-md">The top performers across all InterviewAI mock interviews. Opt in from your <Link href="/settings" className="underline underline-offset-2 hover:text-white/80">Settings</Link> to appear here.</p>

          {/* Period tabs */}
          <div className="mt-4 flex items-center gap-1 p-1 bg-white/5 rounded-full border border-white/10">
            {(["all", "month"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-5 py-1.5 rounded-full text-sm font-medium transition-all ${period === p ? "bg-indigo-500 text-white shadow-lg shadow-indigo-500/25" : "text-white/50 hover:text-white"}`}
              >
                {p === "all" ? "All Time" : "This Month"}
              </button>
            ))}
          </div>

          {/* Current user rank chip */}
          {data?.currentUserRank && (
            <div className="mt-2 px-4 py-1.5 bg-indigo-500/10 border border-indigo-500/20 rounded-full text-indigo-300 text-sm font-medium">
              You're ranked #{data.currentUserRank} globally
            </div>
          )}
          {session && !data?.currentUserRank && !loading && (
            <div className="mt-2 px-4 py-1.5 bg-white/5 border border-white/10 rounded-full text-white/40 text-sm">
              You're not ranked yet — <Link href="/settings" className="underline hover:text-white/60">make your profile public</Link>
            </div>
          )}
        </div>
      </div>

      <div className="flex-1 w-full max-w-[960px] mx-auto px-4 pb-20">
        {loading && (
          <div className="flex items-center justify-center py-24">
            <div className="w-8 h-8 border-2 border-indigo-400/30 border-t-indigo-400 rounded-full animate-spin" />
          </div>
        )}
        {error && <p className="text-red-400 text-sm text-center py-8">{error}</p>}

        {!loading && !error && data?.leaderboard.length === 0 && (
          <div className="text-center py-24">
            <div className="text-5xl mb-4">🌟</div>
            <p className="text-white/40 text-base">No one's on the leaderboard yet for this period.</p>
            <p className="text-white/30 text-sm mt-2">Be the first — complete an interview and make your profile public in Settings.</p>
          </div>
        )}

        {!loading && data && data.leaderboard.length > 0 && (
          <>
            {/* Podium — top 3 */}
            {top3.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
                {/* Reorder for visual podium: 2nd left, 1st center, 3rd right */}
                {[
                  top3[1] ? { row: top3[1], rank: 2 } : null,
                  top3[0] ? { row: top3[0], rank: 1 } : null,
                  top3[2] ? { row: top3[2], rank: 3 } : null,
                ].map((item) =>
                  item ? (
                    <Link
                      key={item.row.userId}
                      href={`/u/${item.row.userId}`}
                      className={`relative flex flex-col items-center gap-3 rounded-2xl border p-6 transition-all hover:scale-[1.02] hover:shadow-2xl ${MEDAL_BG[item.rank - 1]} ${item.rank === 1 ? "sm:mt-0 order-first sm:order-2" : item.rank === 2 ? "sm:mt-6 order-2 sm:order-1" : "sm:mt-8 order-3"} ${item.row.isCurrentUser ? "ring-2 ring-indigo-400/50" : ""}`}
                    >
                      <div className="absolute -top-4 left-1/2 -translate-x-1/2 text-3xl">{MEDAL[item.rank - 1]}</div>
                      <Avatar image={item.row.image} name={item.row.name} size={item.rank === 1 ? 64 : 52} />
                      <div className="text-center">
                        <div className="font-semibold text-white text-sm truncate max-w-[140px]">{item.row.name ?? "Anonymous"}</div>
                        {item.row.username && <div className="text-white/40 text-xs">@{item.row.username}</div>}
                        {item.row.topRoles[0] && <div className="text-white/30 text-xs mt-0.5 truncate max-w-[140px]">{item.row.topRoles[0]}</div>}
                      </div>
                      <div className={`text-3xl font-bold tabular-nums ${MEDAL_SCORE[item.rank - 1]}`}>{item.row.avgScore}</div>
                      <div className="text-white/30 text-xs">avg score</div>
                      <div className="flex gap-3 text-xs text-white/40">
                        <span>{item.row.totalInterviews} interviews</span>
                        {item.row.strongHires > 0 && <span>⭐ {item.row.strongHires} strong hire{item.row.strongHires > 1 ? "s" : ""}</span>}
                      </div>
                    </Link>
                  ) : null
                )}
              </div>
            )}

            {/* Rest of leaderboard table */}
            {rest.length > 0 && (
              <div className="rounded-2xl border border-white/8 overflow-hidden">
                <div className="grid grid-cols-[40px_1fr_80px_80px_80px] sm:grid-cols-[48px_1fr_100px_100px_100px] gap-0 px-4 py-2 bg-white/3 border-b border-white/5 text-[11px] uppercase tracking-wider text-white/30">
                  <div>#</div>
                  <div>User</div>
                  <div className="text-right">Avg</div>
                  <div className="text-right hidden sm:block">Best</div>
                  <div className="text-right">Interviews</div>
                </div>
                {rest.map((row, i) => (
                  <Link
                    key={row.userId}
                    href={`/u/${row.userId}`}
                    className={`grid grid-cols-[40px_1fr_80px_80px_80px] sm:grid-cols-[48px_1fr_100px_100px_100px] gap-0 px-4 py-3 items-center border-b border-white/4 last:border-0 transition-colors hover:bg-white/4 ${row.isCurrentUser ? "bg-indigo-500/5" : ""}`}
                  >
                    <div className="text-white/40 text-sm font-mono">{i + 4}</div>
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar image={row.image} name={row.name} size={32} />
                      <div className="min-w-0">
                        <div className="text-white text-sm font-medium truncate flex items-center gap-1.5">
                          {row.name ?? "Anonymous"}
                          {row.isCurrentUser && <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-1.5 py-0.5 rounded-full border border-indigo-500/20">You</span>}
                        </div>
                        {row.topRoles[0] && <div className="text-white/30 text-xs truncate">{row.topRoles[0]}</div>}
                      </div>
                    </div>
                    <div className="text-right text-white font-semibold tabular-nums">{row.avgScore}</div>
                    <div className="text-right text-white/40 tabular-nums hidden sm:block">{row.bestScore}</div>
                    <div className="text-right text-white/40 tabular-nums">{row.totalInterviews}</div>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
