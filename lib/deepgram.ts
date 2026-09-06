// Deepgram STT (Nova-2) and TTS (Aura-asteria-en) wrapper.
// All calls go directly from the browser using the user's Deepgram API key.

const DEEPGRAM_BASE = "https://api.deepgram.com/v1"

// ─── STT: Audio Blob → Transcript Text ───────────────────────────────────────

export async function transcribeAudio(
  audioBlob: Blob,
  apiKey: string
): Promise<string> {
  if (!apiKey) throw new Error("Voice API key not set. Select Vishu's master TTS & STT keys in Settings.")

  const res = await fetch(
    `${DEEPGRAM_BASE}/listen?model=nova-2&smart_format=true&language=en`,
    {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": audioBlob.type || "audio/webm",
      },
      body: audioBlob,
    }
  )

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Deepgram STT error ${res.status}: ${err}`)
  }

  const data = await res.json()
  const transcript =
    data?.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? ""
  return transcript.trim()
}

// ─── TTS: Text → Audio Buffer (played via AudioContext) ──────────────────────

export async function synthesizeSpeech(
  text: string,
  apiKey: string,
  voice = "aura-asteria-en"
): Promise<ArrayBuffer> {
  if (!apiKey) throw new Error("Voice API key not set. Select Vishu's master TTS & STT keys in Settings.")

  const res = await fetch(`${DEEPGRAM_BASE}/speak?model=${voice}`, {
    method: "POST",
    headers: {
      Authorization: `Token ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text }),
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Deepgram TTS error ${res.status}: ${err}`)
  }

  return res.arrayBuffer()
}

// ─── Play audio buffer via Web Audio API ─────────────────────────────────────

export function playAudioBuffer(
  buffer: ArrayBuffer,
  onEnd?: () => void,
  onStart?: () => void
): () => void {
  const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
  let started = false

  audioCtx.decodeAudioData(buffer.slice(0), (decoded) => {
    const source = audioCtx.createBufferSource()
    source.buffer = decoded
    source.connect(audioCtx.destination)
    source.start(0)
    if (!started) {
      started = true
      onStart?.()
    }
    if (onEnd) source.onended = onEnd
  }, () => {
    onEnd?.()
  })

  // Return cleanup function
  return () => {
    try {
      audioCtx.close()
    } catch {
      // ignore
    }
  }
}
