import type { Metadata } from "next"
import ComparisonLanding from "@/components/comparison-landing"
import { COMPARISON_PAGES } from "@/lib/comparison-pages"
import { PUBLIC_ORIGIN } from "@/lib/public-discovery"

// Public answer page for a buyer question (AgentFirst fixes, 31 Dec 2026). Copy lives in lib/comparison-pages.ts.
const page = COMPARISON_PAGES["/track-books-i-have-read"]

export const metadata: Metadata = {
  title: page.title,
  description: page.description,
  alternates: { canonical: `${PUBLIC_ORIGIN}/track-books-i-have-read` },
  openGraph: { title: page.title, description: page.description, url: `${PUBLIC_ORIGIN}/track-books-i-have-read`, siteName: "BookLog", type: "website" },
}

export default function Page() {
  return <ComparisonLanding page={page} />
}
