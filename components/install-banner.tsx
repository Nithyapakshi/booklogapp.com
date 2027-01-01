"use client"

import { useEffect, useState, type ReactNode } from "react"
import { INSTALL_READY } from "@/lib/install-prompt"
import { track } from "@/lib/usage"

// Android's own install prompt only exists while the browser is offering it. This is the shape of that event, which
// TypeScript's DOM library does not describe.
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice?: Promise<{ outcome: "accepted" | "dismissed" }> }

// One session's dismissal, so the bar does not nag on every page the reader opens in that tab. Both bars share it: a
// reader who has said no once on a phone has said no.
const SESSION_KEY = "booklog.install.dismissed"
// Counted once per session, so the numbers mean visits that saw the bar.
const SHOWN_KEY = "booklog.install.shown"
type InstallWindow = Window & { __booklogInstall?: InstallPrompt | null }

// The two iPhone lines, word for word as the owner approved them on 1 Jan 2027. iOS gives a website no way to install
// itself, so the bar can only point at the browser's own Share menu, and the line has to say where Share sits in that
// browser: Safari at the bottom of the screen, Chrome beside the address bar.
const IOS_HINTS = {
  safari: "tap the Share button at the bottom of your screen, then Add to Home Screen.",
  chrome: "tap Share next to the address bar, then Add to Home Screen.",
} as const
type IosBrowser = keyof typeof IOS_HINTS

// Which iPhone browser this is, if it is one we have words for. iPadOS reports itself as a Mac, so touch points are what
// tell an iPad apart from a laptop. Only Safari and Chrome get a line: the other iPhone browsers keep Share somewhere
// else, and pointing a reader at the wrong place is worse than saying nothing.
export function iosBrowser(userAgent: string, maxTouchPoints: number): IosBrowser | null {
  const phone = /iPhone|iPad|iPod/.test(userAgent)
  const tablet = /Macintosh/.test(userAgent) && maxTouchPoints > 1
  if (!phone && !tablet) return null
  if (/CriOS/.test(userAgent)) return "chrome"
  if (/FxiOS|EdgiOS|OPiOS|GSA\//.test(userAgent)) return null
  return /Safari/.test(userAgent) ? "safari" : null
}

// The slim install bar above the phone tab bar (owner, 1 Jan 2027). Android gets a button, because Chrome offers its own
// install prompt and the page can open it on the reader's tap. iPhone gets the same bar with no button, because iOS
// offers nothing to press: the most a page can do there is point at Share. Neither appears once BookLog is installed or
// when the reader is already inside the installed app.
export function InstallBanner() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null)
  const [ios, setIos] = useState<IosBrowser | null>(null)
  const [hidden, setHidden] = useState(true)
  const [phone, setPhone] = useState(true)

  useEffect(() => {
    const installed = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true
    let dismissed = false
    try { dismissed = sessionStorage.getItem(SESSION_KEY) === "1" } catch {}
    if (installed || dismissed) return

    // iPhone first: there is no event to wait for there, since iOS never offers a prompt. The hint is true whenever the
    // app is not already installed, so it shows on the first phone page the reader opens.
    const browser = iosBrowser(navigator.userAgent || "", navigator.maxTouchPoints || 0)
    if (browser) { setIos(browser); setHidden(false) }

    // The offer is kept by the script in the page head (lib/install-prompt.ts), because it usually comes before this bar
    // exists. Pick it up now if it is already there, or when it comes.
    setPhone(/Android|Mobi/i.test(navigator.userAgent || ""))
    const onPrompt = () => {
      const offer = (window as InstallWindow).__booklogInstall
      if (!offer) return
      setPrompt(offer)
      setHidden(false)
    }
    onPrompt()
    const onInstalled = () => { setPrompt(null); setIos(null); setHidden(true) }
    window.addEventListener(INSTALL_READY, onPrompt)
    window.addEventListener("appinstalled", onInstalled)
    return () => {
      window.removeEventListener(INSTALL_READY, onPrompt)
      window.removeEventListener("appinstalled", onInstalled)
    }
  }, [])

  // Counted once per session, on a phone or a desktop, whenever the bar is actually on screen.
  const shown = !hidden && !!(ios || prompt)
  const platform = ios ? `ios_${ios}` : phone ? "android" : "desktop"
  useEffect(() => {
    // The iPhone line is hidden on a wide screen (an iPad), so it is not counted there.
    if (!shown || (ios && !window.matchMedia("(max-width: 767px)").matches)) return
    try {
      if (sessionStorage.getItem(SHOWN_KEY)) return
      sessionStorage.setItem(SHOWN_KEY, "1")
    } catch { return }
    track("install.shown", { platform })
  }, [shown, ios, platform])

  const dismiss = () => {
    track("install.dismissed", { platform })
    setHidden(true)
    try { sessionStorage.setItem(SESSION_KEY, "1") } catch {}
  }

  const install = async () => {
    if (!prompt) return
    // The browser's own prompt takes over from here; our bar steps aside rather than sitting behind it.
    setHidden(true)
    track("install.clicked")
    try {
      await prompt.prompt()
      const choice = await prompt.userChoice
      if (choice) track("install.answered", { outcome: choice.outcome })
    } catch {}
    setPrompt(null)
    ;(window as InstallWindow).__booklogInstall = null // an offer can be used once
  }

  if (hidden) return null

  // iPhone: the bar points at Share and has nothing to press. That advice only makes sense on a phone, so it stays there.
  if (ios) {
    return (
      <Bar onDismiss={dismiss} phoneOnly>
        <strong style={{ fontWeight: 600 }}>Add BookLog to your Home Screen:</strong>{" "}
        {hintLine(ios)}
      </Bar>
    )
  }

  if (!prompt) return null

  return (
    <Bar onDismiss={dismiss} action={<InstallButton onClick={install} />}>
      {phone ? "Get BookLog on your home screen" : "Get BookLog on your computer"}
    </Bar>
  )
}

// The approved sentence, with the Share glyph sitting right before the word Share so the thing to look for is the thing
// shown.
function hintLine(browser: IosBrowser) {
  const line: string = IOS_HINTS[browser]
  const at = line.indexOf("Share")
  if (at < 0) return line
  return <>{line.slice(0, at)}<ShareGlyph />{line.slice(at)}</>
}

function ShareGlyph() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="11" height="13" viewBox="0 0 12 15" fill="none" stroke="currentColor"
      strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      style={{ display: "inline-block", verticalAlign: "-1px", margin: "0 2px" }}>
      <path d="M6 1v8" />
      <path d="M3.3 3.6 6 1l2.7 2.6" />
      <path d="M2.2 6.2H1V14h10V6.2H9.8" />
    </svg>
  )
}

function Bar({ children, action, onDismiss, phoneOnly }: { children: ReactNode; action?: ReactNode; onDismiss: () => void; phoneOnly?: boolean }) {
  // Placement is all classes, never an inline style: an inline display or bottom would win over the breakpoints. On a
  // phone the bar sits above the tab bar; on a desktop it is a small card in the
  // bottom right corner, clear of the sidebar and its account controls.
  return (
    <div className={`${phoneOnly ? "md:hidden " : ""}flex fixed left-0 right-0 z-40 bottom-[60px] border-t md:left-auto md:right-6 md:bottom-6 md:w-[380px] md:rounded-xl md:border md:shadow-lg`} data-testid="install-banner"
      style={{ alignItems: "center", gap: 10, background: "var(--bl-fff)", borderColor: "var(--bl-e0d5c4)", padding: "10px 12px" }}>
      <img src="/icons/icon-192.png" alt="" width={28} height={28} style={{ borderRadius: 6, flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0, fontSize: 13, color: "var(--bl-1a1208)", lineHeight: 1.25, fontFamily: "'DM Sans', sans-serif" }}>
        {children}
      </div>
      {action}
      <button type="button" onClick={onDismiss} aria-label="Dismiss install prompt"
        style={{ width: 22, height: 22, display: "grid", placeItems: "center", border: "none", background: "none", color: "var(--bl-8a7560)", cursor: "pointer", flexShrink: 0 }}>
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </div>
  )
}

function InstallButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      style={{ padding: "6px 12px", background: "var(--bl-c17f3e)", color: "var(--bl-primary-ink)", border: "none", borderRadius: 7, fontSize: 12, fontWeight: 500, fontFamily: "'DM Sans', sans-serif", whiteSpace: "nowrap", cursor: "pointer" }}>
      Install
    </button>
  )
}
