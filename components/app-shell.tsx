"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import type { ReactNode } from "react"
import AuthButton from "./auth-button"

const LINKS = [
  { href: "/setup", label: "Interview" },
  { href: "/profile", label: "Profile" },
  { href: "/analytics", label: "Analytics" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/settings", label: "Settings" },
]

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
      {/* Atmosphere */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 90% 50% at 50% -15%, rgba(52,211,153,0.08), transparent 50%), radial-gradient(ellipse 40% 30% at 100% 0%, rgba(255,255,255,0.04), transparent)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.4]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
          maskImage: "linear-gradient(to bottom, black, transparent 55%)",
        }}
      />

      <header className="relative z-30 sticky top-0 border-b border-white/[0.07] bg-[#0C0B0A]/75 backdrop-blur-xl">
        <div className={`mx-auto ${maxWidth} px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4`}>
          <div className="flex items-center gap-6 min-w-0">
            <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
              <span className="relative flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#0C0B0A] text-[11px] font-bold tracking-tight group-hover:scale-105 transition-transform">
                AI
              </span>
              <span className="text-[15px] font-semibold tracking-tight hidden xs:inline sm:inline">
                InterviewAI
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-0.5">
              {LINKS.map((link) => {
                const active =
                  pathname === link.href ||
                  (link.href !== "/" && pathname.startsWith(link.href))
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`px-3 py-1.5 rounded-full text-[13px] font-medium transition-colors ${
                      active
                        ? "bg-white/10 text-white"
                        : "text-white/45 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    {link.label}
                  </Link>
                )
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <AuthButton variant="dark" />
            <Link
              href="/setup"
              className="hidden sm:inline-flex h-9 items-center px-4 rounded-full bg-white text-[#0C0B0A] text-[13px] font-semibold hover:bg-white/90 transition-colors"
            >
              Start interview
            </Link>
          </div>
        </div>

        {/* Mobile nav */}
        <div className="md:hidden border-t border-white/[0.06] px-3 py-2 flex gap-1 overflow-x-auto">
          {LINKS.map((link) => {
            const active = pathname === link.href || pathname.startsWith(link.href)
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium ${
                  active ? "bg-white/10 text-white" : "text-white/45"
                }`}
              >
                {link.label}
              </Link>
            )
          })}
        </div>
      </header>

      <main className={`relative z-10 flex-1 w-full mx-auto ${maxWidth} px-4 sm:px-6 py-8 sm:py-10`}>
        {children}
      </main>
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
