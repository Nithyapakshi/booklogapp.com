"use client"

// Vercel Web Analytics page views (no cookies). Every address is cleaned first: see lib/analytics-redact.ts.
import { Analytics } from "@vercel/analytics/next"
import { beforeSendAnalytics } from "@/lib/analytics-redact"

export function WebAnalytics() {
  return <Analytics beforeSend={beforeSendAnalytics} />
}
