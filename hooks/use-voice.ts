"use client"

import { useState, useRef, useCallback, useEffect } from "react"
import { transcribeAudio, synthesizeSpeech, playAudioBuffer } from "../lib/deepgram"
import { useSettingsStore } from "../lib/store"

export type VoiceState = "idle" | "listening" | "processing" | "speaking"

interface UseVoiceReturn {
  voiceState: VoiceState
  transcript: string
  audioLevel: number        // 0–1, for waveform visualization
  startListening: (onSilence?: () => void) => Promise<void>
  stopListening: () => Promise<string>  // returns final transcript
  speak: (text: string, onEnd?: () => void) => Promise<void>
  cancelSpeech: () => void
  isSupported: boolean
  silenceCountdown: number | null  // seconds until auto-stop, null if not in final countdown
}

// ── Config ────────────────────────────────────────────────────────────────────
const SILENCE_THRESHOLD = 0.04    // rms level below this = silent
const SILENCE_DURATION_MS = 3000  // 3s of sustained silence → auto-stop
const MIN_RECORDING_MS = 1500     // never auto-stop before 1.5s (let user start speaking)
const COUNTDOWN_START_MS = 2000   // show countdown in the last 1s (when 2s elapsed of silence)

export function useVoice(): UseVoiceReturn {
  const { deepgramKey } = useSettingsStore()

  const [voiceState, setVoiceState] = useState<VoiceState>("idle")
  const [transcript, setTranscript] = useState("")
  const [audioLevel, setAudioLevel] = useState(0)
  const [silenceCountdown, setSilenceCountdown] = useState<number | null>(null)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const audioContextRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const animFrameRef = useRef<number>(0)
  const cancelSpeechRef = useRef<(() => void) | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  // Silence detection — refs so no extra re-renders on every frame
  const silentSinceRef = useRef<number | null>(null)  // timestamp when silence started
  const recordingStartRef = useRef<number>(0)
  const onSilenceRef = useRef<(() => void) | null>(null)
  const autoStopFiredRef = useRef(false)

  const isSupported =
    typeof window !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined"

  // ── Audio level animation + silence detection ─────────────────────────────

  const startAudioLevelAnimation = useCallback((stream: MediaStream) => {
    const ctx = new AudioContext()
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 256
    const source = ctx.createMediaStreamSource(stream)
    source.connect(analyser)
    audioContextRef.current = ctx
    analyserRef.current = analyser

    const dataArray = new Uint8Array(analyser.frequencyBinCount)

    function tick() {
      analyser.getByteFrequencyData(dataArray)
      const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length
      const level = Math.min(1, avg / 128)
      setAudioLevel(level)

      // ── Silence detection logic ──────────────────────────────────────────
      const now = Date.now()
      const elapsed = now - recordingStartRef.current

      if (elapsed > MIN_RECORDING_MS && onSilenceRef.current && !autoStopFiredRef.current) {
        if (level < SILENCE_THRESHOLD) {
          // Start or continue silence window
          if (silentSinceRef.current === null) {
            silentSinceRef.current = now
          }
          const silentDuration = now - silentSinceRef.current

          // Show countdown in the last second before auto-stop
          if (silentDuration >= COUNTDOWN_START_MS) {
            const remaining = Math.ceil((SILENCE_DURATION_MS - silentDuration) / 1000)
            setSilenceCountdown(remaining > 0 ? remaining : 0)
          }

          // Auto-stop after SILENCE_DURATION_MS
          if (silentDuration >= SILENCE_DURATION_MS) {
            autoStopFiredRef.current = true
            setSilenceCountdown(null)
            const cb = onSilenceRef.current
            onSilenceRef.current = null
            cb()          // fire — this will call stopListening() in the interview page
            return        // exit tick loop — recorder is stopping
          }
        } else {
          // Voice detected — reset silence window + countdown
          silentSinceRef.current = null
          setSilenceCountdown(null)
        }
      }

      animFrameRef.current = requestAnimationFrame(tick)
    }

    tick()
  }, [])

  const stopAudioLevelAnimation = useCallback(() => {
    cancelAnimationFrame(animFrameRef.current)
    setAudioLevel(0)
    setSilenceCountdown(null)
    silentSinceRef.current = null
    try {
      audioContextRef.current?.close()
    } catch {
      // ignore
    }
    audioContextRef.current = null
    analyserRef.current = null
  }, [])

  // ── startListening — accepts optional auto-stop callback ──────────────────

  const startListening = useCallback(async (onSilence?: () => void) => {
    if (!isSupported) return

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      audioChunksRef.current = []
      setTranscript("")

      // Reset silence tracking
      silentSinceRef.current = null
      recordingStartRef.current = Date.now()
      autoStopFiredRef.current = false
      onSilenceRef.current = onSilence ?? null

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm"

      const recorder = new MediaRecorder(stream, { mimeType })
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data)
      }

      recorder.start(100)
      setVoiceState("listening")
      startAudioLevelAnimation(stream)
    } catch (err) {
      console.error("Mic access denied:", err)
      setVoiceState("idle")
    }
  }, [isSupported, startAudioLevelAnimation])

  // ── stopListening — manual or called by silence auto-stop ─────────────────

  const stopListening = useCallback(async (): Promise<string> => {
    // Cancel any pending auto-stop so it doesn't double-fire
    onSilenceRef.current = null
    silentSinceRef.current = null
    setSilenceCountdown(null)

    return new Promise((resolve) => {
      const recorder = mediaRecorderRef.current
      if (!recorder || recorder.state === "inactive") {
        resolve(transcript)
        return
      }

      recorder.onstop = async () => {
        stopAudioLevelAnimation()
        streamRef.current?.getTracks().forEach((t) => t.stop())
        setVoiceState("processing")

        try {
          const audioBlob = new Blob(audioChunksRef.current, {
            type: recorder.mimeType,
          })
          const text = await transcribeAudio(audioBlob, deepgramKey)
          setTranscript(text)
          setVoiceState("idle")
          resolve(text)
        } catch (err) {
          console.error("STT error:", err)
          setVoiceState("idle")
          resolve("")
        }
      }

      recorder.stop()
    })
  }, [deepgramKey, stopAudioLevelAnimation, transcript])

  // ── speak ─────────────────────────────────────────────────────────────────

  const speak = useCallback(
    async (text: string, onEnd?: () => void) => {
      cancelSpeechRef.current?.()
      setVoiceState("speaking")

      try {
        if (!deepgramKey) {
          const utt = new SpeechSynthesisUtterance(text)
          utt.onend = () => {
            setVoiceState("idle")
            onEnd?.()
          }
          window.speechSynthesis.speak(utt)
          cancelSpeechRef.current = () => {
            window.speechSynthesis.cancel()
            setVoiceState("idle")
          }
          return
        }

        const buffer = await synthesizeSpeech(text, deepgramKey, "aura-asteria-en")
        const cancel = playAudioBuffer(buffer, () => {
          setVoiceState("idle")
          onEnd?.()
        })
        cancelSpeechRef.current = () => {
          cancel()
          setVoiceState("idle")
        }
      } catch (err) {
        console.error("TTS error:", err)
        setVoiceState("idle")
        onEnd?.()
      }
    },
    [deepgramKey]
  )

  const cancelSpeech = useCallback(() => {
    cancelSpeechRef.current?.()
    setVoiceState("idle")
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      onSilenceRef.current = null
      cancelSpeechRef.current?.()
      stopAudioLevelAnimation()
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [stopAudioLevelAnimation])

  return {
    voiceState,
    transcript,
    audioLevel,
    silenceCountdown,
    startListening,
    stopListening,
    speak,
    cancelSpeech,
    isSupported,
  }
}
