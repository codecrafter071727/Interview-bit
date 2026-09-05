import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Pull a JSON object out of messy model output (fences, reasoning, prose). */
export function extractJson<T = unknown>(text: string): T {
  if (!text?.trim()) {
    throw new Error("AI returned an empty response. Please try again.")
  }

  let cleaned = text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```(?:json)?\s*/gi, "")
    .replace(/```/g, "")
    .trim()

  try {
    return JSON.parse(cleaned) as T
  } catch {
    const start = cleaned.indexOf("{")
    const end = cleaned.lastIndexOf("}")
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T
      } catch {
        // fall through
      }
    }
    throw new Error("AI returned invalid JSON. Please try again.")
  }
}
