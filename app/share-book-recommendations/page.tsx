import type { Metadata } from "next"
import ComparisonLanding from "@/components/comparison-landing"
import { COMPARISON_PAGES } from "@/lib/comparison-pages"
import { PUBLIC_ORIGIN } from "@/lib/public-discovery"

// Public landing page for readers who share recommendations (AI findability, 29 Dec 2026). Copy lives in lib/comparison-pages.ts.
const page = COMPARISON_PAGES["/share-book-recommendations"]

export const metadata: Metadata = {
  title: page.title,
  description: page.description,
  alternates: { canonical: `${PUBLIC_ORIGIN}/share-book-recommendations` },
  openGraph: { title: page.title, description: page.description, url: `${PUBLIC_ORIGIN}/share-book-recommendations`, siteName: "BookLog", type: "website" },
}

export default function Page() {
  return <ComparisonLanding page={page} />
}
