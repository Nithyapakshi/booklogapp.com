# BookLog

BookLog is a personal reading tracker, live at [www.booklogapp.com](https://www.booklogapp.com). Readers keep their books on shelves (Reading, Queued, Completed, Recommended and On Hold), with private notes, ratings and reading dates. They can also search for books, scan a barcode, import from Goodreads, share a book, and ask AI for what to read next.

## How it is built

- **App:** Next.js (App Router), React and TypeScript, with Tailwind and Radix UI
- **Data and sign-in:** Supabase, with separate projects for preview and production
- **Book data:** Google Books, with Open Library as the fallback
- **Recommendations:** Anthropic's Claude
- **Hosting:** Vercel. Every pull request gets its own preview.

| Folder | What it holds |
| --- | --- |
| `app/` | Pages, and the server actions in `app/actions/` |
| `components/` | Interface parts |
| `lib/` | Book search, shelves, sharing, dates and statistics |
| `supabase/migrations/` | Database changes, applied by hand: preview first, then production |
| `tests/` | The test suite |

## Run it

You need Node.js and pnpm.

```
pnpm install
pnpm dev
pnpm test
pnpm typecheck
```

The app reads its keys from environment variables, which are not in this repository. [CLAUDE.md](CLAUDE.md) lists the names.

## Working with AI agents

Pakshiraj Ananthan runs BookLog with a small team of AI agents:

- **Claude** builds
- **Instinct** tests
- **Muse** drafts
- **Pakshiraj** decides what gets built and approves every release

Each change starts on its own branch and opens as a pull request with a preview. The tests must pass and the preview is checked. Nothing reaches production without his approval.
