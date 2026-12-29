// Short links: booklogapp.com/go/<slug> forwards to /home with UTM tags, so links we share look
// clean and the visit is still credited to its source (lib/signup-source.ts reads the tags on /home).
//
// To add a link: add one line below. Slugs and tags use lower case letters, digits, _ and - only.
// Forwards are temporary (307), so a tag can be changed later without browsers caching the old one.
// Any extra query on the short link (e.g. ?ref=x) is passed through by Next.js.

export const SHORT_LINKS = {
  // Dubai book club outreach, 28 Nov 2026
  safar: { source: "bookclub", medium: "outreach", campaign: "safar" },
  bookends: { source: "bookclub", medium: "outreach", campaign: "bookends" },
  downtown: { source: "bookclub", medium: "outreach", campaign: "downtown" },
  elf: { source: "bookclub", medium: "outreach", campaign: "elf" },
  bookcellar: { source: "bookclub", medium: "outreach", campaign: "bookcellar" },
  afewgoodpages: { source: "bookclub", medium: "outreach", campaign: "afewgoodpages" },
  // Book clubs beyond Dubai (UK, US, Australia, India), 1 Dec 2026
  london2030: { source: "bookclub", medium: "outreach", campaign: "london2030" },
  sciphil: { source: "bookclub", medium: "outreach", campaign: "sciphil" },
  londonsilent: { source: "bookclub", medium: "outreach", campaign: "londonsilent" },
  bookswapbrunch: { source: "bookclub", medium: "outreach", campaign: "bookswapbrunch" },
  bristolbookgang: { source: "bookclub", medium: "outreach", campaign: "bristolbookgang" },
  londonseasonal: { source: "bookclub", medium: "outreach", campaign: "londonseasonal" },
  sbcnyc: { source: "bookclub", medium: "outreach", campaign: "sbcnyc" },
  hmmmbooks: { source: "bookclub", medium: "outreach", campaign: "hmmmbooks" },
  novelsofny: { source: "bookclub", medium: "outreach", campaign: "novelsofny" },
  millennialish: { source: "bookclub", medium: "outreach", campaign: "millennialish" },
  sfnotquite: { source: "bookclub", medium: "outreach", campaign: "sfnotquite" },
  chicagosbc: { source: "bookclub", medium: "outreach", campaign: "chicagosbc" },
  bigideas: { source: "bookclub", medium: "outreach", campaign: "bigideas" },
  booksandus: { source: "bookclub", medium: "outreach", campaign: "booksandus" },
  westernclassics: { source: "bookclub", medium: "outreach", campaign: "westernclassics" },
  sydneyyoung: { source: "bookclub", medium: "outreach", campaign: "sydneyyoung" },
  bookcorner: { source: "bookclub", medium: "outreach", campaign: "bookcorner" },
  weekendbookclub: { source: "bookclub", medium: "outreach", campaign: "weekendbookclub" },
  byobblr: { source: "bookclub", medium: "outreach", campaign: "byobblr" },
  friction: { source: "bookclub", medium: "outreach", campaign: "friction" },
  // Personal network post, 1 Dec 2026
  linkedin: { source: "linkedin", medium: "social", campaign: "dec1_post" },
  whatsapp: { source: "whatsapp", medium: "social", campaign: "dec1_post" },
  // Community post, 1 Dec 2026
  indiehackers: { source: "indiehackers", medium: "indiehackers", campaign: "ih_post1" },
  // Daily book club outreach (US, UK, UAE, India), from 10 Dec 2026
  cosylondon: { source: "bookclub", medium: "outreach", campaign: "cosylondon" },
  sbcabudhabi: { source: "bookclub", medium: "outreach", campaign: "sbcabudhabi" },
  readakitaab: { source: "bookclub", medium: "outreach", campaign: "readakitaab" },
  // Daily book club outreach, 15 Dec 2026
  mumbaibookies: { source: "bookclub", medium: "outreach", campaign: "mumbaibookies" },
  kitaabclub: { source: "bookclub", medium: "outreach", campaign: "kitaabclub" },
  sbcdubai: { source: "bookclub", medium: "outreach", campaign: "sbcdubai" },
  // Daily book club outreach, 17 Dec 2026
  "100pageclub": { source: "bookclub", medium: "outreach", campaign: "100pageclub" },
  brokebibliophiles: { source: "bookclub", medium: "outreach", campaign: "brokebibliophiles" },
  onthesamepage: { source: "bookclub", medium: "outreach", campaign: "onthesamepage" },
  // Daily book club outreach, 19 Dec 2026 (US/UK)
  feministbookclub: { source: "bookclub", medium: "outreach", campaign: "feministbookclub" },
  bookshelffriends: { source: "bookclub", medium: "outreach", campaign: "bookshelffriends" },
  wellreadsistas: { source: "bookclub", medium: "outreach", campaign: "wellreadsistas" },
  // Daily book club outreach, 20 Dec 2026 (Dubai, London, US)
  papercutsbookclub: { source: "bookclub", medium: "outreach", campaign: "papercutsbookclub" },
  queergirlsbookclub: { source: "bookclub", medium: "outreach", campaign: "queergirlsbookclub" },
  mochagirlsread: { source: "bookclub", medium: "outreach", campaign: "mochagirlsread" },
  // Product Hunt launch, 5 Jan 2027
  producthunt: { source: "producthunt", medium: "launch", campaign: "ph_launch" },
  // Bookwarm Book Club outreach, 29 Dec 2026
  bookwarmbookclub: { source: "bookclub", medium: "outreach", campaign: "bookwarmbookclub" },
}

const TAG = /^[a-z0-9_-]{1,40}$/

export function shortLinkDestination({ source, medium, campaign }) {
  return `/home?utm_source=${source}&utm_medium=${medium}&utm_campaign=${campaign}`
}

export function shortLinkRedirects(links = SHORT_LINKS) {
  return Object.entries(links).map(([slug, tags]) => {
    for (const v of [slug, tags.source, tags.medium, tags.campaign]) {
      if (!TAG.test(v)) throw new Error(`Bad short link tag: ${v}`)
    }
    return { source: `/go/${slug}`, destination: shortLinkDestination(tags), permanent: false }
  })
}
