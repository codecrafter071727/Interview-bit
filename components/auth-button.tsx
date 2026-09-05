"use client"

import { signIn, signOut, useSession } from "next-auth/react"
import Link from "next/link"

export default function AuthButton({ className = "" }: { className?: string }) {
  const { data: session, status } = useSession()

  if (status === "loading") {
    return <span className={`text-[#8A827C] text-sm ${className}`}>…</span>
  }

  if (session?.user) {
    return (
      <div className={`flex items-center gap-3 ${className}`}>
        {session.user.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={session.user.image}
            alt=""
            className="w-7 h-7 rounded-full border border-[rgba(55,50,47,0.12)]"
          />
        ) : null}
        <span className="text-[#37322F] text-sm font-medium truncate max-w-[120px]">
          {session.user.name?.split(" ")[0] || "Account"}
        </span>
        <button
          onClick={() => signOut({ callbackUrl: "/" })}
          className="text-[#8A827C] text-xs hover:text-[#37322F] transition-colors"
        >
          Sign out
        </button>
      </div>
    )
  }

  return (
    <Link
      href="/login"
      className={`text-[rgba(49,45,43,0.70)] text-sm font-medium hover:text-[#37322F] transition-colors ${className}`}
    >
      Sign in
    </Link>
  )
}

export function GoogleSignInButton() {
  return (
    <button
      type="button"
      onClick={() => signIn("google", { callbackUrl: "/setup" })}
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
  )
}
