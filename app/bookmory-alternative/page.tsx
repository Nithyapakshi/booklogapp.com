import type { Metadata } from "next"
import ComparisonLanding from "@/components/comparison-landing"
import { COMPARISON_PAGES } from "@/lib/comparison-pages"
import { PUBLIC_ORIGIN } from "@/lib/public-discovery"

// Public comparison landing page (search growth plan, 1 Dec 2026). Copy lives in lib/comparison-pages.ts.
const page = COMPARISON_PAGES["/bookmory-alternative"]

export const metadata: Metadata = {
  title: page.title,
  description: page.description,
  alternates: { canonical: `${PUBLIC_ORIGIN}/bookmory-alternative` },
  openGraph: { title: page.title, description: page.description, url: `${PUBLIC_ORIGIN}/bookmory-alternative`, siteName: "BookLog", type: "website" },
}

export default function Page() {
  return <ComparisonLanding page={page} />
}
