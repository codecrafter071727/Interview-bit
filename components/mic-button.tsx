"use client"

interface MicButtonProps {
  isListening: boolean
  audioLevel: number
  transcript: string
  interimTranscript?: string
  isProcessing: boolean
  silenceCountdown?: number | null
  onStart: () => void
  onStop: () => void
  disabled?: boolean
  autoMode?: boolean
  variant?: "light" | "dark"
}

export default function MicButton({
  isListening,
  audioLevel,
  transcript,
  interimTranscript = "",
  isProcessing,
  silenceCountdown = null,
  onStart,
  onStop,
  disabled = false,
  autoMode = false,
  variant = "light",
}: MicButtonProps) {
  const bars = 7
  const baseHeight = 12
  const maxExtra = 28
  const liveText = [transcript, interimTranscript].filter(Boolean).join(" ").trim()
  const dark = variant === "dark"

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="relative flex items-center justify-center">
        {isListening && (
          <div className="absolute w-24 h-24 rounded-full border-2 border-red-400/40 animate-ping" />
        )}

        {isListening && (
          <div className="absolute w-20 h-20 flex items-center justify-center pointer-events-none">
            <div className="flex items-center gap-[3px]">
              {Array.from({ length: bars }).map((_, i) => {
                const centerOffset = Math.abs(i - Math.floor(bars / 2))
                const falloff = 1 - (centerOffset / (bars / 2)) * 0.4
                const heightPct = audioLevel * falloff
                const barH = baseHeight + heightPct * maxExtra
                return (
                  <div
                    key={i}
                    className="w-1 rounded-full bg-red-400 transition-all duration-75"
                    style={{ height: `${barH}px` }}
                  />
                )
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={isListening ? onStop : onStart}
          disabled={disabled || isProcessing}
          aria-label={isListening ? "Finish answering" : "Start speaking"}
          className={`
            relative z-10 w-16 h-16 rounded-full flex items-center justify-center
            transition-all duration-200 shadow-lg
            ${
              isListening
                ? "bg-red-500 hover:bg-red-600 scale-110"
                : isProcessing
                  ? dark
                    ? "bg-white/20 cursor-not-allowed"
                    : "bg-[#C5BDB9] cursor-not-allowed"
                  : dark
                    ? "bg-white text-[#1A1815] hover:bg-white/90 hover:scale-105"
                    : "bg-[#37322F] hover:bg-[#2A2520] hover:scale-105 active:scale-95"
            }
            disabled:opacity-60
          `}
        >
          {isProcessing ? (
            <div
              className={`w-5 h-5 border-2 rounded-full animate-spin ${
                dark ? "border-white/30 border-t-white" : "border-white/30 border-t-white"
              }`}
            />
          ) : isListening ? (
            <div className="w-5 h-5 rounded-sm bg-white" />
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"
                stroke={dark ? "#1A1815" : "white"}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8"
                stroke={dark ? "#1A1815" : "white"}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </button>
      </div>

      <p className={`text-xs font-medium ${dark ? "text-white/55" : "text-[#605A57]"}`}>
        {isProcessing
          ? "Wrapping up your answer…"
          : isListening
            ? silenceCountdown != null
              ? `Silence detected — submitting in ${silenceCountdown}s`
              : autoMode
                ? "Listening — speak naturally"
                : "Listening — tap mic or I’m done when finished"
            : autoMode
              ? "Mic opens automatically after each question"
              : "Tap to speak"}
      </p>

      {(isListening || isProcessing) && (
        <div
          className={`w-full max-w-md px-4 py-3 rounded-xl min-h-[3.5rem] border ${
            dark
              ? "bg-white/8 border-white/12 backdrop-blur-md"
              : "bg-[#F0EDE9] border-[rgba(55,50,47,0.12)]"
          }`}
        >
          <div
            className={`text-[10px] uppercase tracking-[0.14em] mb-1 ${
              dark ? "text-white/40" : "text-[#8A827C]"
            }`}
          >
            Live captions
          </div>
          {liveText ? (
            <p className={`text-sm leading-relaxed ${dark ? "text-white/90" : "text-[#37322F]"}`}>
              {transcript}
              {interimTranscript ? (
                <span className={dark ? "text-white/50" : "text-[#605A57]/80"}> {interimTranscript}</span>
              ) : null}
              <span
                className={`inline-block w-[5px] h-[13px] ml-0.5 align-middle animate-pulse ${
                  dark ? "bg-white/50" : "bg-[#37322F]/50"
                }`}
              />
            </p>
          ) : (
            <p className={`text-sm italic ${dark ? "text-white/30" : "text-[#C5BDB9]"}`}>
              Waiting for your voice…
            </p>
          )}
        </div>
      )}

      {isListening && (
        <button
          type="button"
          onClick={onStop}
          disabled={disabled}
          className={`w-full max-w-md h-12 rounded-2xl text-sm font-semibold transition-colors shadow-sm ${
            dark
              ? "bg-white text-[#1A1815] hover:bg-white/90"
              : "bg-[#37322F] text-white hover:bg-[#2A2520]"
          }`}
        >
          I’m done answering
        </button>
      )}
    </div>
  )
}
