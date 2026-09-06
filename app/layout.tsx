import type React from "react"
import type { Metadata } from "next"
import { Inter, Instrument_Serif } from "next/font/google"
import AuthSessionProvider from "../components/auth-session-provider"
import "./globals.css"

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  axes: ["opsz"],
})

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  variable: "--font-instrument-serif",
  style: ["italic"],
  weight: ["400"],
  display: "swap",
})

export const metadata: Metadata = {
  title: "InterviewAI | Practice with AI Interviewers Built on Your Resume",
  description:
    "Adaptive AI interviewers that learn from your resume, ask dynamic follow-up questions, and give brutally honest feedback. Ace your next interview.",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-touch-icon.png" }],
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${instrumentSerif.variable}`} style={{ background: "#000", color: "#fff" }}>
      <body style={{ background: "#000", color: "#fff", margin: 0 }}>
        <AuthSessionProvider>{children}</AuthSessionProvider>
      </body>
    </html>
  )
}
