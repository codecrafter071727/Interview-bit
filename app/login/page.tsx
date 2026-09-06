"use client"

import { Suspense, useEffect, useState } from "react"
import { signIn, useSession } from "next-auth/react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.2 6.1 29.4 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.3-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 16 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.2 6.1 29.4 4 24 4 16.1 4 9.3 8.5 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.3 35.5 26.8 36.5 24 36.5c-5.3 0-9.7-3.4-11.3-8l-6.5 5C9.2 39.4 16 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-1.1 3.2-3.5 5.7-6.5 7.1l.1.1 6.2 5.2C36.9 39.2 44 34 44 24c0-1.2-.1-2.3-.4-3.5z"
      />
    </svg>
  )
}

function safeCallbackUrl(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/setup"
  return raw
}

function LoginForm() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const { status } = useSession()
  const callbackUrl = safeCallbackUrl(searchParams.get("callbackUrl"))
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (status === "authenticated") {
      router.replace(callbackUrl)
    }
  }, [status, router, callbackUrl])

  useEffect(() => {
    const err = searchParams.get("error")
    if (!err) return
    if (err === "Configuration") {
      setError("Sign-in isn’t configured on this server yet. Contact support if this persists.")
    } else if (err === "OAuthSignin" || err === "OAuthCallback" || err === "OAuthAccountNotLinked") {
      setError("Google sign-in failed. Please try again in a moment.")
    } else if (err === "AccessDenied") {
      setError("Access denied. Try another Google account.")
    } else {
      setError("Something went wrong signing in. Please try again.")
    }
  }, [searchParams])

  const handleGoogle = async () => {
    setError("")
    setLoading(true)
    try {
      const res = await signIn("google", { callbackUrl, redirect: false })
      if (!res) {
        setError("Couldn’t reach the auth service. Refresh and try again.")
        return
      }
      if (res.error) {
        setError(
          res.error === "Configuration"
            ? "Sign-in isn’t configured on this server yet."
            : "Google sign-in failed. Please try again."
        )
        return
      }
      if (res.url) {
        window.location.href = res.url
      }
    } catch {
      setError("Couldn’t start Google sign-in. Check your connection and try again.")
    } finally {
      setLoading(false)
    }
  }

  if (status === "authenticated" || status === "loading") {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-white/45 text-sm">
        <span className="h-5 w-5 rounded-full border-2 border-white/20 border-t-emerald-400 animate-spin" />
        {status === "authenticated" ? "Taking you in…" : "Checking session…"}
      </div>
    )
  }

  return (
    <div className="w-full max-w-[400px] flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <div className="inline-flex items-center gap-2 self-start rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          <span className="text-[11px] uppercase tracking-[0.14em] text-white/45 font-medium">
            Sign in required
          </span>
        </div>
        <h1 className="text-[2rem] sm:text-[2.35rem] font-semibold tracking-[-0.03em] text-white leading-[1.15]">
          Welcome to InterviewAI
        </h1>
        <p className="text-white/50 text-[15px] leading-relaxed">
          Sign in to run mock interviews, save reports, and track your progress. One tap with Google.
        </p>
      </div>

      <div className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-5 sm:p-6 backdrop-blur-xl shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
        <button
          type="button"
          onClick={handleGoogle}
          disabled={loading}
          className="w-full h-12 flex items-center justify-center gap-3 rounded-2xl bg-white text-[#0C0B0A] text-sm font-semibold hover:bg-white/90 transition-colors disabled:opacity-60"
        >
          <GoogleIcon />
          {loading ? "Redirecting…" : "Continue with Google"}
        </button>

        {error && (
          <p className="mt-4 text-red-300/90 text-xs text-center leading-relaxed px-1">{error}</p>
        )}

        <div className="mt-5 pt-5 border-t border-white/[0.06] flex flex-col gap-2.5">
          {[
            "Resume-aware interview plans",
            "Voice practice with live captions",
            "Evidence-backed score reports",
          ].map((item) => (
            <div key={item} className="flex items-center gap-2.5 text-[13px] text-white/55">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300 text-[10px]">
                ✓
              </span>
              {item}
            </div>
          ))}
        </div>
      </div>

      <p className="text-center text-[12px] text-white/30 leading-relaxed">
        By continuing you agree to use InterviewAI for personal interview practice.
        We only request your Google name, email, and profile photo.
      </p>
    </div>
  )
}

export default function LoginPage() {
  return (
    <div className="relative min-h-dvh w-full bg-[#0C0B0A] text-white overflow-hidden flex flex-col">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 50% at 15% 20%, rgba(52,211,153,0.12), transparent 55%), radial-gradient(ellipse 60% 45% at 90% 80%, rgba(255,255,255,0.04), transparent 50%)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage: "radial-gradient(ellipse 70% 60% at 50% 40%, black, transparent)",
        }}
      />

      <header className="relative z-10 flex items-center justify-between px-5 sm:px-8 py-5">
        <Link href="/" className="flex items-center gap-2.5 group">
          <span className="h-8 w-8 rounded-[10px] bg-gradient-to-br from-white to-white/80 text-[#0C0B0A] flex items-center justify-center shadow-[0_0_0_1px_rgba(255,255,255,0.12)]">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6L12 3z"
                fill="currentColor"
              />
            </svg>
          </span>
          <span className="text-[15px] font-semibold tracking-[-0.02em]">InterviewAI</span>
        </Link>
        <Link
          href="/"
          className="text-[13px] text-white/40 hover:text-white/80 transition-colors"
        >
          ← Back home
        </Link>
      </header>

      <div className="relative z-10 flex-1 grid lg:grid-cols-2 items-stretch">
        <div className="hidden lg:flex flex-col justify-between px-10 xl:px-16 py-12 border-r border-white/[0.06]">
          <div className="max-w-md">
            <p className="text-[11px] uppercase tracking-[0.16em] text-emerald-300/70 font-medium mb-4">
              Mock interviews that feel real
            </p>
            <h2 className="text-3xl xl:text-4xl font-semibold tracking-[-0.03em] leading-tight text-white/95">
              Practice until the real interview feels familiar.
            </h2>
            <p className="mt-4 text-white/45 text-[15px] leading-relaxed">
              Upload your resume, pick a persona, and talk through rounds with an AI interviewer that
              follows up on what you actually said.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 max-w-md">
            {[
              { k: "7", l: "Difficulty levels" },
              { k: "3", l: "Interviewer personas" },
              { k: "∞", l: "Practice rounds" },
            ].map((stat) => (
              <div
                key={stat.l}
                className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-4"
              >
                <div className="text-xl font-semibold text-white tabular-nums">{stat.k}</div>
                <div className="text-[11px] text-white/40 mt-1 leading-snug">{stat.l}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-center px-5 sm:px-8 py-12 sm:py-16">
          <Suspense
            fallback={
              <div className="text-white/40 text-sm flex items-center gap-2">
                <span className="h-4 w-4 rounded-full border-2 border-white/20 border-t-emerald-400 animate-spin" />
                Loading…
              </div>
            }
          >
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </div>
  )
}
