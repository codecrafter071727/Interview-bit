"use client"

import { useRef, useEffect, useState } from "react"

export type AvatarState = "speaking" | "listening" | "thinking" | "idle"

interface AvatarProps {
  state: AvatarState
  className?: string
  /** 0–1 mic level — drives listening ring */
  audioLevel?: number
}

const THINKING_LINES = [
  "Weighing your answer…",
  "Checking depth…",
  "Looking for a follow-up…",
  "Connecting the dots…",
  "Framing the next ask…",
]

export default function Avatar({ state, className = "", audioLevel = 0 }: AvatarProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [videoLoaded, setVideoLoaded] = useState(false)
  const [thinkLine, setThinkLine] = useState(0)

  useEffect(() => {
    const video = videoRef.current
    if (!video || !videoLoaded) return

    if (state === "speaking" || state === "thinking") {
      video.playbackRate = state === "thinking" ? 0.55 : 1
      video.play().catch(() => {})
    } else {
      video.pause()
      video.currentTime = 0
      video.playbackRate = 1
    }
  }, [state, videoLoaded])

  useEffect(() => {
    if (state !== "thinking") return
    setThinkLine(0)
    const id = setInterval(() => {
      setThinkLine((i) => (i + 1) % THINKING_LINES.length)
    }, 2200)
    return () => clearInterval(id)
  }, [state])

  const ringScale = 1 + Math.min(1, audioLevel) * 0.55
  const ringOpacity = 0.25 + Math.min(1, audioLevel) * 0.65

  return (
    <div className={`relative overflow-hidden bg-[#1A1815] ${className}`}>
      {/* Soft vignette / room light */}
      <div
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{
          background:
            "radial-gradient(ellipse 70% 60% at 50% 40%, transparent 30%, rgba(0,0,0,0.45) 100%)",
        }}
      />

      {/* Camera push-in when speaking */}
      <div
        className="absolute inset-0 transition-transform duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
        style={{
          transform:
            state === "speaking"
              ? "scale(1.08) translateY(-1.5%)"
              : state === "thinking"
                ? "scale(1.03)"
                : "scale(1)",
        }}
      >
        <video
          ref={videoRef}
          src="/videos/interview.mp4"
          loop
          muted
          playsInline
          preload="auto"
          className={`w-full h-full object-cover transition-[filter] duration-700 ${
            state === "thinking" ? "brightness-[0.72] saturate-[0.85]" : "brightness-100"
          }`}
          onLoadedData={() => setVideoLoaded(true)}
          poster="/professional-man-avatar-with-beard-and-glasses-loo.jpg"
        />
      </div>

      {/* Listening — mic-synced rings */}
      {state === "listening" && (
        <div className="absolute inset-0 z-[2] pointer-events-none flex items-end justify-center pb-14">
          <div className="relative flex items-center justify-center">
            <div
              className="absolute rounded-full border border-white/30 transition-transform duration-75"
              style={{
                width: 88,
                height: 88,
                transform: `scale(${ringScale})`,
                opacity: ringOpacity,
              }}
            />
            <div
              className="absolute rounded-full border border-emerald-300/40 transition-transform duration-100"
              style={{
                width: 112,
                height: 112,
                transform: `scale(${1 + Math.min(1, audioLevel) * 0.35})`,
                opacity: 0.15 + Math.min(1, audioLevel) * 0.45,
              }}
            />
            <div className="relative w-14 h-14 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"
                  stroke="white"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8"
                  stroke="white"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>
        </div>
      )}

      {/* Thinking — alive, not a dead pause */}
      {state === "thinking" && (
        <div className="absolute inset-0 z-[2] pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/20 to-transparent" />
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5">
            <div className="relative w-20 h-20">
              <div
                className="absolute inset-0 rounded-full border border-white/20"
                style={{ animation: "spin 6s linear infinite" }}
              />
              <div
                className="absolute inset-2 rounded-full border border-dashed border-amber-200/30"
                style={{ animation: "spin 10s linear infinite reverse" }}
              />
              <div className="absolute inset-0 flex items-center justify-center gap-1.5">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="w-2 h-2 rounded-full bg-amber-100/90 animate-pulse"
                    style={{ animationDelay: `${i * 0.18}s` }}
                  />
                ))}
              </div>
            </div>
            <p
              key={thinkLine}
              className="text-white/80 text-sm font-medium tracking-wide transition-opacity duration-300"
            >
              {THINKING_LINES[thinkLine]}
            </p>
          </div>
        </div>
      )}

      {/* State badge */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-[3]">
        <StateBadge state={state} audioLevel={audioLevel} />
      </div>
    </div>
  )
}

function StateBadge({ state, audioLevel }: { state: AvatarState; audioLevel: number }) {
  const labels = {
    speaking: { text: "Speaking", color: "bg-emerald-500/90" },
    listening: { text: audioLevel > 0.08 ? "Hearing you" : "Listening", color: "bg-sky-500/90" },
    thinking: { text: "Thinking", color: "bg-amber-500/90" },
    idle: { text: "Ready", color: "bg-white/20" },
  }
  const { text, color } = labels[state]

  return (
    <div className={`px-3 py-1.5 rounded-full ${color} flex items-center gap-1.5 backdrop-blur-md shadow-lg`}>
      <div className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
      <span className="text-white text-xs font-medium tracking-wide">{text}</span>
    </div>
  )
}
