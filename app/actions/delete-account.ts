"use server"
import { createClient } from "@supabase/supabase-js"
import { revalidatePath } from "next/cache"
import { codedSharePath, shareCode } from "@/lib/public-share-path"

// Deletes the signed-in reader's account (database function delete_my_account, run as that reader), then clears
// the saved copies of their shared pages. Shared pages are cached for up to 24 hours, so without this a deleted
// reader's share links would keep showing their book until the cache expired.
export type DeleteAccountResult = { status: "deleted" | "not_signed_in" | "not_confirmed" | "demo" | "failed" }

type Links = { books?: { token: string; title: string }[]; collections?: string[]; username?: string | null }

// Every page path that showed one of the reader's shares or their profile. Pure, so it can be tested.
export async function sharePathsToClear(links: Links | null | undefined): Promise<string[]> {
  const paths = new Set<string>()
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  for (const b of links?.books || []) {
    if (!uuid.test(String(b?.token))) continue
    try {
      paths.add(`/s/${b.token}`)
      paths.add(codedSharePath(String(b.title || ""), b.token))
    } catch {}
  }
  for (const token of links?.collections || []) {
    if (!uuid.test(String(token))) continue
    try { paths.add(`/s/books/${shareCode(token)}`) } catch {}
  }
  if (links?.username && /^[a-z0-9_.+-]{1,60}$/i.test(links.username)) paths.add(`/u/${links.username}`)
  return [...paths]
}

export async function deleteMyAccount(accessToken: string, confirm: string): Promise<DeleteAccountResult> {
  if (!accessToken || accessToken.length > 10000) return { status: "not_signed_in" }
  if (confirm !== "DELETE") return { status: "not_confirmed" }
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  })
  const { data, error } = await db.rpc("delete_my_account", { p_confirm: confirm })
  if (error || !data || typeof data !== "object") return { status: "failed" }
  const status = (data as { status?: string }).status
  if (status !== "deleted") {
    return { status: status === "not_signed_in" || status === "not_confirmed" || status === "demo" ? status : "failed" }
  }
  // The account is gone. Clearing the cache must never turn that into an error for the reader.
  for (const path of await sharePathsToClear((data as { links?: Links }).links)) {
    try { revalidatePath(path) } catch {}
  }
  return { status: "deleted" }
}
