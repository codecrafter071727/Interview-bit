"use client"

interface MicButtonProps {
  isListening: boolean
  audioLevel: number      // 0–1
  transcript: string      // live partial transcript
  isProcessing: boolean
  onStart: () => void
  onStop: () => void
  disabled?: boolean
}

export default function MicButton({
  isListening,
  audioLevel,
  transcript,
  isProcessing,
  onStart,
  onStop,
  disabled = false,
}: MicButtonProps) {
  const bars = 7
  const baseHeight = 12
  const maxExtra = 28

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {/* Waveform + Mic Button */}
      <div className="relative flex items-center justify-center">
        {/* Outer pulse ring when listening */}
        {isListening && (
          <div className="absolute w-24 h-24 rounded-full border-2 border-red-400/40 animate-ping" />
        )}

        {/* Waveform bars around button */}
        {isListening && (
          <div className="absolute w-20 h-20 flex items-center justify-center pointer-events-none">
            <div className="flex items-center gap-[3px]">
              {Array.from({ length: bars }).map((_, i) => {
                // Create a wave effect based on audioLevel and position
                const centerOffset = Math.abs(i - Math.floor(bars / 2))
                const falloff = 1 - centerOffset / (bars / 2) * 0.4
                const heightPct = audioLevel * falloff
                const barH = baseHeight + heightPct * maxExtra
                return (
                  <div
                    key={i}
                    className="w-1 rounded-full bg-red-500 transition-all duration-75"
                    style={{ height: `${barH}px` }}
                  />
                )
              })}
            </div>
          </div>
        )}

        {/* Main mic button */}
        <button
          onClick={isListening ? onStop : onStart}
          disabled={disabled || isProcessing}
          className={`
            relative z-10 w-16 h-16 rounded-full flex items-center justify-center
            transition-all duration-200 shadow-lg
            ${isListening
              ? "bg-red-500 hover:bg-red-600 scale-110"
              : isProcessing
                ? "bg-[#C5BDB9] cursor-not-allowed"
                : "bg-[#37322F] hover:bg-[#2A2520] hover:scale-105 active:scale-95"
            }
            disabled:opacity-60
          `}
        >
          {isProcessing ? (
            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : isListening ? (
            // Stop icon
            <div className="w-5 h-5 rounded-sm bg-white" />
          ) : (
            // Mic icon
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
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
          )}
        </button>
      </div>

      {/* Status label */}
      <p className="text-xs font-medium text-[#605A57]">
        {isProcessing
          ? "Transcribing..."
          : isListening
            ? "Tap to stop recording"
            : "Tap to speak"}
      </p>

      {/* Live transcript preview */}
      {(isListening || isProcessing) && transcript && (
        <div className="w-full max-w-sm px-4 py-2 bg-[#F0EDE9] rounded-lg border border-[rgba(55,50,47,0.12)]">
          <p className="text-sm text-[#37322F] leading-relaxed italic">
            &ldquo;{transcript}&rdquo;
          </p>
        </div>
      )}
    </div>
  )
}
