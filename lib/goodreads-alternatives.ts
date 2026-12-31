import type { QuickAnswer } from "@/lib/comparison-pages"

// Data for /best-goodreads-alternatives, the one page that names and compares other apps.
// Rules: only plain facts from each app's own site or help pages, with the date they were checked.
// No prices for other apps (they change), no ratings, and nothing negative about them.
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
    choose: "You want clear shelves, ratings, private notes, reading stats and book picks without a social feed. You can share a book, a shelf or your profile by link when you choose to. There is no app store download and there are no book clubs.",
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
    cost: "Free, optional Plus plan", worksOn: "Web, iPhone, Android", goodreads: "Yes",
    choose: "You want to read with a club, with discussion rooms that avoid spoilers. It also has reading goals, streaks and monthly recaps.",
  },
  {
    name: "LibraryThing", url: "https://www.librarything.com",
    bestFor: "Cataloguing books you own",
    cost: "Free, any number of books", worksOn: "Web, iPhone, Android", goodreads: "Yes",
    choose: "You have a large home library and want library-style records, with tags and classification such as Dewey Decimal.",
  },
  {
    name: "BookWyrm", url: "https://joinbookwyrm.com",
    bestFor: "Community-run and open",
    cost: "Free, funded by donations", worksOn: "Web", goodreads: "Yes",
    choose: "You prefer a service run by its community. You join one of many connected servers, and can follow readers on others.",
  },
  {
    name: "Literal", url: "https://literal.club",
    bestFor: "Saving highlights and quotes",
    cost: "Free", worksOn: "Web, iPhone", goodreads: "Yes",
    choose: "You collect quotes with page numbers, and like reading goals, book clubs and following friends in one place.",
  },
  {
    name: "Embertale", url: "https://embertale.app",
    bestFor: "Many features in one app",
    cost: "Free, no paid tier", worksOn: "Web, iPhone, Android", goodreads: "Yes",
    choose: "You want an app with an AI assistant, virtual bookcases, series tracking and a built-in reader for classic books.",
  },
]

export const ALTERNATIVES_ANSWERS: readonly QuickAnswer[] = [
  { question: "What is the best free alternative to Goodreads?", answer: "It depends on how you read. The StoryGraph suits readers who want detailed stats, Fable suits book clubs, LibraryThing suits large home libraries, and BookLog suits readers who want a simple, private reading log in the browser." },
  { question: "Can I move my Goodreads books to another app?", answer: "Yes. On the Goodreads website, open My Books, choose Import and export, then Export Library. You get a CSV file, and every app on this page can import from Goodreads." },
  { question: "Which of these have no paid plan?", answer: "BookLog, LibraryThing, BookWyrm, Literal and Embertale can be used without a paid reader plan today. The StoryGraph, Hardcover and Fable are free, with an optional paid plan." },
]
