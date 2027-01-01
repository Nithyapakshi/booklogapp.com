// Public comparison landing pages (search growth plan, 1 Dec 2026).
// Same layout as /goodreads-alternative. Copy rules: only facts about BookLog that are live today,
// and only plain, checkable descriptions of other apps. No prices, ratings or claims about them.
// Static pages: no data, no sign-in. Signups are credited to the landing page by lib/signup-source.ts.

export interface ComparisonPage {
  path: "/storygraph-alternative" | "/bookmory-alternative" | "/best-book-tracker-app" | "/share-book-recommendations"
    | "/free-book-tracker" | "/track-books-i-have-read" | "/book-tracker-import-export"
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
  answers?: readonly QuickAnswer[]
}

export interface QuickAnswer { question: string; answer: string }

const ANSWER_FREE: QuickAnswer = { question: "Is BookLog free?", answer: "Yes, BookLog is currently free. You can sign up without payment details, and no discount code is needed." }
const ANSWER_EXPORT: QuickAnswer = { question: "Can I take my books with me?", answer: "Yes. Download your library as a CSV file from Settings, with your shelves, dates, ratings and notes." }

// Shown on /goodreads-alternative, which has its own page file.
export const GOODREADS_ANSWERS: readonly QuickAnswer[] = [
  ANSWER_FREE,
  { question: "What comes across from Goodreads?", answer: "Your shelves, ratings, read dates and reviews, for a library of up to 1,000 books. Reviews are saved as private notes. Books already in your BookLog library are skipped." },
  ANSWER_EXPORT,
]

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
    lead: "BookLog is a book tracker app for readers who want one place for the books they have read, are reading and want to read next. It is currently free and works in your browser, with ratings, private notes and reading stats.",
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
    answers: [
      ANSWER_FREE,
      { question: "Can I add books I have already read?", answer: "Yes. Add them to Completed with a rating and the month you finished, or import them from a Goodreads export." },
      ANSWER_EXPORT,
    ],
  },
  "/share-book-recommendations": {
    path: "/share-book-recommendations",
    title: "BookLog | Track Your Books and Share Recommendations With Friends",
    description: "BookLog is a free book tracker for sharing recommendations with friends: send one book, a shelf or your library as a link. Friends can open it without an account.",
    eyebrow: "FOR READERS WHO RECOMMEND BOOKS",
    heading: "Share the books you love with friends.",
    lead: "BookLog is a book tracker for readers whose friends ask what to read next. Keep the books you recommend on one shelf, then send a link to a book, a shelf or your library. It is currently free and works in your browser.",
    badge: "Ready to share",
    reasonsLabel: "How sharing works on BookLog",
    reasons: [
      { icon: ICON_SHELVES, title: "A shelf for recommendations", text: "Keep the books you would pass on in My Recommendations, next to what you are reading and what you finished." },
      { icon: ICON_SCREENS, title: "One link to send", text: "Share one book, a shelf or your library. Copy the link or send it on WhatsApp. Friends can open it without an account." },
      { icon: ICON_FREE, title: "Your notes stay private", text: "Your personal notes are never part of what you share. You choose which books go in the link." },
    ],
    stepsTitle: "How to share a book",
    steps: [
      { title: "Sign up free", text: "Use Google or your email. BookLog works in the browser on your phone, tablet or computer." },
      { title: "Add books you recommend", text: "Search by title or author, or scan a barcode, and add them to My Recommendations." },
      { title: "Tap Share", text: "Pick what to send, then copy the link or open WhatsApp. Friends with an account can add the books to their own shelves." },
    ],
    closingTitle: "Your next recommendation is one link away.",
    closingText: "Keep the books you love, and pass them on.",
    answers: [
      ANSWER_FREE,
      { question: "Do my friends need an account?", answer: "Not to look. They need a free account only if they want to save the books to their own library." },
      { question: "Can I stop a link later?", answer: "Book and shelf links do not expire and currently cannot be switched off, so share only what you are happy for others to see." },
      { question: "Can I sign up with my Google account?", answer: "Yes. You can create an account with Google, or with an email address and a password. No payment details are asked for either way." },
    ],
  },
  "/free-book-tracker": {
    path: "/free-book-tracker",
    title: "BookLog | A Free Book Tracker With No Credit Card",
    description: "BookLog is a free book tracker with no paid tier and no credit card: shelves, ratings, private notes, reading stats and book picks, all in your browser.",
    eyebrow: "FREE TO USE, NO CARD NEEDED",
    heading: "A free book tracker. No card, no paid tier.",
    lead: "BookLog is a book tracker you can use for free. There is no paid tier, no trial countdown and no card to enter: create an account and start logging what you read. It runs in your browser, so there is nothing to install.",
    badge: "Free today, nothing to pay",
    reasonsLabel: "What free means here",
    reasons: [
      { icon: ICON_FREE, title: "No payment details", text: "You can create an account without entering a card or any payment details. No discount code is needed either." },
      { icon: ICON_SHELVES, title: "Every feature is included", text: "Shelves, ratings, private notes, reading stats, Goodreads import and CSV export are all part of the free product today." },
      { icon: ICON_SCREENS, title: "Nothing to install", text: "BookLog works in the browser on your phone, tablet or computer. There is no app store download and no subscription." },
    ],
    stepsTitle: "How to start",
    steps: [
      { title: "Sign up free", text: "Use Google or your email and a password. No payment details are asked for at any point." },
      { title: "Add your books", text: "Search by title or author, or scan a barcode. Coming from Goodreads? Upload your export and your shelves come with you." },
      { title: "Keep reading", text: "Move books between shelves, rate what you finish, and ask for suggestions when you want the next one." },
    ],
    closingTitle: "Start a reading log that costs nothing.",
    closingText: "Keep your books, your ratings and your notes in one place.",
    answers: [
      { question: "Is BookLog really free?", answer: "Yes. BookLog is currently free to use. You can create an account without entering payment details, and no discount code is needed." },
      { question: "Is there a paid plan I have to upgrade to?", answer: "No. There is no paid tier and no pricing page. Every feature BookLog has today is in the free product." },
      { question: "Can I take my books with me?", answer: "Yes. Download your library as a CSV file from Settings, with your shelves, dates, ratings and notes." },
      { question: "Do I need to install an app?", answer: "No. BookLog works in the browser on your phone, tablet or computer." },
    ],
  },
  "/track-books-i-have-read": {
    path: "/track-books-i-have-read",
    title: "BookLog | Track the Books You Have Read",
    description: "BookLog is a free web app to track the books you have read: mark what you finish, rate it, keep private notes, see your reading stats and get ideas for what to read next.",
    eyebrow: "FOR KEEPING A RECORD OF YOUR READING",
    heading: "Track the books you have read.",
    lead: "Log a book when you finish it, rate it, and keep a private note of what you thought. Over a year BookLog turns that into a record of your reading: the books you finished, how many each month, and the genres and authors you keep returning to.",
    badge: "Everything you have read, in one place",
    reasonsLabel: "How the record builds up",
    reasons: [
      { icon: ICON_SHELVES, title: "A Completed shelf", text: "Move a book to Completed when you finish it, with the dates you started and finished, a rating and a note." },
      { icon: ICON_STATS, title: "Reading stats", text: "See how many books you finished by month, plus your top genres, authors and average rating. No tagging or setup." },
      { icon: ICON_FREE, title: "Picks from your own books", text: "Ask for ideas in your own words, or get suggestions based on the books already in your library." },
    ],
    stepsTitle: "How to start",
    steps: [
      { title: "Add the books you have read", text: "Search by title or author, or scan a barcode. Add them one at a time, or bring a whole shelf across from Goodreads." },
      { title: "Mark them finished", text: "Set the dates, add a rating, and keep a private note on what you thought." },
      { title: "Look back, then look ahead", text: "Check your stats, then ask for suggestions based on what you have read." },
    ],
    closingTitle: "A record of everything you have read.",
    closingText: "Not a number to chase. Just your reading, kept.",
    answers: [
      { question: "How do I mark a book as read?", answer: "Add it to your library, then move it to Completed and set the dates you started and finished. The rating and your private note sit on the same book." },
      { question: "Can I add books I read years ago?", answer: "Yes. Add them the same way and set the dates you finished them." },
      { question: "How do the suggestions work?", answer: "You can ask in your own words for the kind of book you feel like, or get picks based on the books in your library. The request is sent to Anthropic to generate ideas, and your personal notes are not included." },
      { question: "Is it free?", answer: "Yes. BookLog is currently free to use, and you can create an account without payment details." },
    ],
  },
  "/book-tracker-import-export": {
    path: "/book-tracker-import-export",
    title: "BookLog | A Book Tracker With CSV Import and Export",
    description: "BookLog is a free book tracker you are not locked into: import your Goodreads CSV export, and download your whole library as a CSV from Settings whenever you want.",
    eyebrow: "BRING YOUR BOOKS IN, TAKE THEM OUT",
    heading: "Import your shelves. Export them any time.",
    lead: "BookLog imports a Goodreads CSV export, so your shelves, ratings, read dates and reviews come across with you. It also exports your whole library as a CSV file from Settings, so leaving is as easy as arriving.",
    badge: "Nothing is trapped here",
    reasonsLabel: "How moving in and out works",
    reasons: [
      { icon: ICON_IMPORT, title: "Goodreads import", text: "Upload your Goodreads CSV export. Shelves, ratings, read dates and reviews come across, for a library of up to 1,000 books." },
      { icon: ICON_IMPORT, title: "Reviews become private notes", text: "Your Goodreads reviews are saved as private notes on the book, and books you already have are skipped rather than duplicated." },
      { icon: ICON_FREE, title: "CSV export, any time", text: "Download your library from Settings, including book details, shelves, dates, ratings and your notes." },
    ],
    stepsTitle: "How to move your library",
    steps: [
      { title: "Export from Goodreads", text: "In Goodreads, open My Books and use Import and export, then Export library to download the CSV." },
      { title: "Upload it to BookLog", text: "Sign up free, then upload the CSV. Your shelves and dates come across, and books you already have are skipped." },
      { title: "Download yours whenever", text: "At any point, open Settings and download your BookLog library as a CSV." },
    ],
    closingTitle: "Your library stays yours.",
    closingText: "Bring it in, and take it with you whenever you like.",
    answers: [
      { question: "What comes across from Goodreads?", answer: "Your shelves, ratings, read dates and reviews, for a library of up to 1,000 books. Reviews are saved as private notes, and books already in your library are skipped." },
      { question: "Can I export my library?", answer: "Yes. Download your library as a CSV file from Settings, with your shelves, dates, ratings and notes." },
      { question: "Is there a limit on the import?", answer: "The Goodreads import handles a library of up to 1,000 books." },
      { question: "Is BookLog free?", answer: "Yes. BookLog is currently free to use, and you can create an account without payment details." },
    ],
  },
}

// Footer links between the public landing pages, so each one is reachable from the others.
export const LANDING_LINKS = [
  { href: "/goodreads-alternative", label: "Goodreads alternative" },
  { href: "/best-goodreads-alternatives", label: "Alternatives compared" },
  { href: "/storygraph-alternative", label: "StoryGraph alternative" },
  { href: "/bookmory-alternative", label: "Bookmory alternative" },
  { href: "/best-book-tracker-app", label: "Book tracker app" },
  { href: "/share-book-recommendations", label: "Share recommendations" },
  { href: "/free-book-tracker", label: "Free book tracker" },
  { href: "/track-books-i-have-read", label: "Track books you have read" },
  { href: "/book-tracker-import-export", label: "Import and export" },
] as const
