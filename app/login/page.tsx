"use client"

import { useState } from "react"
import { signIn } from "next-auth/react"
import Link from "next/link"

export default function LoginPage() {
  const [error, setError] = useState("")

  const handleGoogle = async () => {
    setError("")
    try {
      await signIn("google", { callbackUrl: "/setup" })
    } catch {
      setError("Google sign-in isn’t configured yet. Add GOOGLE_CLIENT_ID / SECRET in .env.local.")
    }
  }

  return (
    <div className="w-full min-h-screen bg-[#F7F5F3] flex flex-col relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 45% at 50% -5%, rgba(55,50,47,0.08), transparent 55%)",
        }}
      />

      <div className="relative z-10 w-full flex justify-center py-4 px-6 border-b border-[rgba(55,50,47,0.1)]">
        <div className="w-full max-w-[1060px] flex items-center justify-between">
          <Link href="/" className="text-[#37322F] text-lg font-medium font-sans tracking-tight">
            InterviewAI
          </Link>
        </div>
      </div>

      <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-sm flex flex-col gap-6">
          <div className="flex flex-col gap-2 text-center">
            <div className="flex items-center justify-center gap-2 mb-1">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#37322F] opacity-30" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#37322F]" />
              </span>
              <span className="text-[11px] uppercase tracking-[0.16em] text-[#8A827C] font-medium">
                Secure sign-in
              </span>
            </div>
            <h1 className="text-[#37322F] text-2xl font-semibold tracking-tight">
              Welcome back
            </h1>
            <p className="text-[#605A57] text-sm leading-relaxed">
              Sign in with Google to save interviews and pick up where you left off.
            </p>
          </div>

          <div className="rounded-2xl border border-[rgba(55,50,47,0.1)] bg-white/90 p-5 flex flex-col gap-4">
            <button
              type="button"
              onClick={handleGoogle}
              className="w-full h-12 flex items-center justify-center gap-3 bg-white border border-[rgba(55,50,47,0.15)] rounded-2xl text-[#37322F] text-sm font-medium hover:border-[#37322F] hover:bg-[#F7F5F3] transition-colors"
            >
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
                <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.2 6.1 29.4 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.3-.4-3.5z"/>
                <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.2 6.1 29.4 4 24 4 16.1 4 9.3 8.5 6.3 14.7z"/>
                <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.3 35.5 26.8 36.5 24 36.5c-5.3 0-9.7-3.4-11.3-8l-6.5 5C9.2 39.4 16 44 24 44z"/>
                <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-1.1 3.2-3.5 5.7-6.5 7.1l.1.1 6.2 5.2C36.9 39.2 44 34 44 24c0-1.2-.1-2.3-.4-3.5z"/>
              </svg>
              Continue with Google
            </button>
            {error && <p className="text-red-600 text-xs text-center">{error}</p>}
            <p className="text-[11px] text-[#8A827C] text-center leading-relaxed">
              By continuing you agree to use InterviewAI for practice interviews.
              Profiles are stored in Supabase Postgres via Prisma.
            </p>
          </div>

          <Link
            href="/setup"
            className="text-center text-[#8A827C] text-sm hover:text-[#37322F] transition-colors"
          >
            Continue as guest →
          </Link>
        </div>
      </div>
    </div>
  )
}
