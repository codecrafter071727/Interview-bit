// Multi-provider AI API router with round-robin rotation and cooldown logic.
// Supports multiple Groq keys (priority) + Gemini as fallback.

export interface ProviderConfig {
  id: string
  name: "groq" | "gemini"
  model: string
  apiKey: string
  rpm: number
  cooldownUntil: number
  requestsThisMinute: number
  lastMinuteReset: number
}

function makeGroqProvider(apiKey: string, index: number): ProviderConfig {
  return {
    id: `groq-${index}`,
    name: "groq",
    model: "llama-3.3-70b-versatile",
    apiKey,
    rpm: 30,
    cooldownUntil: 0,
    requestsThisMinute: 0,
    lastMinuteReset: Date.now(),
  }
}

function makeGeminiProvider(apiKey: string, index: number): ProviderConfig {
  return {
    id: `gemini-${index}`,
    name: "gemini",
    model: "gemini-2.0-flash-lite",
    apiKey,
    rpm: 30,
    cooldownUntil: 0,
    requestsThisMinute: 0,
    lastMinuteReset: Date.now(),
  }
}

export class APIRouter {
  private providers: ProviderConfig[] = []
  private currentIndex = 0

  constructor(groqKeys: string[], geminiKeys: string[]) {
    this.providers = [
      ...groqKeys.filter(Boolean).map((k, i) => makeGroqProvider(k, i)),
      ...geminiKeys.filter(Boolean).map((k, i) => makeGeminiProvider(k, i)),
    ]
  }

  private resetWindowIfNeeded(p: ProviderConfig) {
    const now = Date.now()
    if (now - p.lastMinuteReset >= 60_000) {
      p.requestsThisMinute = 0
      p.lastMinuteReset = now
    }
  }

  private isAvailable(p: ProviderConfig): boolean {
    this.resetWindowIfNeeded(p)
    if (Date.now() < p.cooldownUntil) return false
    if (p.requestsThisMinute >= p.rpm) return false
    return true
  }

  rotate(): ProviderConfig | null {
    const n = this.providers.length
    for (let i = 0; i < n; i++) {
      const idx = (this.currentIndex + i) % n
      const p = this.providers[idx]
      if (this.isAvailable(p)) {
        this.currentIndex = (idx + 1) % n
        return p
      }
    }
    return null
  }

  markCooling(providerId: string, retryAfterMs = 60_000) {
    const p = this.providers.find((p) => p.id === providerId)
    if (p) p.cooldownUntil = Date.now() + retryAfterMs
  }

  private async callGroq(p: ProviderConfig, messages: ChatMessage[]): Promise<string> {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${p.apiKey}`,
      },
      body: JSON.stringify({
        model: p.model,
        messages,
        temperature: 0.7,
        max_tokens: 1024,
      }),
    })

    if (res.status === 429) {
      const retryAfter = parseInt(res.headers.get("retry-after") || "60") * 1000
      this.markCooling(p.id, retryAfter)
      throw new Error("RATE_LIMIT")
    }
    if (!res.ok) {
      if (res.status >= 500) this.markCooling(p.id, 30_000)
      throw new Error(`HTTP_ERROR_${res.status}`)
    }

    const data = await res.json()
    return data.choices[0].message.content
  }

  private async callGemini(p: ProviderConfig, messages: ChatMessage[]): Promise<string> {
    // Convert OpenAI format to Gemini format
    const contents = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }))

    const systemMsg = messages.find((m) => m.role === "system")

    const body: Record<string, unknown> = { contents }
    if (systemMsg) {
      body.system_instruction = { parts: [{ text: systemMsg.content }] }
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${p.model}:generateContent?key=${p.apiKey}`
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })

    if (res.status === 429) {
      this.markCooling(p.id, 60_000)
      throw new Error("RATE_LIMIT")
    }
    if (!res.ok) {
      if (res.status >= 500) this.markCooling(p.id, 30_000)
      throw new Error(`HTTP_ERROR_${res.status}`)
    }

    const data = await res.json()
    return data.candidates[0].content.parts[0].text
  }

  async call(messages: ChatMessage[], maxRetries = 5): Promise<string> {
    let lastError: Error | null = null

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const provider = this.rotate()

      if (!provider) {
        // All providers on cooldown — find shortest wait
        const shortestCooldown = Math.min(
          ...this.providers.map((p) => Math.max(0, p.cooldownUntil - Date.now()))
        )
        if (shortestCooldown > 0 && shortestCooldown < 30_000) {
          await delay(shortestCooldown + 500)
          continue
        }
        throw new Error("All AI providers are rate-limited. Please wait a moment and try again.")
      }

      try {
        provider.requestsThisMinute++
        if (provider.name === "groq") {
          return await this.callGroq(provider, messages)
        } else {
          return await this.callGemini(provider, messages)
        }
      } catch (err) {
        lastError = err as Error
        if ((err as Error).message === "RATE_LIMIT") continue
        // Non-rate-limit errors: retry once with next provider
        if (attempt < maxRetries - 1) continue
      }
    }

    throw lastError || new Error("All AI providers failed after retries.")
  }
}

export interface ChatMessage {
  role: "system" | "user" | "assistant"
  content: string
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
