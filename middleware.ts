import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

/** Paths that require a signed-in session cookie. */
const PROTECTED_PREFIXES = [
  "/setup",
  "/interview",
  "/profile",
  "/analytics",
  "/settings",
  "/report",
]

function hasSessionCookie(req: NextRequest): boolean {
  return Boolean(
    req.cookies.get("authjs.session-token")?.value ||
      req.cookies.get("__Secure-authjs.session-token")?.value ||
      req.cookies.get("next-auth.session-token")?.value ||
      req.cookies.get("__Secure-next-auth.session-token")?.value
  )
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )
  if (!isProtected) return NextResponse.next()

  if (hasSessionCookie(req)) return NextResponse.next()

  const login = req.nextUrl.clone()
  login.pathname = "/login"
  login.search = ""
  login.searchParams.set("callbackUrl", `${pathname}${req.nextUrl.search}`)
  return NextResponse.redirect(login)
}

export const config = {
  matcher: [
    "/setup",
    "/setup/:path*",
    "/interview",
    "/interview/:path*",
    "/profile",
    "/profile/:path*",
    "/analytics",
    "/analytics/:path*",
    "/settings",
    "/settings/:path*",
    "/report",
    "/report/:path*",
  ],
}
