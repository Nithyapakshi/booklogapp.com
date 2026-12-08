// Public comparison landing pages (search growth plan, 1 Dec 2026).
// Same layout as /goodreads-alternative. Copy rules: only facts about BookLog that are live today,
// and only plain, checkable descriptions of other apps. No prices, ratings or claims about them.
// Static pages: no data, no sign-in. Signups are credited to the landing page by lib/signup-source.ts.

export interface ComparisonPage {
  path: "/storygraph-alternative" | "/bookmory-alternative" | "/best-book-tracker-app"
  title: string
  description: string
  eyebrow: string
  heading: string
  lead: string
  badge: string
  reasonsLabel: string
  reasons: { icon: string[]; title: string; text: string }[]
  stepsTitle: string
  steps: { title: string; text: string }[]
  closingTitle: string
  closingText: string
}

const ICON_SHELVES = ["M4 4h16v16H4z", "M4 10h16", "M10 10v10"]
const ICON_STATS = ["M4 20V10", "M10 20V4", "M16 20v-7", "M21 20H3"]
const ICON_FREE = ["M12 3l7 4v5c0 4.5-3 8-7 9-4-1-7-4.5-7-9V7z", "M9 12l2 2 4-4"]
const ICON_SCREENS = ["M3 5h18v11H3z", "M8 20h8", "M12 16v4"]
const ICON_IMPORT = ["M12 3v12", "M7 10l5 5 5-5", "M5 21h14"]

const START_STEPS = [
  { title: "Sign up free", text: "Use Google or your email. No app to install: BookLog works in the browser on your phone, tablet or computer." },
  { title: "Add your books", text: "Search by title or author, or scan a barcode. Coming from Goodreads? Upload your Goodreads export and your shelves come with you." },
  { title: "Pick your next read", text: "Move books between Reading, Want to Read and Completed, rate what you finish, and get picks based on what you loved." },
]

export const COMPARISON_PAGES: Record<ComparisonPage["path"], ComparisonPage> = {
  "/storygraph-alternative": {
    path: "/storygraph-alternative",
    title: "BookLog | A Simple, Free StoryGraph Alternative",
    description: "Looking for a StoryGraph alternative? BookLog is a free, simple reading log in your browser: clear shelves, ratings, private notes, reading stats and book picks.",
    eyebrow: "FOR STORYGRAPH READERS",
    heading: "A simpler place to log your reading.",
    lead: "StoryGraph is built around detailed charts and mood tags. BookLog keeps it simple: clear shelves for what you are reading, what is next and what you finished, with ratings, notes, stats and book picks.",
    badge: "Your reading, at a glance",
    reasonsLabel: "Why readers choose BookLog",
    reasons: [
      { icon: ICON_SHELVES, title: "Clear shelves, nothing extra", text: "Reading, Want to Read, Completed, Recommendations and On Hold. Ratings and private notes on every book." },
      { icon: ICON_STATS, title: "Stats without the homework", text: "See how many books you finished, by month, plus your top genres, authors and average rating. No tagging needed." },
      { icon: ICON_FREE, title: "Free to use", text: "Every BookLog feature is free today. Your notes stay private, and you can export your library as a CSV file." },
    ],
    stepsTitle: "How to start",
    steps: START_STEPS,
    closingTitle: "Keep your reading log simple.",
    closingText: "Track what you read, remember what you thought, find what is next.",
  },
  "/bookmory-alternative": {
    path: "/bookmory-alternative",
    title: "BookLog | A Free Bookmory Alternative That Works in Your Browser",
    description: "Looking for a Bookmory alternative? BookLog is a free reading log that works in any browser: shelves, ratings, private notes, reading stats and book picks.",
    eyebrow: "FOR BOOKMORY READERS",
    heading: "Your reading log, on any screen.",
    lead: "Bookmory is a mobile app built around reading timers and journals. BookLog is a free reading log in your browser, on phone, tablet or computer, with shelves, ratings, private notes, stats and book picks.",
    badge: "Same library on every device",
    reasonsLabel: "Why readers choose BookLog",
    reasons: [
      { icon: ICON_SCREENS, title: "Works on any screen", text: "Open BookLog in your browser on your phone, tablet or computer. Sign in and your library is there." },
      { icon: ICON_SHELVES, title: "Shelves, ratings and notes", text: "Reading, Want to Read, Completed, Recommendations and On Hold, with ratings and private notes on every book." },
      { icon: ICON_FREE, title: "Free, nothing to install", text: "Every BookLog feature is free today, and there is no app to download. Export your library as a CSV file whenever you like." },
    ],
    stepsTitle: "How to start",
    steps: START_STEPS,
    closingTitle: "One reading log, wherever you are.",
    closingText: "Track what you read, remember what you thought, find what is next.",
  },
  "/best-book-tracker-app": {
    path: "/best-book-tracker-app",
    title: "BookLog | A Free Book Tracker App and Reading Log",
    description: "What to look for in a book tracker app, and how BookLog does it: free reading log with shelves, ratings, private notes, Goodreads import, reading stats and book picks.",
    eyebrow: "CHOOSING A BOOK TRACKER",
    heading: "A book tracker that stays out of your way.",
    lead: "A good book tracker makes it quick to log a book, easy to see what is next, and keeps your notes private. BookLog does those three things well, for free, in your browser.",
    badge: "Log a book in seconds",
    reasonsLabel: "What to look for in a book tracker",
    reasons: [
      { icon: ICON_SHELVES, title: "Quick to log a book", text: "Search by title or author, or scan a barcode. Move books between Reading, Want to Read and Completed as you go." },
      { icon: ICON_IMPORT, title: "Bring your history", text: "Coming from Goodreads? Upload your export and your shelves, ratings, read dates and reviews come with you." },
      { icon: ICON_STATS, title: "See your reading, find your next book", text: "Stats on what you finished, plus book picks based on what you loved and the kind of story you want." },
    ],
    stepsTitle: "How to start",
    steps: START_STEPS,
    closingTitle: "Start your reading log today.",
    closingText: "Free. Takes a minute. Works on any screen.",
  },
}

// Footer links between the public landing pages, so each one is reachable from the others.
export const LANDING_LINKS = [
  { href: "/goodreads-alternative", label: "Goodreads alternative" },
  { href: "/storygraph-alternative", label: "StoryGraph alternative" },
  { href: "/bookmory-alternative", label: "Bookmory alternative" },
  { href: "/best-book-tracker-app", label: "Book tracker app" },
] as const
