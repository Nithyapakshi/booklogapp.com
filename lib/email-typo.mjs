// "Did you mean ...?" for common email domain typos (gmial.com, hotmial.com, gmail.con).
// Only ever a suggestion: the reader decides. Never changes what they typed.

// Common personal email domains, roughly most used first (ties go to the earlier one).
export const KNOWN_DOMAINS = [
  "gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "live.com",
  "googlemail.com", "hotmail.co.uk", "yahoo.co.uk", "yahoo.co.in", "ymail.com", "msn.com",
  "me.com", "mac.com", "aol.com", "protonmail.com", "proton.me", "gmx.com", "mail.com",
  "zoho.com", "yandex.com", "rediffmail.com", "comcast.net", "btinternet.com", "sky.com",
  "email.com", "qq.com", "163.com", "fastmail.com", "hey.com", "tutanota.com", "duck.com",
]

const KNOWN = new Set(KNOWN_DOMAINS)

// Mistyped ".com" endings, fixed on any domain (company.con -> company.com).
const COM_TYPOS = ["con", "cmo", "ocm", "comm", "cpm", "vom", "xom", "om", "co m"]

// Optimal string alignment distance: insertions, deletions, substitutions and
// swaps of two neighbouring letters (gmial -> gmail) each count as 1.
export function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}

// Splits "yahoo.co.uk" into the name ("yahoo") and the ending ("co.uk").
function parts(domain) {
  const dot = domain.indexOf(".")
  return dot < 0 ? [domain, ""] : [domain.slice(0, dot), domain.slice(dot + 1)]
}

// Endings that are a short ".com" for a known provider (gmail.co, gmail.cm). Only fixed
// when the name is a known provider, because company.co is a real address.
const SHORT_COM = ["co", "cm", "c", "cim", "comn", "cpom"]

function closestKnown(domain) {
  const [name, ending] = parts(domain)
  if (SHORT_COM.includes(ending)) {
    const hit = KNOWN_DOMAINS.find((k) => k === `${name}.com`)
    if (hit) return hit
  }
  // Compare names only against providers with the same ending, so a real address on
  // another country ending (hotmail.fr, outlook.de) is never flagged.
  const limit = name.length >= 6 ? 2 : 1
  let best = null
  let bestDist = Infinity
  for (const known of KNOWN_DOMAINS) {
    const [kName, kEnding] = parts(known)
    const fixedEnding = SHORT_COM.includes(ending) ? "com" : ending
    if (kEnding !== fixedEnding) continue
    const dist = editDistance(name, kName)
    if (dist > 0 && dist <= limit && dist < bestDist) {
      best = known
      bestDist = dist
    }
  }
  return best
}

// Returns the corrected full address, or null when there is nothing to suggest.
export function suggestEmail(input) {
  if (typeof input !== "string") return null
  const email = input.trim()
  const at = email.lastIndexOf("@")
  if (at < 1 || at === email.length - 1) return null
  const local = email.slice(0, at)
  const domain = email.slice(at + 1).toLowerCase()
  if (KNOWN.has(domain)) return null

  let fixed = domain
  // gmail -> gmail.com (domain typed with no ending at all)
  if (!fixed.includes(".")) {
    const bare = KNOWN_DOMAINS.find((k) => k.split(".")[0] === fixed)
    if (bare) return `${local}@${bare}`
  }
  // company.con -> company.com
  const dot = fixed.lastIndexOf(".")
  if (dot > 0 && COM_TYPOS.includes(fixed.slice(dot + 1))) fixed = `${fixed.slice(0, dot)}.com`

  if (KNOWN.has(fixed)) return `${local}@${fixed}`
  const near = closestKnown(fixed)
  if (near) return `${local}@${near}`
  return fixed !== domain ? `${local}@${fixed}` : null
}
