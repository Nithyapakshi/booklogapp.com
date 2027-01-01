import "./globals.css"
import type React from "react"
import type { Metadata, Viewport } from "next"
import { AuthProvider } from "@/components/auth/auth-provider"
import { ThemeProvider } from "@/components/theme-provider"
import { BookProvider } from "@/lib/book-context"
import { SourceCapture } from "@/components/source-capture"
import { WebAnalytics } from "@/components/web-analytics"
import { CAPTURE_INSTALL_PROMPT } from "@/lib/install-prompt"

export const metadata: Metadata = {
  title: "BookLog - Track Your Reading Journey",
  description: "Keep track of your books, organize your collection, and share recommendations with friends.",
    generator: 'v0.dev',
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
}

// Browser/OS chrome colour for the installed app. Width/initial-scale stay at Next's defaults.
export const viewport: Viewport = {
  themeColor: "#c17f3e",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-background">
        <script dangerouslySetInnerHTML={{ __html: CAPTURE_INSTALL_PROMPT }} />
        <SourceCapture />
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem storageKey="booklog-theme" disableTransitionOnChange>
        <AuthProvider>
          <BookProvider>{children}</BookProvider>
        </AuthProvider>
        </ThemeProvider>
        <WebAnalytics />
      </body>
    </html>
  )
}


import './globals.css'
