"use client"

import { useState, useRef, useCallback, useEffect } from "react"
import { synthesizeSpeech, playAudioBuffer } from "../lib/deepgram"
import { useSettingsStore } from "../lib/store"

export type VoiceState = "idle" | "listening" | "processing" | "speaking"

interface UseVoiceReturn {
  voiceState: VoiceState
  transcript: string
  interimTranscript: string
  audioLevel: number
  startListening: (onSilence?: () => void) => Promise<void>
  stopListening: () => Promise<string>
  speak: (text: string, opts?: { onStart?: () => void; onEnd?: () => void }) => Promise<void>
  cancelSpeech: () => void
  isSupported: boolean
  silenceCountdown: number | null
}

const SILENCE_THRESHOLD = 0.035
const SILENCE_DURATION_MS = 2800
const MIN_RECORDING_MS = 1800
const COUNTDOWN_START_MS = 1800
const TARGET_SAMPLE_RATE = 16000

function downsampleTo16k(input: Float32Array, inputSampleRate: number): Int16Array {
  if (inputSampleRate === TARGET_SAMPLE_RATE) {
    const out = new Int16Array(input.length)
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]))
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff
    }
    return out
  }

  const ratio = inputSampleRate / TARGET_SAMPLE_RATE
  const newLength = Math.floor(input.length / ratio)
  const result = new Int16Array(newLength)
  let offsetResult = 0
  let offsetBuffer = 0
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.floor((offsetResult + 1) * ratio)
    let accum = 0
    let count = 0
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
      accum += input[i]
      count++
    }
    const sample = count > 0 ? accum / count : 0
    const s = Math.max(-1, Math.min(1, sample))
    result[offsetResult] = s < 0 ? s * 0x8000 : s * 0x7fff
    offsetResult++
    offsetBuffer = nextOffsetBuffer
  }
  return result
}

export function useVoice(): UseVoiceReturn {
  const { deepgramKey } = useSettingsStore()

  const [voiceState, setVoiceState] = useState<VoiceState>("idle")
  const [transcript, setTranscript] = useState("")
  const [interimTranscript, setInterimTranscript] = useState("")
  const [audioLevel, setAudioLevel] = useState(0)
  const [silenceCountdown, setSilenceCountdown] = useState<number | null>(null)

  const audioContextRef = useRef<AudioContext | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null)
  const animFrameRef = useRef<number>(0)
  const cancelSpeechRef = useRef<(() => void) | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const socketRef = useRef<WebSocket | null>(null)
  const finalPartsRef = useRef<string[]>([])
  const interimRef = useRef("")
  const listeningActiveRef = useRef(false)

  const silentSinceRef = useRef<number | null>(null)
  const recordingStartRef = useRef<number>(0)
  const onSilenceRef = useRef<(() => void) | null>(null)
  const autoStopFiredRef = useRef(false)
  const stopResolverRef = useRef<((text: string) => void) | null>(null)

  const isSupported =
    typeof window !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof AudioContext !== "undefined"

  const stopAudioGraph = useCallback(() => {
    cancelAnimationFrame(animFrameRef.current)
    setAudioLevel(0)
    setSilenceCountdown(null)
    silentSinceRef.current = null
    try {
      processorRef.current?.disconnect()
      sourceRef.current?.disconnect()
      audioContextRef.current?.close()
    } catch {
      // ignore
    }
    processorRef.current = null
    sourceRef.current = null
    audioContextRef.current = null
  }, [])

  const closeSocket = useCallback(() => {
    const socket = socketRef.current
    socketRef.current = null
    if (!socket) return
    try {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "CloseStream" }))
      }
      socket.close()
    } catch {
      // ignore
    }
  }, [])

  const finalizeTranscript = useCallback(() => {
    const finals = finalPartsRef.current.join(" ").replace(/\s+/g, " ").trim()
    const interim = interimRef.current.trim()
    return finals || interim
  }, [])

  const startListening = useCallback(
    async (onSilence?: () => void) => {
      if (!isSupported) return
      if (listeningActiveRef.current) return
      if (!deepgramKey) {
        console.error("Deepgram key missing — voice listening requires it for live captions.")
        return
      }

      try {
        cancelSpeechRef.current?.()
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            channelCount: 1,
          },
        })
        streamRef.current = stream
        finalPartsRef.current = []
        interimRef.current = ""
        setTranscript("")
        setInterimTranscript("")
        silentSinceRef.current = null
        recordingStartRef.current = Date.now()
        autoStopFiredRef.current = false
        onSilenceRef.current = onSilence ?? null
        listeningActiveRef.current = true

        const params = new URLSearchParams({
          model: "nova-2",
          language: "en",
          smart_format: "true",
          interim_results: "true",
          endpointing: "400",
          encoding: "linear16",
          sample_rate: String(TARGET_SAMPLE_RATE),
          channels: "1",
        })

        const socket = new WebSocket(
          `wss://api.deepgram.com/v1/listen?${params.toString()}`,
          ["token", deepgramKey]
        )
        socketRef.current = socket
        socket.binaryType = "arraybuffer"

        socket.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data as string)
            const alt = data?.channel?.alternatives?.[0]
            const text = (alt?.transcript as string | undefined)?.trim() ?? ""
            if (!text) return

            if (data.is_final) {
              finalPartsRef.current.push(text)
              interimRef.current = ""
              const joined = finalPartsRef.current.join(" ").replace(/\s+/g, " ").trim()
              setTranscript(joined)
              setInterimTranscript("")
            } else {
              interimRef.current = text
              setInterimTranscript(text)
            }
          } catch {
            // ignore malformed frames
          }
        }

        socket.onerror = () => {
          console.error("Deepgram live socket error")
        }

        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error("Deepgram WS timeout")), 8000)
          socket.onopen = () => {
            clearTimeout(timeout)
            resolve()
          }
          socket.onclose = () => {
            clearTimeout(timeout)
            // If closed before open, reject; after open it's fine
          }
        })

        const audioCtx = new AudioContext()
        audioContextRef.current = audioCtx
        if (audioCtx.state === "suspended") await audioCtx.resume()

        const source = audioCtx.createMediaStreamSource(stream)
        sourceRef.current = source
        const processor = audioCtx.createScriptProcessor(4096, 1, 1)
        processorRef.current = processor

        const analyser = audioCtx.createAnalyser()
        analyser.fftSize = 256
        source.connect(analyser)
        source.connect(processor)
        // Keep processor alive without playing mic into speakers
        const zeroGain = audioCtx.createGain()
        zeroGain.gain.value = 0
        processor.connect(zeroGain)
        zeroGain.connect(audioCtx.destination)

        const dataArray = new Uint8Array(analyser.frequencyBinCount)

        processor.onaudioprocess = (e) => {
          if (!listeningActiveRef.current) return
          const input = e.inputBuffer.getChannelData(0)
          const pcm = downsampleTo16k(input, audioCtx.sampleRate)
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(pcm.buffer)
          }

          analyser.getByteFrequencyData(dataArray)
          const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length
          const level = Math.min(1, avg / 128)
          setAudioLevel(level)

          const now = Date.now()
          const elapsed = now - recordingStartRef.current
          if (elapsed > MIN_RECORDING_MS && onSilenceRef.current && !autoStopFiredRef.current) {
            if (level < SILENCE_THRESHOLD) {
              if (silentSinceRef.current === null) silentSinceRef.current = now
              const silentDuration = now - silentSinceRef.current
              if (silentDuration >= COUNTDOWN_START_MS) {
                const remaining = Math.ceil((SILENCE_DURATION_MS - silentDuration) / 1000)
                setSilenceCountdown(remaining > 0 ? remaining : 0)
              }
              if (silentDuration >= SILENCE_DURATION_MS) {
                autoStopFiredRef.current = true
                setSilenceCountdown(null)
                const cb = onSilenceRef.current
                onSilenceRef.current = null
                cb?.()
              }
            } else {
              silentSinceRef.current = null
              setSilenceCountdown(null)
            }
          }
        }

        setVoiceState("listening")
      } catch (err) {
        console.error("Mic / live STT failed:", err)
        listeningActiveRef.current = false
        closeSocket()
        stopAudioGraph()
        streamRef.current?.getTracks().forEach((t) => t.stop())
        streamRef.current = null
        setVoiceState("idle")
      }
    },
    [isSupported, deepgramKey, closeSocket, stopAudioGraph]
  )

  const stopListening = useCallback(async (): Promise<string> => {
    onSilenceRef.current = null
    silentSinceRef.current = null
    setSilenceCountdown(null)

    if (!listeningActiveRef.current) {
      return finalizeTranscript()
    }

    listeningActiveRef.current = false
    setVoiceState("processing")

    return new Promise((resolve) => {
      stopResolverRef.current = resolve
      const socket = socketRef.current

      const finish = () => {
        stopAudioGraph()
        streamRef.current?.getTracks().forEach((t) => t.stop())
        streamRef.current = null
        closeSocket()
        const text = finalizeTranscript()
        setTranscript(text)
        setInterimTranscript("")
        setVoiceState("idle")
        const resolver = stopResolverRef.current
        stopResolverRef.current = null
        resolver?.(text)
      }

      if (socket && socket.readyState === WebSocket.OPEN) {
        try {
          socket.send(JSON.stringify({ type: "CloseStream" }))
        } catch {
          // ignore
        }
        // Give Deepgram a moment to flush finals
        const t = setTimeout(finish, 350)
        socket.onclose = () => {
          clearTimeout(t)
          finish()
        }
      } else {
        finish()
      }
    })
  }, [closeSocket, stopAudioGraph, finalizeTranscript])

  const speak = useCallback(
    async (text: string, opts?: { onStart?: () => void; onEnd?: () => void }) => {
      const onStart = opts?.onStart
      const onEnd = opts?.onEnd
      cancelSpeechRef.current?.()
      // Don't listen while interviewer is speaking
      if (listeningActiveRef.current) {
        await stopListening()
      }
      setVoiceState("speaking")

      try {
        if (!deepgramKey) {
          const utt = new SpeechSynthesisUtterance(text)
          utt.onstart = () => onStart?.()
          utt.onend = () => {
            setVoiceState("idle")
            onEnd?.()
          }
          utt.onerror = () => {
            setVoiceState("idle")
            onStart?.() // still reveal transcript if TTS fails mid-way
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
        const cancel = playAudioBuffer(
          buffer,
          () => {
            setVoiceState("idle")
            onEnd?.()
          },
          () => onStart?.()
        )
        cancelSpeechRef.current = () => {
          cancel()
          setVoiceState("idle")
        }
      } catch (err) {
        console.error("TTS error:", err)
        // Reveal + continue even if TTS fails — don't leave transcript stuck hidden
        onStart?.()
        setVoiceState("idle")
        onEnd?.()
      }
    },
    [deepgramKey, stopListening]
  )

  const cancelSpeech = useCallback(() => {
    cancelSpeechRef.current?.()
    setVoiceState("idle")
  }, [])

  useEffect(() => {
    return () => {
      onSilenceRef.current = null
      listeningActiveRef.current = false
      cancelSpeechRef.current?.()
      closeSocket()
      stopAudioGraph()
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [closeSocket, stopAudioGraph])

  return {
    voiceState,
    transcript,
    interimTranscript,
    audioLevel,
    silenceCountdown,
    startListening,
    stopListening,
    speak,
    cancelSpeech,
    isSupported,
  }
}
