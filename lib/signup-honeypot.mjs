// Signup honeypot (Dec 2026).
//
// A text box that real readers never see, cannot reach with the keyboard and that screen readers
// skip. A browser that fills it in is stopping before any request to Supabase, so no account is
// created and no email is sent.
//
// Limit: this is a browser-side signal only. Signup goes from the browser straight to Supabase
// Auth with the public key, so a script that calls Supabase directly never sees this box.
//
// Never record the box's value or the typed email.

// On for Vercel preview and production builds, so a preview runs exactly what production would.
// Local builds report nothing and stay off. To turn it off, revert the release.
export function honeypotEnabled(vercelEnv) {
  return vercelEnv === "preview" || vercelEnv === "production"
}

// Any content at all counts, including spaces: no reader can type into this box.
export function honeypotTripped(value) {
  return typeof value === "string" && value.length > 0
}

// Neutral name and id: no autofill or password-manager heuristic maps them to a known field
// (they avoid name, email, phone, address, company, url, website, nickname, username).
export const HONEYPOT_FIELD = "bl_shelf_mark"

// What a stopped submit shows. Same wording as any unexpected failure, so it tells a script
// nothing and a reader caught by mistake can simply press the button again.
export const HONEYPOT_STOP_TEXT = "Something went wrong. Please try again."
