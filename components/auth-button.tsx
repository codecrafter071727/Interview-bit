"use client"

import { signIn, signOut, useSession } from "next-auth/react"
import Link from "next/link"

export default function AuthButton({
  className = "",
  variant = "light",
}: {
  className?: string
  variant?: "light" | "dark"
}) {
  const { data: session, status } = useSession()
  const dark = variant === "dark"

  if (status === "loading") {
    return (
      <span className={`text-sm ${dark ? "text-white/35" : "text-[#8A827C]"} ${className}`}>
        …
      </span>
    )
  }

  if (session?.user) {
    return (
      <div className={`flex items-center gap-2.5 ${className}`}>
        <Link
          href="/profile"
          className={`flex items-center gap-2 rounded-full pl-0.5 pr-2.5 py-0.5 transition-colors ${
            dark ? "hover:bg-white/8" : "hover:bg-black/5"
          }`}
        >
          {session.user.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={session.user.image}
              alt=""
              className={`w-7 h-7 rounded-full ${
                dark ? "ring-1 ring-white/15" : "border border-[rgba(55,50,47,0.12)]"
              }`}
            />
          ) : (
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold ${
                dark ? "bg-white/10 text-white" : "bg-[#37322F] text-white"
              }`}
            >
              {(session.user.name || "?").slice(0, 1)}
            </span>
          )}
          <span
            className={`text-sm font-medium truncate max-w-[100px] hidden sm:inline ${
              dark ? "text-white/80" : "text-[#37322F]"
            }`}
          >
            {session.user.name?.split(" ")[0] || "Account"}
          </span>
        </Link>
        <button
          onClick={() => signOut({ callbackUrl: "/" })}
          className={`text-xs transition-colors ${
            dark ? "text-white/35 hover:text-white/70" : "text-[#8A827C] hover:text-[#37322F]"
          }`}
        >
          Sign out
        </button>
      </div>
    )
  }

  return (
    <Link
      href="/login?callbackUrl=%2Fsetup"
      className={`inline-flex h-9 items-center rounded-full border border-white/15 bg-white/[0.04] px-3.5 text-[13px] font-medium text-white/80 hover:bg-white/[0.08] hover:text-white transition-colors ${className}`}
    >
      Sign in
    </Link>
  )
}

export function GoogleSignInButton({ callbackUrl = "/setup" }: { callbackUrl?: string }) {
  return (
    <button
      type="button"
      onClick={() => signIn("google", { callbackUrl })}
      className="w-full h-12 flex items-center justify-center gap-3 bg-white border border-white/20 rounded-2xl text-[#0C0B0A] text-sm font-semibold hover:bg-white/90 transition-colors"
    >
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
      Continue with Google
    </button>
  )
}
