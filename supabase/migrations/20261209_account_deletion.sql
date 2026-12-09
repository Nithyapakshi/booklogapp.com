-- Self-service account deletion (Settings > Your data > Delete account). PREVIEW FIRST; production only after
-- the owner's explicit go.
--
-- What it does:
-- - delete_my_account('DELETE'): the signed-in reader deletes their own account and nothing else. It removes
--   every row of theirs in every public table that has a user_id or owner_id column (books, notes, profile,
--   progress, next read, shares, email preferences, consent log, survey, feedback and any older table), then
--   their login (auth.users), which also ends every session.
-- - Usage records are kept for the metrics, but no longer point at anyone: user_id becomes empty and a random
--   deleted_reader id (linked to nothing) keeps "how many readers" counts correct for past months.
-- - The shelf.removed / profile events that the deletion itself would fire are not kept, so a deleted library
--   never shows up as hundreds of removals. One account.deleted event is kept instead.
-- - Demo libraries can never be deleted this way (they share one login with every visitor).
--
-- Existing data: one column added to usage_events (empty for every existing row) and its user_id link changed
-- from "delete the rows" to "keep the rows, empty the user". Nothing else changes for any existing reader.
begin;

-- 1. usage_events: keep a deleted reader's records, without who they were.
alter table public.usage_events add column if not exists deleted_reader uuid;
alter table public.usage_events alter column user_id drop not null;
do $$
declare c text;
begin
  for c in
    select con.conname from pg_constraint con
    join pg_attribute a on a.attrelid = con.conrelid and a.attnum = any (con.conkey)
    where con.conrelid = 'public.usage_events'::regclass and con.contype = 'f' and a.attname = 'user_id'
  loop
    execute format('alter table public.usage_events drop constraint %I', c);
  end loop;
end $$;
alter table public.usage_events add constraint usage_events_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null;

-- 2. The only way in: the signed-in reader, their own account, with the typed confirmation.
-- Returns {"status": ...}; on success also the share links that existed, so the app can clear the saved
-- copies of those pages at once (shared pages are cached for up to 24 hours).
drop function if exists public.delete_my_account(text);
create function public.delete_my_account(p_confirm text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  anon_id uuid := gen_random_uuid();
  t record;
  links jsonb := '{}'::jsonb;
begin
  if uid is null then return jsonb_build_object('status', 'not_signed_in'); end if;
  if p_confirm is distinct from 'DELETE' then return jsonb_build_object('status', 'not_confirmed'); end if;
  if to_regclass('public.demo_accounts') is not null
     and exists (select 1 from public.demo_accounts where user_id = uid) then
    return jsonb_build_object('status', 'demo');
  end if;

  -- The reader's share links and profile name, read before they go (only tokens, titles and the username).
  if to_regclass('public.book_shares') is not null then
    links := links || jsonb_build_object('books', coalesce((select jsonb_agg(jsonb_build_object('token', s.token, 'title', s.title))
      from public.book_shares s where s.owner_id = uid), '[]'::jsonb));
  end if;
  if to_regclass('public.collection_shares') is not null then
    links := links || jsonb_build_object('collections', coalesce((select jsonb_agg(c.token)
      from public.collection_shares c where c.owner_id = uid), '[]'::jsonb));
  end if;
  links := links || jsonb_build_object('username', (select p.username from public.profiles p where p.user_id = uid limit 1));

  -- Every public table holding this reader's rows, found by column so no table is missed.
  for t in
    select c.table_name, c.column_name
    from information_schema.columns c
    join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name
    where c.table_schema = 'public' and tb.table_type = 'BASE TABLE'
      and c.column_name in ('user_id', 'owner_id')
      and c.table_name <> 'usage_events' and c.table_name not like 'demo\_%'
  loop
    execute format('delete from public.%I where %I = $1', t.table_name, t.column_name) using uid;
  end loop;

  -- The deletion above fired usage triggers (shelf.removed and the like). Drop those, record one deletion,
  -- then cut every record loose from the account.
  delete from public.usage_events where user_id = uid and txid = txid_current();
  insert into public.usage_events (user_id, event, source, detail, txid)
  values (uid, 'account.deleted', 'db', '{}'::jsonb, txid_current());
  update public.usage_events set deleted_reader = anon_id where user_id = uid;

  -- The login last: this also ends every session and empties user_id on the usage records.
  -- If any step above fails, the whole call is undone and nothing is deleted.
  delete from auth.users where id = uid;
  return jsonb_build_object('status', 'deleted', 'links', links);
end $$;

revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;

commit;
