"use client"

import { useState } from "react"
import AuthGateLink from "./auth-gate-link"

export default function PricingSection() {
  const [billingPeriod, setBillingPeriod] = useState<"monthly" | "annually">("annually")

  const pricing = {
    free: { monthly: 0, annually: 0 },
    pro: { monthly: 20, annually: 16 },
    enterprise: { monthly: 60, annually: 48 },
  }

  return (
    <div className="w-full flex flex-col justify-center items-center gap-2">
      {/* Header */}
      <div className="self-stretch px-6 md:px-24 py-12 md:py-16 border-b border-[rgba(55,50,47,0.12)] flex justify-center items-center gap-6">
        <div className="w-full max-w-[586px] px-6 py-5 overflow-hidden rounded-lg flex flex-col justify-start items-center gap-4">
          <div className="px-[14px] py-[6px] bg-white shadow-[0px_0px_0px_4px_rgba(55,50,47,0.05)] overflow-hidden rounded-[90px] flex justify-start items-center gap-[8px] border border-[rgba(2,6,23,0.08)]">
            <div className="w-[14px] h-[14px] flex items-center justify-center">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M6 1V11M8.5 3H4.75C4.28587 3 3.84075 3.18437 3.51256 3.51256C3.18437 3.84075 3 4.28587 3 4.75C3 5.21413 3.18437 5.65925 3.51256 5.98744C3.84075 6.31563 4.28587 6.5 4.75 6.5H7.25C7.71413 6.5 8.15925 6.68437 8.48744 7.01256C8.81563 7.34075 9 7.78587 9 8.25C9 8.71413 8.81563 9.15925 8.48744 9.48744C8.15925 9.81563 7.71413 10 7.25 10H3.5" stroke="#37322F" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="text-center text-[#37322F] text-xs font-medium leading-3 font-sans">Plans & Pricing</div>
          </div>
          <div className="self-stretch text-center flex justify-center flex-col text-[#49423D] text-3xl md:text-5xl font-semibold leading-tight md:leading-[60px] font-sans tracking-tight">
            Simple, honest pricing
          </div>
          <div className="self-stretch text-center text-[#605A57] text-base font-normal leading-7 font-sans">
            Start free with your own API keys.
            <br />
            Upgrade when you want managed keys and unlimited sessions.
          </div>
        </div>
      </div>

      {/* Billing Toggle */}
      <div className="self-stretch px-6 md:px-16 py-9 relative flex justify-center items-center gap-4">
        <div className="w-full max-w-[1060px] h-0 absolute left-1/2 transform -translate-x-1/2 top-[63px] border-t border-[rgba(55,50,47,0.12)] z-0" />
        <div className="p-3 relative bg-[rgba(55,50,47,0.03)] border border-[rgba(55,50,47,0.02)] flex justify-center items-center rounded-lg z-20 before:absolute before:inset-0 before:bg-white before:opacity-60 before:rounded-lg before:-z-10">
          <div className="p-[2px] bg-[rgba(55,50,47,0.10)] shadow-[0px_1px_0px_white] rounded-[99px] border-[0.5px] border-[rgba(55,50,47,0.08)] flex justify-center items-center gap-[2px] relative">
            <div className={`absolute top-[2px] w-[calc(50%-1px)] h-[calc(100%-4px)] bg-white shadow-[0px_2px_4px_rgba(0,0,0,0.08)] rounded-[99px] transition-all duration-300 ease-in-out ${billingPeriod === "annually" ? "left-[2px]" : "right-[2px]"}`} />
            <button onClick={() => setBillingPeriod("annually")} className="px-4 py-1 rounded-[99px] flex justify-center items-center gap-2 transition-colors duration-300 relative z-10 flex-1">
              <div className={`text-[13px] font-medium leading-5 font-sans transition-colors duration-300 ${billingPeriod === "annually" ? "text-[#37322F]" : "text-[#6B7280]"}`}>Annual</div>
              <div className="px-1.5 py-0.5 bg-[#37322F]/10 rounded-full text-[10px] font-medium text-[#37322F]">-20%</div>
            </button>
            <button onClick={() => setBillingPeriod("monthly")} className="px-4 py-1 rounded-[99px] flex justify-center items-center gap-2 transition-colors duration-300 relative z-10 flex-1">
              <div className={`text-[13px] font-medium leading-5 font-sans transition-colors duration-300 ${billingPeriod === "monthly" ? "text-[#37322F]" : "text-[#6B7280]"}`}>Monthly</div>
            </button>
          </div>
        </div>
      </div>

      {/* Plans */}
      <div className="self-stretch px-4 md:px-8 pb-12 flex flex-col md:flex-row justify-center items-stretch gap-4 max-w-[1060px] mx-auto w-full">
        {/* Free */}
        <PricingCard
          name="Free"
          price={0}
          period={billingPeriod}
          description="Bring your own API keys. No limits on local usage."
          features={[
            "3 mock interviews per day",
            "All 4 interview types",
            "Voice input with live captions",
            "Full evaluation report",
            "PDF export",
            "Your own API keys",
          ]}
          cta="Get started"
          ctaHref="/settings"
          highlight={false}
        />
        {/* Pro */}
        <PricingCard
          name="Pro"
          price={pricing.pro[billingPeriod]}
          period={billingPeriod}
          description="Unlimited interviews with managed keys — no setup required."
          features={[
            "Unlimited interviews",
            "Managed AI + voice keys",
            "Priority API routing",
            "Advanced evaluation rubric",
            "Interview history",
            "Share report links",
          ]}
          cta="Start Pro"
          ctaHref="/setup"
          highlight={true}
        />
        {/* Enterprise */}
        <PricingCard
          name="Enterprise"
          price={pricing.enterprise[billingPeriod]}
          period={billingPeriod}
          description="For teams, bootcamps, and placement prep programs."
          features={[
            "Everything in Pro",
            "Team dashboard",
            "Custom interview rubrics",
            "Bulk session management",
            "Priority support",
            "Custom avatar / branding",
          ]}
          cta="Contact us"
          ctaHref="mailto:hello@interviewai.app"
          highlight={false}
        />
      </div>
    </div>
  )
}

function PricingCard({
  name, price, period, description, features, cta, ctaHref, highlight,
}: {
  name: string; price: number; period: string; description: string
  features: string[]; cta: string; ctaHref: string; highlight: boolean
}) {
  return (
    <div className={`flex-1 rounded-2xl border p-6 flex flex-col gap-6 ${highlight ? "bg-[#37322F] border-[#37322F]" : "bg-white border-[rgba(55,50,47,0.12)]"}`}>
      <div>
        <div className={`text-sm font-semibold font-sans mb-1 ${highlight ? "text-white/60" : "text-[#605A57]"}`}>{name}</div>
        <div className="flex items-end gap-1">
          <div className={`text-4xl font-bold font-sans ${highlight ? "text-white" : "text-[#37322F]"}`}>
            {price === 0 ? "Free" : `$${price}`}
          </div>
          {price > 0 && <div className={`text-sm mb-1.5 ${highlight ? "text-white/60" : "text-[#605A57]"}`}>/mo</div>}
        </div>
        <div className={`text-sm leading-6 mt-2 ${highlight ? "text-white/70" : "text-[#605A57]"}`}>{description}</div>
      </div>

      <div className="flex flex-col gap-3">
        {features.map((f, i) => (
          <div key={i} className="flex items-center gap-2">
            <div className={`w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 ${highlight ? "bg-white/20" : "bg-[#37322F]/8"}`}>
              <svg width="8" height="8" viewBox="0 0 10 8" fill="none">
                <path d="M1 4l3 3 5-6" stroke={highlight ? "white" : "#37322F"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <span className={`text-sm font-sans ${highlight ? "text-white/80" : "text-[#605A57]"}`}>{f}</span>
          </div>
        ))}
      </div>

      <AuthGateLink href={ctaHref} className="mt-auto">
        <div className={`w-full h-10 rounded-full flex items-center justify-center cursor-pointer transition-all ${highlight ? "bg-white text-[#37322F] hover:bg-white/90" : "bg-[#37322F] text-white hover:bg-[#2A2520]"}`}>
          <span className="text-sm font-medium font-sans">{cta}</span>
        </div>
      </AuthGateLink>
    </div>
  )
}
