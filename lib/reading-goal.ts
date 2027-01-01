// Yearly reading goal: pure rules and wording. No database access here.
export const GOAL_MIN = 1
export const GOAL_MAX = 999
export const GOAL_START = 12 // the number the question opens on
export const GOAL_PICKS = [6, 12, 24, 52]
export const GOAL_LINE_MIN_BOOKS = 3 // below this My Books shows the starter suggestions instead, never both

const books = (n: number) => `${n} ${n === 1 ? "book" : "books"}`
export const goalBooks = books

// The My Books line once a goal is set: "8 of 24 books in 2027".
export function goalProgress(done: number, target: number, year: number): string {
  return `${Math.max(0, done)} of ${books(target)} in ${year}`
}

// What the reader typed, as digits only (at most 3). Empty stays empty.
export function cleanGoalInput(text: string): string {
  return text.replace(/\D/g, "").slice(0, 3)
}

export function parseGoal(text: string): number | null {
  if (!/^\d{1,3}$/.test(text)) return null
  const n = Number(text)
  return n >= GOAL_MIN && n <= GOAL_MAX ? n : null
}

// "About two a month", so a number means something before it is saved.
export function goalPace(n: number | null): string {
  if (n === null) return `Enter a number from ${GOAL_MIN} to ${GOAL_MAX}`
  if (n === 1) return "One book this year"
  if (n === 6) return "About one every two months"
  if (n === 12) return "About one a month"
  if (n === 24) return "About two a month"
  if (n === 52) return "About one a week"
  const one = (x: number) => String(Math.round(x * 10) / 10)
  if (n < 12) return `About one every ${one(12 / n)} months`
  return n > 52 ? `About ${one(n / 52)} a week` : `About ${one(n / 12)} a month`
}

export function goalPercent(done: number, target: number): number {
  return target > 0 ? Math.min(100, Math.max(0, Math.round((done / target) * 100))) : 0
}

// Days in the goal's year, and which day today is: the ring shows "Day 12 of 365" beside the goal, so a reader sees how
// much of the year is gone next to how much of the goal is done.
export function goalDaysInYear(year: number): number {
  const days = Math.round((new Date(year + 1, 0, 1).getTime() - new Date(year, 0, 1).getTime()) / 86400000)
  return days > 0 ? days : 365
}
export function goalDayOfYear(now: Date, year: number): number {
  if (!Number.isFinite(now.getTime()) || now.getFullYear() < year) return 1
  if (now.getFullYear() > year) return goalDaysInYear(year)
  // Calendar days, so the count changes at midnight and a clock change never moves it.
  return Math.round((Date.UTC(year, now.getMonth(), now.getDate()) - Date.UTC(year, 0, 1)) / 86400000) + 1
}

// How far through the goal's year we are, 0 to 100. The goal line draws it as a hairline on the books bar, so progress
// and pace read in one glance: the bar is how many books, the hairline is how much of the year has gone.
export function goalYearProgress(now: Date, year: number): number {
  const start = new Date(year, 0, 1).getTime()
  const end = new Date(year + 1, 0, 1).getTime()
  const at = now.getTime()
  if (!Number.isFinite(at) || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0
  if (at <= start) return 0
  if (at >= end) return 100
  return ((at - start) / (end - start)) * 100
}

// The line under the bar. Never says a reader is behind.
export function goalNote(done: number, target: number, year: number): string {
  if (done <= 0) return `Your first finished book of ${year} will show here. Only books with a ${year} finish date count.`
  if (done < target) return `${target - done} to go. Counts books with a ${year} finish date.`
  if (done === target) return "You reached your goal."
  return `You reached your goal, and read ${done - target} more.`
}

// November and December: a goal for a year that is nearly over makes little sense, so the My Books line rests.
// The Stats card stays available all year.
export function goalLineInSeason(today: Date): boolean {
  return today.getMonth() < 10
}

// Closing the line is remembered per reader and per year, so it comes back once each January.
export const goalLineKey = (userId: string, year: number) => `bl-goal-line-${year}-${userId}`
// The amber outline is shown once per reader, per year, in each place the goal appears.
export const goalHighlightKey = (userId: string, year: number, place: "line" | "card") => `bl-goal-highlight-${place}-${year}-${userId}`
// The progress line is closed on its own: hiding the question never hides progress once a goal is set.
export const goalProgressKey = (userId: string, year: number) => `${goalLineKey(userId, year)}-progress`
