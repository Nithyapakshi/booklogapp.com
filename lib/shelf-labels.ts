// One name per shelf, everywhere a reader sees it (dropdowns, tabs, toasts, menus, public pages).
// Stored status values never change: "queued" is still the database value for Want to Read.
export type ShelfStatus = "reading" | "queued" | "completed" | "onHold" | "recommended"

export const SHELF_LABEL: Record<ShelfStatus, string> = {
  reading: "Reading",
  queued: "Want to Read",
  completed: "Completed",
  onHold: "On Hold",
  recommended: "Recommendations",
}

// Internal tab keys on My Books. They stay as they were so saved state and usage events
// (shelf.opened records the key) keep their history; only the label shown changes.
export const TAB_FOR_STATUS: Partial<Record<ShelfStatus, string>> = {
  reading: "Reading",
  queued: "Queued",
  completed: "Completed",
  onHold: "On Hold",
}

export const TAB_LABEL: Record<string, string> = {
  Reading: SHELF_LABEL.reading,
  Queued: SHELF_LABEL.queued,
  Completed: SHELF_LABEL.completed,
  "On Hold": SHELF_LABEL.onHold,
}

export function shelfLabel(status: string): string {
  return SHELF_LABEL[status as ShelfStatus] || status
}

// ?shelf=<status> on /books: which section and tab to open. Unknown values open nothing special.
export function shelfDestination(status: string | null | undefined): { section: "my-books" | "recommended"; tab: string } | null {
  if (!status) return null
  if (status === "recommended") return { section: "recommended", tab: "Reading" }
  const tab = TAB_FOR_STATUS[status as ShelfStatus]
  return tab ? { section: "my-books", tab } : null
}
