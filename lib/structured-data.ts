// Structured data (schema.org JSON-LD) for the public pages. Facts only: no ratings, reviews,
// user counts or endorsements. Rendered server-side with jsonLd() so "<" can never close the tag.
import { PUBLIC_ORIGIN, HOME_DESCRIPTION } from "@/lib/public-discovery"

// BookLog's own public accounts. Add a profile here only once it is live.
export const BOOKLOG_PROFILES = [
  "https://x.com/booklogapp",
  "https://www.instagram.com/booklog_app/",
] as const

export const organization = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${PUBLIC_ORIGIN}/#organization`,
  name: "BookLog",
  url: `${PUBLIC_ORIGIN}/home`,
  logo: `${PUBLIC_ORIGIN}/icons/icon-512.png`,
  sameAs: [...BOOKLOG_PROFILES],
}

export const webApplication = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  "@id": `${PUBLIC_ORIGIN}/#webapp`,
  name: "BookLog",
  url: `${PUBLIC_ORIGIN}/home`,
  description: HOME_DESCRIPTION,
  applicationCategory: "LifestyleApplication",
  operatingSystem: "Web",
  browserRequirements: "Requires a modern web browser",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  publisher: { "@id": `${PUBLIC_ORIGIN}/#organization` },
}

export function jsonLd(data: object): string {
  return JSON.stringify(data).replace(/</g, "\\u003c")
}
