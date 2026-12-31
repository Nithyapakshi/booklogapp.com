"use client"
import { useCallback, useEffect, useRef, useState } from "react"
import { createClientSupabaseClient } from "@/lib/supabase/client"

export type ReadingGoal = {
  year: number
  target: number | null
  ready: boolean // false while loading and whenever goals cannot be read: nothing about goals is shown then
  save: (target: number) => Promise<void>
  remove: () => Promise<void>
}

// This calendar year's reading goal for the signed-in reader. The year is the reader's own, so it moves on by
// itself on 1 January; earlier goals stay in the table.
export function useReadingGoal(userId?: string): ReadingGoal {
  const [year] = useState(() => new Date().getFullYear())
  const [state, setState] = useState<{ owner?: string; target: number | null; ready: boolean }>({ target: null, ready: false })
  const owner = useRef(userId)
  owner.current = userId

  useEffect(() => {
    if (!userId) return
    let live = true
    void (async () => {
      try {
        const { data, error } = await createClientSupabaseClient()
          .from("reading_goals").select("target").eq("user_id", userId).eq("year", year).maybeSingle()
        if (live) setState({ owner: userId, target: error ? null : data?.target ?? null, ready: !error })
      } catch {
        if (live) setState({ owner: userId, target: null, ready: false })
      }
    })()
    return () => { live = false }
  }, [userId, year])

  const save = useCallback(async (target: number) => {
    if (!userId) throw new Error("Sign in again to save your goal")
    const { error } = await createClientSupabaseClient()
      .from("reading_goals").upsert({ year, target }, { onConflict: "user_id,year" })
    if (error) throw error
    if (owner.current === userId) setState({ owner: userId, target, ready: true })
  }, [userId, year])

  const remove = useCallback(async () => {
    if (!userId) throw new Error("Sign in again to change your goal")
    const { error } = await createClientSupabaseClient()
      .from("reading_goals").delete().eq("user_id", userId).eq("year", year)
    if (error) throw error
    if (owner.current === userId) setState({ owner: userId, target: null, ready: true })
  }, [userId, year])

  const mine = !!userId && state.owner === userId
  return { year, target: mine ? state.target : null, ready: mine && state.ready, save, remove }
}
