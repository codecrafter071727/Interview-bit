"use client"

import { useRef, useEffect, useState } from "react"

export type AvatarState = "speaking" | "listening" | "thinking" | "idle"

interface AvatarProps {
  state: AvatarState
  className?: string
}

export default function Avatar({ state, className = "" }: AvatarProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [videoLoaded, setVideoLoaded] = useState(false)

  useEffect(() => {
    const video = videoRef.current
    if (!video || !videoLoaded) return

    if (state === "speaking") {
      video.play().catch(() => {})
    } else {
      video.pause()
      // Snap back to start so it's always ready
      video.currentTime = 0
    }
  }, [state, videoLoaded])

  const overlayClass = {
    speaking: "opacity-0",
    listening: "opacity-100",
    thinking: "opacity-100",
    idle: "opacity-100",
  }[state]

  return (
    <div className={`relative rounded-2xl overflow-hidden bg-[#1A1815] ${className}`}>
      {/* Main lipsync video */}
      <video
        ref={videoRef}
        src="/videos/interview.mp4"
        loop
        muted
        playsInline
        preload="auto"
        className="w-full h-full object-cover"
        onLoadedData={() => setVideoLoaded(true)}
        poster="/professional-man-avatar-with-beard-and-glasses-loo.jpg"
      />

      {/* State overlay for non-speaking states */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 pointer-events-none ${overlayClass}`}
      >
        {state === "listening" && <ListeningOverlay />}
        {state === "thinking" && <ThinkingOverlay />}
        {state === "idle" && <IdleOverlay />}
      </div>

      {/* State badge */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2">
        <StateBadge state={state} />
      </div>
    </div>
  )
}

function ListeningOverlay() {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-end pb-16">
      {/* Pulsing ring */}
      <div className="relative">
        <div className="w-16 h-16 rounded-full border-2 border-[#37322F]/40 animate-ping absolute inset-0" />
        <div className="w-16 h-16 rounded-full border-2 border-[#37322F]/20 flex items-center justify-center">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"
              stroke="white"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8"
              stroke="white"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </div>
  )
}

function ThinkingOverlay() {
  return (
    <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
      <div className="flex gap-2">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="w-3 h-3 rounded-full bg-white/80 animate-bounce"
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </div>
    </div>
  )
}

function IdleOverlay() {
  return (
    <div className="absolute inset-0 bg-black/10" />
  )
}

function StateBadge({ state }: { state: AvatarState }) {
  const labels = {
    speaking: { text: "Speaking", color: "bg-green-500" },
    listening: { text: "Listening", color: "bg-blue-500" },
    thinking: { text: "Thinking...", color: "bg-amber-500" },
    idle: { text: "Waiting", color: "bg-[#37322F]/60" },
  }

  const { text, color } = labels[state]

  return (
    <div
      className={`px-3 py-1 rounded-full ${color} flex items-center gap-1.5 backdrop-blur-sm`}
    >
      <div className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
      <span className="text-white text-xs font-medium">{text}</span>
    </div>
  )
}
