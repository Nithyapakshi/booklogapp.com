import type { QuickAnswer } from "@/lib/comparison-pages"

// Data for /best-goodreads-alternatives, the one page that names and compares other apps.
// Rules: only plain facts from each app's own site or help pages, with the date they were checked.
// No prices for other apps (they change), no ratings, and nothing negative about them.
// BookLog's strengths are stated as facts about BookLog, never as "better than" another app.
// Recheck every fact, and update CHECKED_ON, at least every three months.
export const CHECKED_ON = "31 December 2026"

export interface AppEntry {
  name: string
  url: string
  own?: boolean
  bestFor: string
  cost: string
  worksOn: string
  goodreads: string
  choose: string
}

export const APPS: readonly AppEntry[] = [
  {
    name: "BookLog", url: "https://www.booklogapp.com/home", own: true,
    bestFor: "A simple, private reading log",
    cost: "Free, no paid tier", worksOn: "Web, on any device", goodreads: "Yes, up to 1,000 books",
    choose: "You want a calm place to keep your reading: clear shelves, ratings, private notes, reading stats and book picks, with no social feed to keep up with.",
  },
  {
    name: "The StoryGraph", url: "https://www.thestorygraph.com",
    bestFor: "Detailed stats and moods",
    cost: "Free, optional Plus plan", worksOn: "Web, iPhone, Android", goodreads: "Yes",
    choose: "You enjoy charts about your reading, and want to find books by mood and pace. It also has reading challenges and content warnings from readers.",
  },
  {
    name: "Hardcover", url: "https://hardcover.app",
    bestFor: "Following other readers",
    cost: "Free, optional Supporter plan", worksOn: "Web, iPhone, Android", goodreads: "Yes",
    choose: "You want a social network for books: see what other readers are reading, follow them, and get suggestions from your reading history.",
  },
  {
    name: "Fable", url: "https://fable.co",
    bestFor: "Book clubs",
    cost: "Free, optional Plus plan", worksOn: "Web, iPhone, Android", goodreads: "Yes, CSV import in beta",
    choose: "You want to read with a club, with discussion rooms that avoid spoilers. It also has reading goals, streaks and monthly recaps.",
  },
  {
    name: "LibraryThing", url: "https://www.librarything.com",
    bestFor: "Cataloguing books you own",
    cost: "Free, any number of books", worksOn: "Web, iPhone, Android (check your version)", goodreads: "Yes",
    choose: "You have a large home library and want library-style records, with tags and classification such as Dewey Decimal.",
  },
  {
    name: "BookWyrm", url: "https://joinbookwyrm.com",
    bestFor: "Community-run and open",
    cost: "Free, funded by donations", worksOn: "Web, plus community-made apps", goodreads: "Yes",
    choose: "You prefer a service run by its community. You join one of many connected servers, and can follow readers on others.",
  },
  {
    name: "Literal", url: "https://literal.club",
    bestFor: "Saving highlights and quotes",
    cost: "Free", worksOn: "Web, iPhone, Android", goodreads: "Yes",
    choose: "You collect quotes with page numbers, and like reading goals, book clubs and following friends in one place.",
  },
  {
    name: "Embertale", url: "https://embertale.app",
    bestFor: "Many features in one app",
    cost: "Free, no paid tier", worksOn: "Web, iPhone, Android", goodreads: "Yes",
    choose: "You want an app with an AI assistant, virtual bookcases, series tracking and a built-in reader for classic books.",
  },
]

// What BookLog does well. Every line must be live today.
export const BOOKLOG_STRENGTHS = [
  { title: "Bring your Goodreads history", text: "Import up to 1,000 books with your shelves, ratings, read dates and reviews. Your reviews are kept as private notes." },
  { title: "Try it before you sign up", text: "Search for a book, or describe what you feel like reading and get ideas, without an account." },
  { title: "Nothing to install", text: "Open it in the browser on your phone, tablet or computer. Your shelves are the same on each one." },
  { title: "Share only what you choose", text: "Send a book or a shelf by link. Friends open it without an account, and your private notes are never included." },
] as const

export const ALTERNATIVES_ANSWERS: readonly QuickAnswer[] = [
  { question: "What is the best free alternative to Goodreads?", answer: "It depends on how you read. The StoryGraph suits readers who want detailed stats, Fable suits book clubs, LibraryThing suits large home libraries, and BookLog suits readers who want a simple, private reading log in the browser." },
  { question: "Can I move my Goodreads books to another app?", answer: "Yes. On the Goodreads website, open My Books, choose Import and export, then Export Library. You get a CSV file, and every app on this page offers a Goodreads import." },
  { question: "Which of these have no paid plan?", answer: "BookLog, LibraryThing, BookWyrm, Literal and Embertale can be used without a paid reader plan today. The StoryGraph, Hardcover and Fable are free, with an optional paid plan." },
]
