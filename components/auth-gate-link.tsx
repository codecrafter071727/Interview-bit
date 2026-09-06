"use client"

import Link from "next/link"
import { useSession } from "next-auth/react"
import type { ReactNode, ComponentProps } from "react"

/** Links into product features; sends signed-out users to login first. */
export default function AuthGateLink({
  href,
  children,
  className,
  ...rest
}: {
  href: string
  children: ReactNode
  className?: string
} & Omit<ComponentProps<typeof Link>, "href" | "children" | "className">) {
  const { data: session, status } = useSession()
  const signedIn = status === "authenticated" && Boolean(session?.user)
  const target = signedIn ? href : `/login?callbackUrl=${encodeURIComponent(href)}`

  return (
    <Link href={status === "loading" ? `/login?callbackUrl=${encodeURIComponent(href)}` : target} className={className} {...rest}>
      {children}
    </Link>
  )
}
