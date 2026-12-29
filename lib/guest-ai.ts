// Signed-out Ask AI is counted per device, so the browser keeps a device id in localStorage. It is not an
// identity and it is not a secret: it only lets the database count one browser's requests for the day.
// Clearing storage gives a fresh allowance, which is why the cap is a brake rather than the whole defence.

export const GUEST_AI_DEVICE_KEY = "booklog-device"

// Shown when the day's allowance is used up. It lives here, not in the action file: a "use server" module may
// only export async functions.
export const GUEST_AI_LIMIT_MESSAGE = "You have used today's free AI searches. Sign in to keep going."

// 32 lower-case hex characters, the shape the database accepts.
export function isDeviceId(value: unknown): boolean {
  return typeof value === "string" && /^[a-f0-9]{32}$/.test(value)
}

export function newDeviceId(): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === "function") return c.randomUUID().replace(/-/g, "")
  const bytes = new Uint8Array(16)
  c.getRandomValues(bytes)
  return Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("")
}

// The id this browser uses, created on first use.
export function guestDeviceId(): string {
  try {
    const saved = window.localStorage.getItem(GUEST_AI_DEVICE_KEY)
    if (isDeviceId(saved)) return saved as string
    const id = newDeviceId()
    window.localStorage.setItem(GUEST_AI_DEVICE_KEY, id)
    return id
  } catch {
    return newDeviceId()
  }
}
