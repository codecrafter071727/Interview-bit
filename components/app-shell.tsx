"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { signOut, useSession } from "next-auth/react"

const LINKS = [
  { href: "/setup", label: "Interview" },
  { href: "/profile", label: "Profile" },
  { href: "/analytics", label: "Analytics" },
  { href: "/leaderboard", label: "Board" },
  { href: "/settings", label: "Settings" },
]

function isActive(pathname: string, href: string) {
  if (pathname === href) return true
  if (href === "/setup") return pathname.startsWith("/interview")
  return pathname.startsWith(href)
}

export default function AppShell({
  children,
  maxWidth = "max-w-5xl",
}: {
  children: ReactNode
  maxWidth?: string
}) {
  const pathname = usePathname()

  return (
    <div className="relative min-h-screen w-full bg-[#0C0B0A] text-white flex flex-col overflow-x-hidden">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 80% 40% at 50% -10%, rgba(52,211,153,0.07), transparent 55%)",
        }}
      />

      <header className="relative z-40 sticky top-0">
        <div className="border-b border-white/[0.06] bg-[#0C0B0A]/80 backdrop-blur-2xl">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 h-[3.75rem] flex items-center gap-8">
            {/* Brand */}
            <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
              <span className="relative h-8 w-8 rounded-[10px] bg-gradient-to-br from-white to-white/80 text-[#0C0B0A] flex items-center justify-center shadow-[0_0_0_1px_rgba(255,255,255,0.12)] group-hover:shadow-[0_0_0_1px_rgba(255,255,255,0.28)] transition-shadow">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path
                    d="M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6L12 3z"
                    fill="currentColor"
                  />
                </svg>
              </span>
              <span className="text-[15px] font-semibold tracking-[-0.02em]">InterviewAI</span>
            </Link>

            {/* Desktop links */}
            <nav className="hidden md:flex items-center gap-1 flex-1">
              {LINKS.map((link) => {
                const active = isActive(pathname, link.href)
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`relative px-3 py-2 text-[13px] font-medium transition-colors ${
                      active ? "text-white" : "text-white/40 hover:text-white/80"
                    }`}
                  >
                    {link.label}
                    {active && (
                      <span className="absolute left-3 right-3 -bottom-[calc(0.95rem+1px)] h-px bg-emerald-400/90" />
                    )}
                  </Link>
                )
              })}
            </nav>

            {/* Right actions */}
            <div className="ml-auto flex items-center gap-2.5 shrink-0">
              <Link
                href="/setup"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 sm:px-4 text-[13px] font-semibold text-[#0C0B0A] hover:bg-white/90 transition-colors"
              >
                <span className="hidden sm:inline">New interview</span>
                <span className="sm:hidden">Interview</span>
              </Link>
              <UserMenu />
            </div>
          </div>
        </div>

        {/* Mobile links — single slim row, no heavy second bar */}
        <div className="md:hidden border-b border-white/[0.05] bg-[#0C0B0A]/90 backdrop-blur-xl">
          <nav className="mx-auto max-w-6xl px-2 flex items-stretch justify-between">
            {LINKS.map((link) => {
              const active = isActive(pathname, link.href)
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`flex-1 py-2.5 text-center text-[11px] font-medium transition-colors ${
                    active
                      ? "text-white border-b-2 border-emerald-400"
                      : "text-white/35 border-b-2 border-transparent"
                  }`}
                >
                  {link.label}
                </Link>
              )
            })}
          </nav>
        </div>
      </header>

      <main className={`relative z-10 flex-1 w-full mx-auto ${maxWidth} px-4 sm:px-6 py-8 sm:py-10`}>
        {children}
      </main>
    </div>
  )
}

function UserMenu() {
  const { data: session, status } = useSession()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onDoc)
    return () => document.removeEventListener("mousedown", onDoc)
  }, [])

  if (status === "loading") {
    return <div className="h-9 w-9 rounded-full bg-white/8 animate-pulse" />
  }

  if (!session?.user) {
    return (
      <Link
        href="/login?callbackUrl=%2Fsetup"
        className="inline-flex h-9 items-center px-3.5 rounded-full border border-white/15 text-[13px] font-medium text-white/70 hover:text-white hover:border-white/30 transition-colors"
      >
        Sign in
      </Link>
    )
  }

  const initial = (session.user.name || session.user.email || "?").slice(0, 1).toUpperCase()

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Account menu"
        className="h-9 w-9 rounded-full overflow-hidden ring-1 ring-white/15 hover:ring-white/35 transition-all focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
      >
        {session.user.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={session.user.image} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="h-full w-full flex items-center justify-center bg-white/10 text-xs font-semibold">
            {initial}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-[calc(100%+8px)] w-56 rounded-xl border border-white/10 bg-[#141210] shadow-[0_20px_50px_rgba(0,0,0,0.55)] overflow-hidden z-50">
          <div className="px-3.5 py-3 border-b border-white/8">
            <div className="text-sm font-medium text-white truncate">
              {session.user.name || "Account"}
            </div>
            <div className="text-[11px] text-white/35 truncate mt-0.5">{session.user.email}</div>
          </div>
          <div className="p-1.5 flex flex-col">
            <Link
              href="/profile"
              onClick={() => setOpen(false)}
              className="px-3 py-2 rounded-lg text-[13px] text-white/70 hover:bg-white/5 hover:text-white transition-colors"
            >
              Profile
            </Link>
            <Link
              href="/settings"
              onClick={() => setOpen(false)}
              className="px-3 py-2 rounded-lg text-[13px] text-white/70 hover:bg-white/5 hover:text-white transition-colors"
            >
              Settings
            </Link>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/" })}
              className="px-3 py-2 rounded-lg text-[13px] text-left text-red-300/80 hover:bg-red-500/10 hover:text-red-300 transition-colors"
            >
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 mb-8">
      <div className="min-w-0">
        {eyebrow && (
          <div className="text-[11px] uppercase tracking-[0.2em] text-white/35 mb-2 font-medium">
            {eyebrow}
          </div>
        )}
        <h1
          className="text-3xl sm:text-4xl font-semibold tracking-tight text-white leading-[1.1]"
          style={{ fontFamily: "var(--font-instrument-serif), Georgia, serif" }}
        >
          {title}
        </h1>
        {description && (
          <p className="mt-2 text-sm text-white/45 leading-relaxed max-w-lg">{description}</p>
        )}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  )
}

export function Surface({
  children,
  className = "",
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={`rounded-2xl border border-white/[0.08] bg-white/[0.03] backdrop-blur-sm ${className}`}
    >
      {children}
    </div>
  )
}
