"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import AuthGateLink from "../components/auth-gate-link"

const CHECK = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 6L9 17l-5-5" />
  </svg>
)
const CSS = `
  /* Flash-of-white prevention */
  html,body{background:#000!important;color:#fff}
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
  html{scroll-behavior:smooth}
  body{-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;overflow-x:hidden}
  a{color:inherit;text-decoration:none}
  button{font-family:inherit;background:none;border:none;cursor:pointer;padding:0}
  img,video{display:block}

  :root{
    --bg:#000; --bg1:#06060a; --bg2:#080810;
    --text:#fff; --muted:rgba(255,255,255,0.45); --subtle:rgba(255,255,255,0.22);
    --border:rgba(255,255,255,0.08); --border-hi:rgba(255,255,255,0.14);
    --accent:#6366f1; --accent2:#8b5cf6;
    --font-ui:"Inter",system-ui,-apple-system,sans-serif;
    --font-serif:"Instrument Serif","Times New Roman",serif;
  }

  /* ── Grain ──────────────────────────────────────────────────────────── */
  .lp-grain{
    position:fixed;inset:-50%;width:200%;height:200%;
    pointer-events:none;z-index:200;opacity:.028;
    background-image:url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    background-size:200px 200px;
    animation:grain .45s steps(1) infinite;
  }
  @keyframes grain{
    0%{transform:translate(0,0)}10%{transform:translate(-2%,-3%)}20%{transform:translate(3%,1%)}
    30%{transform:translate(-1%,4%)}40%{transform:translate(2%,-2%)}50%{transform:translate(-3%,2%)}
    60%{transform:translate(1%,-4%)}70%{transform:translate(4%,3%)}80%{transform:translate(-2%,1%)}
    90%{transform:translate(3%,-1%)}
  }

  /* ── Sticky Navbar ───────────────────────────────────────────────────── */
  .lp-nav{
    position:fixed;top:0;left:0;right:0;z-index:100;
    background:rgba(0,0,0,0.82);
    backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);
    border-bottom:1px solid rgba(255,255,255,0.07);
  }
  .lp-nav-inner{
    max-width:1140px;margin:0 auto;
    display:flex;align-items:center;justify-content:space-between;gap:16px;
    padding:0 32px;height:60px;
    font-family:var(--font-ui);
  }
  /* Logo */
  .lp-logo{
    display:inline-flex;align-items:center;gap:8px;
    font-size:15px;font-weight:600;letter-spacing:-.03em;color:#fff;
    flex-shrink:0;
  }
  .lp-logo-dot{font-weight:400;color:rgba(255,255,255,.55)}
  /* Nav links */
  .lp-nav-links{
    display:flex;align-items:center;gap:2px;
  }
  .lp-nav-a{
    display:inline-flex;align-items:center;height:36px;padding:0 14px;
    font-size:13.5px;font-weight:400;letter-spacing:-.01em;
    color:rgba(255,255,255,.6);border-radius:8px;
    transition:color .2s,background .2s;
  }
  .lp-nav-a:hover{color:#fff;background:rgba(255,255,255,.07)}
  /* CTA button */
  .lp-nav-cta{
    display:inline-flex;align-items:center;justify-content:center;
    height:36px;padding:0 16px;border-radius:8px;
    font-size:13.5px;font-weight:500;letter-spacing:-.02em;
    background:#fff;color:#111;
    box-shadow:0 0 0 1px rgba(255,255,255,.15),inset 0 1px 0 rgba(255,255,255,.9);
    transition:background .2s,box-shadow .2s,transform .15s;
    flex-shrink:0;
  }
  .lp-nav-cta:hover{
    background:linear-gradient(180deg,#fff 0%,#e8eeff 100%);
    box-shadow:0 0 20px rgba(150,180,255,.3),0 0 0 1px rgba(255,255,255,.2),inset 0 1px 0 #fff;
    transform:translateY(-1px);
  }
  /* Burger */
  .lp-burger{
    display:none;width:38px;height:38px;
    align-items:center;justify-content:center;flex-direction:column;gap:5px;
    border-radius:8px;border:1px solid rgba(255,255,255,.12);
    background:rgba(255,255,255,.05);
  }
  .lp-bar{display:block;width:16px;height:1.5px;background:#fff;border-radius:2px;transition:transform .22s,opacity .18s}

  /* Mobile menu */
  .lp-mobile-menu{
    display:none;position:fixed;inset:0;top:60px;z-index:99;
    background:rgba(0,0,0,.96);backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);
    flex-direction:column;align-items:center;justify-content:center;gap:10px;
    opacity:0;pointer-events:none;transition:opacity .25s;
  }
  .lp-mobile-menu.open{opacity:1;pointer-events:all}
  .lp-mobile-menu .lp-nav-a{font-size:22px;height:56px;width:240px;justify-content:center;border-radius:12px}
  .lp-mobile-menu .lp-nav-cta{font-size:16px;height:52px;width:240px;margin-top:8px}

  /* ── Hero (viewport-height section) ─────────────────────────────────── */
  .lp-hero{
    position:relative;min-height:100vh;min-height:100svh;
    display:flex;flex-direction:column;justify-content:flex-end;
    overflow:hidden;
  }
  .lp-video-bg{
    position:absolute;inset:0;z-index:0;overflow:hidden;
  }
  .lp-video-bg video{width:100%;height:100%;object-fit:cover;object-position:center}
  .lp-video-bg::after{
    content:'';position:absolute;inset:0;
    background:linear-gradient(180deg,rgba(0,0,0,.38) 0%,rgba(0,0,0,.1) 30%,rgba(0,0,0,.3) 62%,rgba(0,0,0,.88) 100%);
  }
  /* Hero copy — bottom-centered */
  .lp-hero-body{
    position:relative;z-index:1;
    display:flex;flex-direction:column;align-items:center;text-align:center;
    padding:0 24px 72px;
    font-family:var(--font-ui);
  }
  /* Badge */
  .lp-badge{
    display:inline-flex;align-items:center;gap:7px;margin-bottom:20px;
    padding:8px 14px;border-radius:6px;
    background:linear-gradient(90deg,#6b6b6b 0%,#1e1e1e 55%,#080808 100%);
    font-size:12px;font-weight:400;letter-spacing:-.005em;color:#e8e8e8;
  }
  .lp-badge-star{filter:drop-shadow(0 0 3px rgba(255,255,255,.5));flex-shrink:0}
  /* H1 */
  .lp-h1{
    font-size:clamp(34px,5.5vw,62px);font-weight:500;
    letter-spacing:-.045em;line-height:1.1;color:#fff;
    font-family:var(--font-ui);margin:0;
  }
  .lp-hl{display:block;overflow:hidden;padding:.05em .1em .12em}
  .lp-h1 em{
    font-style:italic;font-family:var(--font-serif);
    font-weight:400;font-size:1.07em;letter-spacing:-.03em;color:#9a9a9a;
  }
  .lp-lede{
    max-width:460px;margin-top:18px;
    color:rgba(255,255,255,.55);font-size:16px;line-height:1.58;
    letter-spacing:-.015em;font-family:var(--font-ui);
  }
  .lp-hero-actions{
    display:flex;flex-wrap:wrap;align-items:center;justify-content:center;
    gap:10px;margin-top:28px;
  }
  /* Hero CTA solid */
  .lp-btn-hero-solid{
    position:relative;overflow:hidden;
    display:inline-flex;align-items:center;justify-content:center;
    height:46px;padding:0 22px;border-radius:8px;
    font-size:14px;font-weight:500;letter-spacing:-.02em;
    background:linear-gradient(180deg,#fff 0%,#e6e6e6 100%);
    color:#111;border:1px solid #fff;
    box-shadow:inset 0 1px 0 rgba(255,255,255,.9);
    transition:box-shadow .3s,transform .15s;
    font-family:var(--font-ui);
  }
  .lp-btn-hero-solid:hover{
    box-shadow:inset 0 1px 0 #fff,0 0 24px rgba(180,210,255,.4),0 6px 16px rgba(255,255,255,.12);
    transform:translateY(-1px);
  }
  /* Hero CTA ghost */
  .lp-btn-hero-ghost{
    display:inline-flex;align-items:center;justify-content:center;
    height:46px;padding:0 22px;border-radius:8px;
    font-size:14px;font-weight:400;letter-spacing:-.015em;
    background:rgba(255,255,255,.08);
    color:rgba(255,255,255,.85);
    border:1px solid rgba(255,255,255,.2);
    backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
    transition:background .25s,border-color .25s,color .25s;
    font-family:var(--font-ui);
  }
  .lp-btn-hero-ghost:hover{
    background:rgba(255,255,255,.14);
    border-color:rgba(255,255,255,.38);color:#fff;
  }

  /* ── Hero stats strip ────────────────────────────────────────────────── */
  .lp-hero-stats{
    position:relative;z-index:1;
    display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;
    gap:20px;padding:0 clamp(20px,5vw,80px) clamp(24px,3vw,40px);
    font-family:var(--font-ui);
  }
  .lp-hero-stat{
    display:inline-flex;align-items:center;gap:12px;
    font-size:13px;letter-spacing:-.01em;color:#c8c8c8;white-space:nowrap;
  }

  /* ── Section base ────────────────────────────────────────────────────── */
  .lp-section{
    position:relative;background:var(--bg);
    padding:clamp(72px,9vw,120px) clamp(20px,5vw,48px);
    font-family:var(--font-ui);
  }
  .lp-section-alt{background:var(--bg1)}
  .lp-section-inner{max-width:1060px;margin:0 auto}
  .lp-section-label{
    display:inline-block;margin-bottom:14px;
    font-size:11px;font-weight:500;letter-spacing:.14em;text-transform:uppercase;
    color:var(--accent2);
  }
  .lp-section-title{
    font-size:clamp(28px,3.5vw,44px);font-weight:500;
    letter-spacing:-.04em;line-height:1.12;color:#fff;margin-bottom:16px;
    font-family:var(--font-ui);
  }
  .lp-section-title em{font-style:italic;font-family:var(--font-serif);color:rgba(255,255,255,.6)}
  .lp-section-sub{
    max-width:520px;font-size:16px;line-height:1.6;
    letter-spacing:-.01em;color:var(--muted);
  }
  .lp-section-header{margin-bottom:clamp(40px,5vw,64px)}
  .lp-section-header.center{text-align:center}
  .lp-section-header.center .lp-section-sub{margin:0 auto}

  /* ── Cards (reusable glass card) ─────────────────────────────────────── */
  .lp-card{
    background:rgba(255,255,255,.03);
    border:1px solid var(--border);
    border-radius:16px;padding:28px;
    transition:background .25s,border-color .25s,transform .25s;
  }
  .lp-card:hover{
    background:rgba(255,255,255,.055);
    border-color:var(--border-hi);
    transform:translateY(-2px);
  }

  /* ── How It Works ───────────────────────────────────────────────────── */
  /* Outer track with dot connectors */
  .lp-flow{
    display:flex;flex-direction:column;gap:48px;
  }
  .lp-flow-track{
    position:relative;display:grid;
    grid-template-columns:repeat(4,1fr);
    gap:0;
  }
  .lp-flow-track::before{
    content:'';
    position:absolute;top:24px;left:12.5%;right:12.5%;
    height:1px;
    background:linear-gradient(90deg,transparent,rgba(99,102,241,.35) 20%,rgba(139,92,246,.5) 50%,rgba(99,102,241,.35) 80%,transparent);
    pointer-events:none;
  }
  .lp-flow-dot-wrap{
    display:flex;flex-direction:column;align-items:center;gap:0;
  }
  .lp-flow-dot{
    width:48px;height:48px;border-radius:50%;
    display:flex;align-items:center;justify-content:center;
    font-size:13px;font-weight:600;letter-spacing:-.01em;
    color:#fff;position:relative;z-index:1;
    background:linear-gradient(135deg,rgba(99,102,241,.9),rgba(139,92,246,.9));
    box-shadow:0 0 0 1px rgba(99,102,241,.4),0 0 20px rgba(99,102,241,.3);
    transition:box-shadow .3s,transform .3s;
  }
  /* Step cards — premium gradient-border glass */
  .lp-step-cards{
    display:grid;grid-template-columns:repeat(4,1fr);gap:16px;
  }
  .lp-step{
    position:relative;overflow:hidden;
    padding:28px 24px 26px;
    border-radius:18px;
    background:linear-gradient(150deg,rgba(14,14,22,1),rgba(8,8,14,1)) padding-box,
               linear-gradient(135deg,rgba(99,102,241,.45) 0%,rgba(255,255,255,.07) 45%,rgba(139,92,246,.35) 100%) border-box;
    border:1px solid transparent;
    display:flex;flex-direction:column;gap:0;
    transition:transform .28s cubic-bezier(.16,1,.3,1),box-shadow .28s;
  }
  .lp-step:hover{
    transform:translateY(-4px);
    box-shadow:0 20px 48px rgba(0,0,0,.55),0 0 0 1px rgba(99,102,241,.35),0 0 32px rgba(99,102,241,.12);
  }
  /* Ghost number watermark */
  .lp-step-ghost{
    position:absolute;top:-4px;right:10px;
    font-size:82px;font-weight:700;letter-spacing:-.06em;line-height:1;
    background:linear-gradient(180deg,rgba(99,102,241,.12),transparent);
    -webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;
    pointer-events:none;user-select:none;
  }
  .lp-step-icon-wrap{
    width:44px;height:44px;border-radius:13px;
    display:flex;align-items:center;justify-content:center;
    background:linear-gradient(135deg,rgba(99,102,241,.22),rgba(139,92,246,.14));
    border:1px solid rgba(99,102,241,.28);
    margin-bottom:18px;flex-shrink:0;
    box-shadow:0 0 12px rgba(99,102,241,.15);
  }
  .lp-step-title{
    font-size:15.5px;font-weight:600;letter-spacing:-.03em;color:#fff;
    margin-bottom:10px;line-height:1.25;
  }
  .lp-step-desc{
    font-size:13.5px;line-height:1.62;color:rgba(255,255,255,.42);letter-spacing:-.01em;
  }

  /* ── Features grid ──────────────────────────────────────────────────── */
  .lp-features{
    display:grid;grid-template-columns:repeat(3,1fr);gap:14px;
  }
  .lp-feat{
    padding:26px 24px;border-radius:18px;
    background:linear-gradient(150deg,rgba(12,12,20,1),rgba(7,7,13,1)) padding-box,
               linear-gradient(135deg,rgba(255,255,255,.1) 0%,rgba(255,255,255,.04) 60%,rgba(99,102,241,.15) 100%) border-box;
    border:1px solid transparent;
    display:flex;flex-direction:column;gap:12px;
    transition:transform .25s cubic-bezier(.16,1,.3,1),box-shadow .25s;
  }
  .lp-feat:hover{
    transform:translateY(-3px);
    box-shadow:0 16px 40px rgba(0,0,0,.4),0 0 0 1px rgba(99,102,241,.2);
  }
  .lp-feat-icon{
    width:42px;height:42px;border-radius:11px;
    display:flex;align-items:center;justify-content:center;
    background:linear-gradient(135deg,rgba(99,102,241,.2),rgba(139,92,246,.12));
    border:1px solid rgba(99,102,241,.25);flex-shrink:0;
    box-shadow:0 0 10px rgba(99,102,241,.12);
  }
  .lp-feat-title{font-size:15px;font-weight:600;letter-spacing:-.028em;color:#fff}
  .lp-feat-desc{font-size:13.5px;line-height:1.6;color:rgba(255,255,255,.42);letter-spacing:-.01em}

  /* ── Social proof strip ─────────────────────────────────────────────── */
  .lp-proof-strip{
    display:grid;grid-template-columns:repeat(3,1fr);gap:1px;
    background:var(--border);border-radius:16px;overflow:hidden;
  }
  .lp-proof-item{
    background:rgba(255,255,255,.03);padding:36px 32px;text-align:center;
    transition:background .2s;
  }
  .lp-proof-item:hover{background:rgba(255,255,255,.055)}
  .lp-proof-num{
    font-size:clamp(32px,3.5vw,48px);font-weight:600;
    letter-spacing:-.04em;color:#fff;line-height:1;
    background:linear-gradient(135deg,#fff 0%,rgba(255,255,255,.7) 100%);
    -webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;
  }
  .lp-proof-label{font-size:14px;color:var(--muted);margin-top:8px;letter-spacing:-.01em}

  /* ── Pricing ─────────────────────────────────────────────────────────── */
  .lp-pricing-grid{
    display:grid;grid-template-columns:1fr 1fr;gap:20px;max-width:780px;margin:0 auto;
  }
  .lp-plan{
    border:1px solid var(--border);border-radius:20px;padding:32px;
    background:rgba(255,255,255,.03);display:flex;flex-direction:column;gap:0;
    transition:border-color .25s;
  }
  .lp-plan:hover{border-color:var(--border-hi)}
  .lp-plan-featured{
    border-color:rgba(99,102,241,.5);
    background:linear-gradient(160deg,rgba(99,102,241,.1) 0%,rgba(139,92,246,.06) 100%);
    box-shadow:0 0 40px rgba(99,102,241,.12);
  }
  .lp-plan-featured:hover{border-color:rgba(99,102,241,.75)}
  .lp-plan-label{font-size:11px;font-weight:500;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);margin-bottom:12px}
  .lp-plan-featured .lp-plan-label{color:var(--accent2)}
  .lp-plan-price{
    font-size:40px;font-weight:600;letter-spacing:-.04em;color:#fff;line-height:1;
    margin-bottom:4px;
  }
  .lp-plan-price span{font-size:18px;font-weight:400;color:var(--muted);letter-spacing:0}
  .lp-plan-desc{font-size:14px;color:var(--muted);margin-bottom:28px;line-height:1.5}
  .lp-plan-divider{height:1px;background:var(--border);margin:0 0 24px}
  .lp-plan-features{display:flex;flex-direction:column;gap:12px;margin-bottom:28px;flex:1}
  .lp-plan-feat{
    display:flex;align-items:flex-start;gap:10px;
    font-size:13.5px;color:rgba(255,255,255,.75);letter-spacing:-.01em;
  }
  .lp-plan-feat svg{flex-shrink:0;color:#10b981;margin-top:1px}
  .lp-plan-btn{
    display:flex;align-items:center;justify-content:center;
    height:44px;border-radius:10px;font-size:14px;font-weight:500;letter-spacing:-.02em;
    border:1px solid var(--border-hi);color:rgba(255,255,255,.8);
    background:rgba(255,255,255,.05);
    transition:background .2s,border-color .2s,color .2s;
    font-family:var(--font-ui);
  }
  .lp-plan-btn:hover{background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.3);color:#fff}
  .lp-plan-btn-cta{
    background:linear-gradient(180deg,#6366f1,#4f46e5);
    border-color:transparent;color:#fff;
    box-shadow:0 0 20px rgba(99,102,241,.35);
  }
  .lp-plan-btn-cta:hover{
    background:linear-gradient(180deg,#818cf8,#6366f1);
    box-shadow:0 0 28px rgba(99,102,241,.5);color:#fff;
  }

  /* ── FAQ ─────────────────────────────────────────────────────────────── */
  .lp-faq-list{max-width:680px;margin:0 auto;display:flex;flex-direction:column;gap:0}
  .lp-faq-item{border-bottom:1px solid var(--border)}
  .lp-faq-item:first-child{border-top:1px solid var(--border)}
  .lp-faq-q{
    width:100%;display:flex;align-items:center;justify-content:space-between;
    padding:20px 0;gap:16px;text-align:left;
    font-size:15.5px;font-weight:500;letter-spacing:-.02em;color:#fff;
    transition:color .2s;font-family:var(--font-ui);
  }
  .lp-faq-q:hover{color:rgba(255,255,255,.8)}
  .lp-faq-icon{
    flex-shrink:0;width:22px;height:22px;border-radius:50%;
    border:1px solid var(--border-hi);
    display:flex;align-items:center;justify-content:center;
    color:rgba(255,255,255,.5);transition:transform .25s,border-color .2s,background .2s;
  }
  .lp-faq-item.open .lp-faq-icon{
    transform:rotate(45deg);border-color:var(--accent);background:rgba(99,102,241,.15);color:var(--accent);
  }
  .lp-faq-a{
    overflow:hidden;max-height:0;transition:max-height .3s ease,padding .3s ease;
    font-size:14.5px;line-height:1.65;color:var(--muted);letter-spacing:-.01em;
  }
  .lp-faq-item.open .lp-faq-a{max-height:200px;padding-bottom:20px}

  /* ── Final CTA ───────────────────────────────────────────────────────── */
  .lp-cta-final{
    text-align:center;
    background:linear-gradient(180deg,#000 0%,#06041a 50%,#000 100%);
  }
  .lp-cta-glow{
    display:inline-block;
    background:linear-gradient(135deg,#6366f1,#8b5cf6);
    -webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;
    font-size:clamp(28px,3.5vw,44px);font-weight:600;letter-spacing:-.04em;
  }
  .lp-cta-sub{font-size:16px;color:var(--muted);max-width:420px;margin:12px auto 32px;line-height:1.6}
  .lp-cta-actions{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:12px}

  /* ── Footer ─────────────────────────────────────────────────────────── */
  .lp-footer{
    border-top:1px solid var(--border);
    background:#000;padding:32px clamp(20px,5vw,48px);
    display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px;
    font-size:13px;color:var(--subtle);font-family:var(--font-ui);
  }
  .lp-footer-links{display:flex;align-items:center;gap:20px;flex-wrap:wrap}
  .lp-footer-link{color:var(--subtle);transition:color .2s}
  .lp-footer-link:hover{color:rgba(255,255,255,.6)}

  /* ── Animations ─────────────────────────────────────────────────────── */
  .appear{opacity:1;animation-fill-mode:both;animation-timing-function:cubic-bezier(.16,1,.3,1);animation-delay:var(--d,0s)}
  .appear.is-in{animation:none!important;opacity:1!important;transform:none!important;filter:none!important}
  .fade-up{animation:fadeUp 1s cubic-bezier(.16,1,.3,1) var(--d,0s) both}
  .fade-in{animation:fadeIn .8s ease var(--d,0s) both}
  @keyframes fadeUp{from{opacity:0;transform:translateY(22px)}to{opacity:1;transform:translateY(0)}}
  @keyframes fadeIn{from{opacity:0}to{opacity:1}}
  .appear--scale{animation-name:aScale;animation-duration:1s}
  .appear--mask{animation-name:aMask;animation-duration:1s}
  .appear--pop{animation-name:aPop;animation-duration:1.05s}
  .appear--soft{animation-name:aSoft;animation-duration:1.1s}
  .appear--stat{animation-name:aStat;animation-duration:1s}
  @keyframes aScale{from{opacity:0;transform:scale(.84)}to{opacity:1;transform:scale(1)}}
  @keyframes aMask{from{opacity:0;transform:translateY(40%)}to{opacity:1;transform:translateY(0)}}
  @keyframes aPop{0%{opacity:0;transform:scale(.9)}70%{transform:scale(1.03)}100%{opacity:1;transform:scale(1)}}
  @keyframes aSoft{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
  @keyframes aStat{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}}
  .badge-star{animation:starSpin .9s cubic-bezier(.16,1,.3,1) .28s both}
  .hero-em{animation:emIn 1.2s cubic-bezier(.16,1,.3,1) .7s both}
  @keyframes starSpin{0%{transform:scale(.2) rotate(-50deg)}65%{transform:scale(1.2) rotate(8deg)}100%{transform:scale(1) rotate(0)}}
  @keyframes emIn{from{opacity:.3;filter:blur(5px)}to{opacity:1;filter:blur(0)}}

  @media(prefers-reduced-motion:reduce){
    *,*::before,*::after{animation:none!important;transition:none!important}
    .appear,.hero-em,.badge-star{opacity:1!important;transform:none!important;filter:none!important}
  }

  /* ── Responsive ─────────────────────────────────────────────────────── */
  @media(max-width:900px){
    .lp-nav-links{display:none}
    .lp-burger{display:flex}
    .lp-mobile-menu{display:flex}
    .lp-features{grid-template-columns:1fr 1fr}
    .lp-proof-strip{grid-template-columns:1fr}
    .lp-pricing-grid{grid-template-columns:1fr;max-width:420px}
    .lp-steps-row{display:grid;grid-template-columns:1fr 1fr;gap:16px}
    .lp-steps-arrow{display:none}
    .lp-hero-stats{justify-content:center}
  }
  @media(max-width:600px){
    .lp-features{grid-template-columns:1fr}
    .lp-hero-actions{flex-direction:column;width:100%;max-width:320px}
    .lp-btn-hero-solid,.lp-btn-hero-ghost{width:100%;justify-content:center}
    .lp-steps-row{grid-template-columns:1fr}
    .lp-hero-stat:last-child{display:none}
    .lp-nav-inner{padding:0 18px}
  }
`

/* ── Data ────────────────────────────────────────────────────────────────── */
const STEP_ICONS = [
  // Upload
  <svg key="s1" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
    <polyline points="14 2 14 8 20 8"/>
    <line x1="12" y1="12" x2="12" y2="18"/>
    <polyline points="9 15 12 12 15 15"/>
  </svg>,
  // Target
  <svg key="s2" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>
  </svg>,
  // Mic
  <svg key="s3" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/>
    <path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/>
  </svg>,
  // Chart
  <svg key="s4" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/>
    <line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/>
  </svg>,
]

const STEPS = [
  { n: "01", title: "Upload your resume",       desc: "Paste or upload your CV. The AI reads every project, skill, and experience you've listed." },
  { n: "02", title: "Choose your interview",    desc: "Pick the role, target company, interview type (Technical / Behavioral / HR), and difficulty." },
  { n: "03", title: "Talk to the AI",           desc: "Speak or type naturally. The AI follows up on your actual answers — just like a real interviewer." },
  { n: "04", title: "Get your full report",     desc: "Per-question scores, ideal answers, rubric breakdown, hiring recommendation, and analytics." },
]

const FEATURES = [
  { title: "Resume intelligence",  desc: "AI reads your resume and asks about YOUR actual projects, stack, and experience — not generic questions.",
    icon: <svg key="f1" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a10 10 0 100 20 10 10 0 000-20z"/><path d="M12 8v4l3 3"/></svg> },
  { title: "Voice-first interface", desc: "Speak naturally. Our speech engine handles accents, filler words, and pauses gracefully.",
    icon: <svg key="f2" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2"/></svg> },
  { title: "Smart follow-ups",     desc: "Impressive answer? The AI probes deeper. Vague? It gently redirects — just like the best interviewers.",
    icon: <svg key="f3" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg> },
  { title: "Deep analytics",       desc: "Score trend, radar chart, topic breakdown, activity heatmap, streak tracking, and 15+ more metrics.",
    icon: <svg key="f4" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/></svg> },
  { title: "Global leaderboard",   desc: "Compare scores against peers worldwide. Set your profile public and share your progress link.",
    icon: <svg key="f5" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9H4a2 2 0 00-2 2v4a2 2 0 002 2h2"/><path d="M18 9h2a2 2 0 012 2v4a2 2 0 01-2 2h-2"/><path d="M8 6h8v13H8z"/><path d="M10 6V4h4v2"/></svg> },
  { title: "All interview types",  desc: "Technical, Behavioral, HR, Mixed. Difficulty from Very Easy confidence practice through Senior — plus Chill / FAANG / Bar-Raiser personas.",
    icon: <svg key="f6" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/></svg> },
]

const FAQS = [
  { q: "How does InterviewAI personalize questions for me?", a: "When you upload your resume, the AI parses your experience, projects, tech stack, and education. Every question in the interview references your actual background — not a generic template." },
  { q: "What types of interviews can I practice?", a: "Technical (DSA + system design), Behavioral (STAR format), HR (culture fit, motivation, salary), and Mixed. Difficulty runs Very Easy → Senior for confidence practice through senior bar. Pick an interviewer persona: Chill Startup, FAANG Grilling, or Bar-Raiser." },
  { q: "Can I use my voice during interviews?", a: "Yes. The interview page has a microphone button. Speech is transcribed in real time with high accuracy, and the interviewer talks back with natural TTS." },
  { q: "How is my score calculated?", a: "The AI evaluates each answer on relevance, depth, structure, and communication. You get a 0–10 per question and an overall 0–100 score with a hiring recommendation." },
  { q: "Is my data private?", a: "Yes. Your resume and interview transcripts are never shared publicly unless you opt in to public profile and leaderboard. You can delete your data at any time." },
  { q: "Do I need a credit card to start?", a: "No. The Free tier gives you 3 interviews per month with full AI feedback, no card required." },
]

/* ─────────────────────────────────────────────────────────────────────────── */
export default function HomePage() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [faqOpen, setFaqOpen] = useState<number | null>(null)

  useEffect(() => {
    /* animationend → .is-in */
    document.querySelectorAll<HTMLElement>(".appear").forEach((el) =>
      el.addEventListener("animationend", () => el.classList.add("is-in"), { once: true })
    )

    /* rAF fallback */
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const els = document.querySelectorAll<HTMLElement>(".appear")
        const first = els[0]
        if (first && !(first.getAnimations?.().some((a) => a.playState === "running" || a.playState === "finished"))) {
          els.forEach((el) => el.classList.add("is-in"))
        }
      })
    )

    /* Close menu on resize */
    const mq = window.matchMedia("(min-width: 901px)")
    const onResize = () => { if (mq.matches) setMenuOpen(false) }
    mq.addEventListener("change", onResize)
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false) }
    document.addEventListener("keydown", onKey)
    return () => { mq.removeEventListener("change", onResize); document.removeEventListener("keydown", onKey) }
  }, [])

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : ""
  }, [menuOpen])

  const d = (s: number) => ({ "--d": `${s}s` } as React.CSSProperties)

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="lp-grain" aria-hidden />

      {/* ══ STICKY NAV ═════════════════════════════════════════════════════ */}
      <header className="lp-nav">
        <div className="lp-nav-inner">
          {/* Logo */}
          <Link href="/" className="lp-logo">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <g transform="rotate(-30 12 12)">
                <circle cx="7.3" cy="3.2" r="1.45" />
                <rect x="5.5" y="4.7" width="3.6" height="14.6" rx="1.8" />
                <rect x="14.9" y="4.7" width="3.6" height="14.6" rx="1.8" />
                <circle cx="16.7" cy="20.8" r="1.45" />
              </g>
            </svg>
            Interview<span className="lp-logo-dot">.ai</span>
          </Link>

          {/* Desktop links */}
          <nav className="lp-nav-links" aria-label="Primary">
            <Link href="#how-it-works" className="lp-nav-a">How It Works</Link>
            <Link href="#benefits"     className="lp-nav-a">Features</Link>
            <Link href="#pricing"      className="lp-nav-a">Pricing</Link>
            <Link href="#faqs"         className="lp-nav-a">FAQ</Link>
            <Link href="/leaderboard"  className="lp-nav-a">Leaderboard</Link>
            <Link href="/analytics"    className="lp-nav-a">Analytics</Link>
          </nav>

          {/* Right side */}
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Link href="/login?callbackUrl=%2Fsetup" className="lp-nav-a" style={{ marginRight: 4 }}>
              Sign in
            </Link>
            <AuthGateLink href="/setup" className="lp-nav-cta">Start for Free</AuthGateLink>
            <button
              className="lp-burger"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
            >
              <span className="lp-bar" style={{ transform: menuOpen ? "translateY(6.5px) rotate(45deg)" : undefined }} />
              <span className="lp-bar" style={{ opacity: menuOpen ? 0 : 1 }} />
              <span className="lp-bar" style={{ transform: menuOpen ? "translateY(-6.5px) rotate(-45deg)" : undefined }} />
            </button>
          </div>
        </div>

        {/* Mobile full-screen menu */}
        <div className={`lp-mobile-menu${menuOpen ? " open" : ""}`} aria-hidden={!menuOpen}>
          <Link href="#how-it-works" className="lp-nav-a" onClick={() => setMenuOpen(false)}>How It Works</Link>
          <Link href="#benefits"     className="lp-nav-a" onClick={() => setMenuOpen(false)}>Features</Link>
          <Link href="#pricing"      className="lp-nav-a" onClick={() => setMenuOpen(false)}>Pricing</Link>
          <Link href="#faqs"         className="lp-nav-a" onClick={() => setMenuOpen(false)}>FAQ</Link>
          <Link href="/leaderboard"  className="lp-nav-a" onClick={() => setMenuOpen(false)}>Leaderboard</Link>
          <AuthGateLink href="/setup" className="lp-nav-cta" style={{ width: 240, height: 52, fontSize: 16, borderRadius: 12 }} onClick={() => setMenuOpen(false)}>
            Start for Free
          </AuthGateLink>
        </div>
      </header>

      {/* ══ HERO ════════════════════════════════════════════════════════════ */}
      <section className="lp-hero" id="top">
        {/* Video background */}
        <div className="lp-video-bg" aria-hidden>
          <video
            autoPlay muted loop playsInline preload="auto"
            src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260818_072341_50851634-bbc3-4c33-9acc-7647d4db44aa.mp4"
          />
        </div>

        {/* Copy — bottom-centered */}
        <div className="lp-hero-body">
          {/* Badge */}
          <div className="lp-badge appear appear--pop" style={d(0.2)}>
            <svg className="badge-star" width="17" height="19" viewBox="0 0 24 24" fill="white" aria-hidden>
              <path d="M12 2.6C12.55 2.6 12.88 3.15 13.08 4.7c.62 4.7 1.52 5.6 6.22 6.22 1.55.2 2.1.53 2.1 1.08s-.55.88-2.1 1.08c-4.7.62-5.6 1.52-6.22 6.22-.2 1.55-.53 2.1-1.08 2.1s-.88-.55-1.08-2.1c-.62-4.7-1.52-5.6-6.22-6.22C3.15 12.88 2.6 12.55 2.6 12s.55-.88 2.1-1.08c4.7-.62 5.6-1.52 6.22-6.22C11.12 3.15 11.45 2.6 12 2.6Z" />
            </svg>
            AI Mock Interview Platform
          </div>

          {/* H1 */}
          <h1 className="lp-h1">
            <span className="lp-hl">
              <span className="appear appear--mask" style={d(0.38)}>
                Practice with <em className="hero-em">AI agents</em> trained on your
              </span>
            </span>
            <span className="lp-hl">
              <span className="appear appear--mask" style={d(0.56)}>
                resume in minutes.
              </span>
            </span>
          </h1>

          <p className="lp-lede appear appear--soft" style={{ ...d(0.76), animationDuration: "1.25s" }}>
            Adaptive AI interviewers that learn from your experience, ask dynamic follow-up questions, and give brutally honest, per-question feedback.
          </p>

          <div className="lp-hero-actions">
            <AuthGateLink href="/setup" className="lp-btn-hero-solid appear appear--scale" style={d(0.92)}>
              Start Interview
            </AuthGateLink>
            <Link href="#how-it-works" className="lp-btn-hero-ghost appear appear--soft" style={d(1.06)}>
              See how it works
            </Link>
          </div>
        </div>

        {/* Stats strip */}
        <div className="lp-hero-stats">
          {[
            { icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><defs><linearGradient id="g1" x1="3" y1="2" x2="14" y2="22" gradientUnits="userSpaceOnUse"><stop offset="0%" stopColor="#fff" stopOpacity=".4"/><stop offset="100%" stopColor="#444" stopOpacity=".7"/></linearGradient><linearGradient id="g2" x1="3" y1="2" x2="14" y2="22" gradientUnits="userSpaceOnUse"><stop offset="0%" stopColor="#444" stopOpacity=".4"/><stop offset="100%" stopColor="#fff" stopOpacity=".7"/></linearGradient></defs><rect x="3.4" y="2.6" width="7.2" height="18.8" rx="3.6" fill="url(#g1)"/><rect x="13.4" y="2.6" width="7.2" height="18.8" rx="3.6" fill="url(#g2)"/></svg>, text: "4.2M+ interviews conducted" },
            { icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="2.4" y="2.4" width="19.2" height="19.2" rx="6" fill="#fff"/><line x1="12" y1="7" x2="12" y2="14.5" stroke="#111" strokeWidth="1.8" strokeLinecap="round"/><polyline points="8.2,12.4 12,16.2 15.8,12.4" stroke="#111" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none"/></svg>, text: "92% feel more confident" },
            { icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="8" r="4" fill="#6366f1" opacity=".8"/><circle cx="7" cy="10" r="3" fill="#8b5cf6" opacity=".6"/><circle cx="17" cy="10" r="3" fill="#a78bfa" opacity=".6"/><path d="M4 20c0-3.3 3.6-6 8-6s8 2.7 8 6" stroke="#6366f1" strokeWidth="1.5" fill="none"/></svg>, text: "180+ roles covered" },
          ].map((s, i) => (
            <div key={i} className="lp-hero-stat appear appear--stat" style={d(1.1 + i * 0.14)}>
              {s.icon}
              {s.text}
            </div>
          ))}
        </div>
      </section>

      {/* ══ HOW IT WORKS ═══════════════════════════════════════════════════ */}
      <section className="lp-section" id="how-it-works">
        <div className="lp-section-inner">
          <div className="lp-section-header center">
            <div className="lp-section-label">Process</div>
            <h2 className="lp-section-title">From resume to report<br/><em>in four steps</em></h2>
            <p className="lp-section-sub">No setup, no templates. Upload your CV and you&apos;re interviewing in under 60 seconds.</p>
          </div>

          {/* Connecting dot track */}
          <div className="lp-flow-track">
            {["01","02","03","04"].map((n, i) => (
              <div key={i} className="lp-flow-dot-wrap">
                <div className="lp-flow-dot">{n}</div>
              </div>
            ))}
          </div>

          {/* Cards below the track */}
          <div className="lp-step-cards" style={{ marginTop: 16 }}>
            {STEPS.map((s, i) => (
              <div key={i} className="lp-step fade-up" style={d(i * 0.1)}>
                <div className="lp-step-ghost">{s.n}</div>
                <div className="lp-step-icon-wrap">{STEP_ICONS[i]}</div>
                <div className="lp-step-title">{s.title}</div>
                <div className="lp-step-desc">{s.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ FEATURES ═══════════════════════════════════════════════════════ */}
      <section className="lp-section lp-section-alt" id="benefits">
        <div className="lp-section-inner">
          <div className="lp-section-header">
            <div className="lp-section-label">Features</div>
            <h2 className="lp-section-title">Everything you need<br/>to <em>ace your next interview</em></h2>
            <p className="lp-section-sub">Built from the ground up to simulate real interview dynamics, not just Q&amp;A flashcards.</p>
          </div>
          <div className="lp-features">
            {FEATURES.map((f, i) => (
              <div key={i} className="lp-feat fade-up" style={d(i * 0.08)}>
                <div className="lp-feat-icon">{f.icon}</div>
                <div className="lp-feat-title">{f.title}</div>
                <div className="lp-feat-desc">{f.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ PROOF ══════════════════════════════════════════════════════════ */}
      <section className="lp-section" style={{ paddingTop: "clamp(48px,6vw,80px)", paddingBottom: "clamp(48px,6vw,80px)" }}>
        <div className="lp-section-inner">
          <div className="lp-proof-strip">
            {[
              { num: "4.2M+", label: "Mock interviews completed" },
              { num: "92%",   label: "Report feeling more confident after 5 sessions" },
              { num: "180+",  label: "Roles and companies practiced" },
            ].map((p, i) => (
              <div key={i} className="lp-proof-item fade-up" style={d(i * 0.1)}>
                <div className="lp-proof-num">{p.num}</div>
                <div className="lp-proof-label">{p.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ PRICING ════════════════════════════════════════════════════════ */}
      <section className="lp-section lp-section-alt" id="pricing">
        <div className="lp-section-inner">
          <div className="lp-section-header center">
            <div className="lp-section-label">Pricing</div>
            <h2 className="lp-section-title">Simple, <em>honest</em> pricing</h2>
            <p className="lp-section-sub">Start free. No credit card. No catch.</p>
          </div>
          <div className="lp-pricing-grid">
            {/* Free */}
            <div className="lp-plan">
              <div className="lp-plan-label">Free</div>
              <div className="lp-plan-price">$0<span>/month</span></div>
              <div className="lp-plan-desc">Get started immediately, no card required.</div>
              <div className="lp-plan-divider" />
              <div className="lp-plan-features">
                {["3 interviews per month", "Full AI feedback & per-question scores", "Leaderboard access", "Public profile & share link", "Basic analytics"].map((f) => (
                  <div key={f} className="lp-plan-feat">{CHECK} {f}</div>
                ))}
              </div>
              <AuthGateLink href="/setup" className="lp-plan-btn">Start for free →</AuthGateLink>
            </div>

            {/* Pro */}
            <div className="lp-plan lp-plan-featured">
              <div className="lp-plan-label">Pro <span style={{ fontSize: 10, background: "rgba(99,102,241,.3)", color: "#a5b4fc", padding: "2px 8px", borderRadius: 20, letterSpacing: ".08em", marginLeft: 6 }}>COMING SOON</span></div>
              <div className="lp-plan-price">$12<span>/month</span></div>
              <div className="lp-plan-desc">Everything you need to land your dream offer.</div>
              <div className="lp-plan-divider" />
              <div className="lp-plan-features">
                {["Unlimited interviews", "All interview types & difficulties", "Deep analytics dashboard", "Score trend, radar chart, heatmap", "Streak & improvement tracking", "Priority AI (faster responses)", "PDF report export"].map((f) => (
                  <div key={f} className="lp-plan-feat">{CHECK} {f}</div>
                ))}
              </div>
              <AuthGateLink href="/setup" className="lp-plan-btn lp-plan-btn-cta">Join waitlist →</AuthGateLink>
            </div>
          </div>
        </div>
      </section>

      {/* ══ FAQ ════════════════════════════════════════════════════════════ */}
      <section className="lp-section" id="faqs">
        <div className="lp-section-inner">
          <div className="lp-section-header center">
            <div className="lp-section-label">FAQ</div>
            <h2 className="lp-section-title">Questions? <em>Answered.</em></h2>
          </div>
          <div className="lp-faq-list">
            {FAQS.map((f, i) => (
              <div key={i} className={`lp-faq-item${faqOpen === i ? " open" : ""}`}>
                <button className="lp-faq-q" onClick={() => setFaqOpen(faqOpen === i ? null : i)}>
                  {f.q}
                  <span className="lp-faq-icon">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>
                  </span>
                </button>
                <div className="lp-faq-a">{f.a}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ FINAL CTA ══════════════════════════════════════════════════════ */}
      <section className="lp-section lp-cta-final" id="start">
        <div className="lp-section-inner">
          <p className="lp-section-label" style={{ textAlign: "center" }}>Ready?</p>
          <h2 className="lp-cta-glow">Your next offer starts here.</h2>
          <p className="lp-cta-sub">Join thousands of candidates who practice smarter and walk into interviews with confidence.</p>
          <div className="lp-cta-actions">
            <AuthGateLink href="/setup" className="lp-btn-hero-solid">Start Interview, it&apos;s free</AuthGateLink>
            <Link href="/leaderboard" className="lp-btn-hero-ghost">View leaderboard</Link>
          </div>
        </div>
      </section>

      {/* ══ FOOTER ═════════════════════════════════════════════════════════ */}
      <footer className="lp-footer">
        <div className="lp-logo" style={{ fontSize: 14 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <g transform="rotate(-30 12 12)">
              <circle cx="7.3" cy="3.2" r="1.45"/><rect x="5.5" y="4.7" width="3.6" height="14.6" rx="1.8"/>
              <rect x="14.9" y="4.7" width="3.6" height="14.6" rx="1.8"/><circle cx="16.7" cy="20.8" r="1.45"/>
            </g>
          </svg>
          Interview<span className="lp-logo-dot">.ai</span>
        </div>
        <div className="lp-footer-links">
          <Link href="#how-it-works" className="lp-footer-link">How it works</Link>
          <Link href="#pricing"      className="lp-footer-link">Pricing</Link>
          <Link href="/leaderboard"  className="lp-footer-link">Leaderboard</Link>
          <Link href="/analytics"    className="lp-footer-link">Analytics</Link>
          <Link href="/settings"     className="lp-footer-link">Settings</Link>
        </div>
        <div>© {new Date().getFullYear()} InterviewAI</div>
      </footer>
    </>
  )
}
