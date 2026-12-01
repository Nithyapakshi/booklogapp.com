import type { Metadata } from "next"
import ComparisonLanding from "@/components/comparison-landing"
import { COMPARISON_PAGES } from "@/lib/comparison-pages"
import { PUBLIC_ORIGIN } from "@/lib/public-discovery"

// Public comparison landing page (search growth plan, 1 Dec 2026). Copy lives in lib/comparison-pages.ts.
const page = COMPARISON_PAGES["/best-book-tracker-app"]

export const metadata: Metadata = {
  title: page.title,
  description: page.description,
  alternates: { canonical: `${PUBLIC_ORIGIN}/best-book-tracker-app` },
  openGraph: { title: page.title, description: page.description, url: `${PUBLIC_ORIGIN}/best-book-tracker-app`, siteName: "BookLog", type: "website" },
}

export default function Page() {
  return <ComparisonLanding page={page} />
}
