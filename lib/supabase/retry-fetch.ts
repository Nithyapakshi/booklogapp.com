// One automatic retry when a request to Supabase dies on the way: a network
// failure, our own 20 second timeout, or a 500/502/503/504 reply. Reads (GET and
// HEAD) and the sign-in/token call are retried once after a short pause. Other
// writes are never retried and never timed out here, so a save can never run
// twice and a long import behaves exactly as before.

const RETRY_STATUS = new Set([500, 502, 503, 504])
const TIMEOUT_MS = 20000
const PAUSE_MS = 800

function urlOf(input: RequestInfo | URL): string {
  return typeof input === "string" ? input : input instanceof URL ? input.href : input.url
}

function methodOf(input: RequestInfo | URL, init?: RequestInit): string {
  if (init?.method) return init.method.toUpperCase()
  if (typeof Request !== "undefined" && input instanceof Request) return input.method.toUpperCase()
  return "GET"
}

function retryable(input: RequestInfo | URL, init?: RequestInit): boolean {
  const m = methodOf(input, init)
  if (m === "GET" || m === "HEAD") return true
  // The sign-in and token-refresh call: if the server killed it before finishing,
  // one more attempt is safe and keeps the reader signed in.
  return m === "POST" && urlOf(input).includes("/auth/v1/token")
}

class CallerAbort extends Error {}

// One attempt with our own timeout. If the caller's own signal aborts, that is a
// cancel, not a failure: marked so it is never retried.
function attempt(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const ctl = new AbortController()
  const caller = init?.signal ?? (typeof Request !== "undefined" && input instanceof Request ? input.signal : null)
  const onAbort = () => ctl.abort()
  if (caller) {
    if (caller.aborted) return Promise.reject(new CallerAbort())
    caller.addEventListener("abort", onAbort)
  }
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  const next: RequestInit = { ...(init || {}), signal: ctl.signal }
  return fetch(input as any, next)
    .finally(() => {
      clearTimeout(timer)
      if (caller) caller.removeEventListener("abort", onAbort)
    })
    .catch((err) => {
      if (caller?.aborted) throw new CallerAbort()
      throw err
    })
}

// Records one usage event when a retry ran, so the daily error watch can tell a
// hidden stall from a quiet day. Fire and forget; never in the reader's way.
function noteRetry(input: RequestInfo | URL, ok: boolean): void {
  try {
    const kind = urlOf(input).includes("/auth/v1/") ? "auth" : "read"
    import("@/lib/usage")
      .then(({ track }) => track("network.retry", { kind, ok }))
      .catch(() => {})
  } catch {}
}

export async function fetchWithRetry(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const canRetry = retryable(input, init)
  try {
    const res = await attempt(input, init)
    if (!canRetry || !RETRY_STATUS.has(res.status)) return res
    // Server answered with a stall error: wait a beat and try once more.
    await new Promise((r) => setTimeout(r, PAUSE_MS))
    const again = await attempt(input, init)
    noteRetry(input, again.ok)
    return again
  } catch (err) {
    if (err instanceof CallerAbort || !canRetry) throw err
    // Request never got an answer (offline, dropped, or our timeout): one more try.
    await new Promise((r) => setTimeout(r, PAUSE_MS))
    const res = await attempt(input, init)
    noteRetry(input, res.ok)
    return res
  }
}
