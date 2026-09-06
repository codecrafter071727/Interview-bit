/** Gold-signal hunting — phrases that deserve one forced deep follow-up. */

export type GoldSignal =
  | "revenue"
  | "ownership"
  | "outage"
  | "scale"
  | "leadership"
  | "impact"
  | "tradeoff"
  | "production"

const PATTERNS: Array<{ signal: GoldSignal; re: RegExp }> = [
  {
    signal: "revenue",
    re: /\b(revenue|arr|mrr|gmv|moneti[sz]e|conversion rate|\$\d|\d+\s*%\s*(growth|increase|lift))\b/i,
  },
  {
    signal: "ownership",
    re: /\b(i\s+(owned|led|drove|shipped)|end[- ]to[- ]end|sole\s+owner|my\s+team\s+owned|took\s+ownership)\b/i,
  },
  {
    signal: "outage",
    re: /\b(outage|downtime|incident|sev[- ]?[0-3]|postmortem|on[- ]call|pager|production\s+fire|war\s*room)\b/i,
  },
  {
    signal: "scale",
    re: /\b(million|billion|\d+\s*(rps|qps|req\/s|users|requests)|high\s+throughput|horizontal\s+scal|shard(ing)?)\b/i,
  },
  {
    signal: "leadership",
    re: /\b(mentor(ed|ing)?|hired|promoted|cross[- ]team|stakeholder|influenc(ed|ing)|drove\s+consensus)\b/i,
  },
  {
    signal: "impact",
    re: /\b(reduced|improved|cut|saved|latency|p99|error\s+rate|nps|retention)\b/i,
  },
  {
    signal: "tradeoff",
    re: /\b(trade[- ]?off|chose\s+x\s+over|consistency\s+vs|cap\s+theorem|eventually\s+consistent)\b/i,
  },
  {
    signal: "production",
    re: /\b(in\s+production|prod\s+issue|rolled\s+back|feature\s+flag|canary|deploy(ed|ment))\b/i,
  },
]

export function detectGoldSignals(text: string): GoldSignal[] {
  if (!text.trim()) return []
  const found = new Set<GoldSignal>()
  for (const { signal, re } of PATTERNS) {
    if (re.test(text)) found.add(signal)
  }
  return [...found]
}

const DEEP_PROBES: Record<GoldSignal, string> = {
  revenue:
    "You mentioned a revenue or growth signal — what specifically moved the needle, and how did you measure it?",
  ownership:
    "You said you owned that end-to-end — what decisions were yours alone, and where did you need buy-in?",
  outage:
    "Walk me through that incident: what broke first, how did you diagnose it, and what changed afterward?",
  scale:
    "Those scale numbers are interesting — what was the bottleneck, and what did you change to handle it?",
  leadership:
    "On the leadership side — who disagreed, and how did you get alignment without just pulling rank?",
  impact:
    "That impact number — what was the baseline, the intervention, and how sure are you of causality?",
  tradeoff:
    "What alternatives did you discard, and what would make you reverse that tradeoff today?",
  production:
    "In production — how did you roll it out safely, and what would you do differently next time?",
}

/** Spoken follow-up when the model skips gold but client detection catches it. */
export function buildGoldFollowUp(signals: GoldSignal[], answerSnippet: string): string {
  const primary = signals[0]
  const probe = DEEP_PROBES[primary] ?? DEEP_PROBES.impact
  const hint = answerSnippet.trim().slice(0, 80)
  if (hint.length > 20) {
    return `Got it — you mentioned something important there. ${probe}`
  }
  return probe
}
