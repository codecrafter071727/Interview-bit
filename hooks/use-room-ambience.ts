"use client"

import { useEffect, useRef } from "react"

/** Soft office-room bed: filtered noise + quiet tone. No external audio file. */
export function useRoomAmbience(enabled: boolean, volume = 0.045) {
  const ctxRef = useRef<AudioContext | null>(null)
  const masterRef = useRef<GainNode | null>(null)

  useEffect(() => {
    if (!enabled) {
      try {
        masterRef.current?.gain.setTargetAtTime(0, ctxRef.current?.currentTime ?? 0, 0.2)
        void ctxRef.current?.close()
      } catch {
        // ignore
      }
      ctxRef.current = null
      masterRef.current = null
      return
    }

    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    ctxRef.current = ctx

    const master = ctx.createGain()
    master.gain.value = 0
    master.connect(ctx.destination)
    masterRef.current = master

    // Brown-ish noise buffer
    const bufferSize = 2 * ctx.sampleRate
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1
      last = (last + 0.02 * white) / 1.02
      data[i] = last * 3.5
    }

    const noise = ctx.createBufferSource()
    noise.buffer = buffer
    noise.loop = true

    const filter = ctx.createBiquadFilter()
    filter.type = "lowpass"
    filter.frequency.value = 280
    filter.Q.value = 0.7

    const noiseGain = ctx.createGain()
    noiseGain.gain.value = 0.55

    noise.connect(filter)
    filter.connect(noiseGain)
    noiseGain.connect(master)

    // Soft distant tone (barely audible)
    const osc = ctx.createOscillator()
    osc.type = "sine"
    osc.frequency.value = 110
    const oscGain = ctx.createGain()
    oscGain.gain.value = 0.03
    const oscFilter = ctx.createBiquadFilter()
    oscFilter.type = "lowpass"
    oscFilter.frequency.value = 200
    osc.connect(oscFilter)
    oscFilter.connect(oscGain)
    oscGain.connect(master)

    let started = false
    const start = async () => {
      if (started) return
      started = true
      if (ctx.state === "suspended") await ctx.resume()
      noise.start()
      osc.start()
      master.gain.setTargetAtTime(volume, ctx.currentTime, 1.2)
    }

    // Autoplay policies often block until a gesture — unlock on first interaction
    const unlock = () => {
      void start()
      window.removeEventListener("pointerdown", unlock)
      window.removeEventListener("keydown", unlock)
    }
    window.addEventListener("pointerdown", unlock)
    window.addEventListener("keydown", unlock)
    void start()

    return () => {
      window.removeEventListener("pointerdown", unlock)
      window.removeEventListener("keydown", unlock)
      try {
        master.gain.setTargetAtTime(0, ctx.currentTime, 0.15)
        noise.stop()
        osc.stop()
        void ctx.close()
      } catch {
        // ignore
      }
      ctxRef.current = null
      masterRef.current = null
    }
  }, [enabled, volume])
}
