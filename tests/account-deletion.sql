-- Run on the PREVIEW Supabase after 20261209_account_deletion.sql. Synthetic fixtures only; everything rolls back.
-- Checks that delete_my_account removes exactly one reader, keeps everyone else, keeps usage records without
-- the user, refuses without the typed confirmation, and refuses for demo accounts.
begin;
insert into auth.users(id, email) values
  ('33333333-3333-4333-8333-333333333333','delete-me@example.invalid'),
  ('44444444-4444-4444-8444-444444444444','keep-me@example.invalid')
on conflict do nothing;
insert into books(id,user_id,title,author,status) values
  ('del-book-1','33333333-3333-4333-8333-333333333333','Synthetic A1','Test','reading'),
  ('del-book-2','33333333-3333-4333-8333-333333333333','Synthetic A2','Test','completed'),
  ('keep-book-1','44444444-4444-4444-8444-444444444444','Synthetic B1','Test','reading');
insert into book_notes(user_id,book_id,notes) values
  ('33333333-3333-4333-8333-333333333333','del-book-1','synthetic note A'),
  ('44444444-4444-4444-8444-444444444444','keep-book-1','synthetic note B');
insert into book_shares(token,owner_id,display_name,title,author) values
  ('55555555-5555-4555-8555-555555555555','33333333-3333-4333-8333-333333333333','Synthetic A','Synthetic A1','Test');
-- An older usage record for A, written before the deletion (a past action that should survive, anonymised).
insert into usage_events(user_id,event,source) values ('33333333-3333-4333-8333-333333333333','app.opened','db');

set local role authenticated;
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);

-- Without the typed confirmation nothing happens.
do $$ begin
  if public.delete_my_account('delete')->>'status' <> 'not_confirmed' then raise exception 'Deleted without the typed DELETE'; end if;
  if public.delete_my_account(null)->>'status' <> 'not_confirmed' then raise exception 'Deleted with no confirmation'; end if;
end $$;

-- With it, A is deleted.
do $$ declare r jsonb; begin
  r := public.delete_my_account('DELETE');
  if r->>'status' <> 'deleted' then raise exception 'Deletion did not report deleted'; end if;
  -- The app clears the saved copies of these pages, so the share link must come back.
  if not (r->'links'->'books' @> '[{"token":"55555555-5555-4555-8555-555555555555"}]'::jsonb) then raise exception 'Share link not returned for cache clearing'; end if;
end $$;

reset role;
do $$ begin
  if exists(select 1 from auth.users where id='33333333-3333-4333-8333-333333333333') then raise exception 'Login not deleted'; end if;
  if exists(select 1 from books where user_id='33333333-3333-4333-8333-333333333333') then raise exception 'Books not deleted'; end if;
  if exists(select 1 from book_notes where user_id='33333333-3333-4333-8333-333333333333') then raise exception 'Notes not deleted'; end if;
  if exists(select 1 from profiles where user_id='33333333-3333-4333-8333-333333333333') then raise exception 'Profile not deleted'; end if;
  if exists(select 1 from book_shares where owner_id='33333333-3333-4333-8333-333333333333') then raise exception 'Share not deleted'; end if;
  -- B untouched.
  if not exists(select 1 from auth.users where id='44444444-4444-4444-8444-444444444444') then raise exception 'Other login touched'; end if;
  if (select count(*) from books where user_id='44444444-4444-4444-8444-444444444444') <> 1 then raise exception 'Other books touched'; end if;
  if (select count(*) from book_notes where user_id='44444444-4444-4444-8444-444444444444') <> 1 then raise exception 'Other notes touched'; end if;
  -- Usage: the past record survives without the user, one account.deleted is kept, no shelf.removed flood.
  if exists(select 1 from usage_events where user_id='33333333-3333-4333-8333-333333333333') then raise exception 'Usage still points at the deleted user'; end if;
  if (select count(distinct deleted_reader) from usage_events where deleted_reader is not null and event in ('app.opened','account.deleted') and created_at > now() - interval '1 minute') <> 1 then raise exception 'Deleted reader id missing or not shared'; end if;
  if not exists(select 1 from usage_events where event='account.deleted' and user_id is null and created_at > now() - interval '1 minute') then raise exception 'account.deleted not kept'; end if;
  if exists(select 1 from usage_events where event='shelf.removed' and user_id is null and created_at > now() - interval '1 minute') then raise exception 'Deletion recorded as shelf removals'; end if;
end $$;

-- Demo accounts are refused (only where the demo migration exists).
do $$ begin
  if to_regclass('public.demo_accounts') is not null then
    insert into demo_accounts(user_id, slug) values ('44444444-4444-4444-8444-444444444444','deletion-test');
  end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
do $$ begin
  if to_regclass('public.demo_accounts') is not null and public.delete_my_account('DELETE')->>'status' <> 'demo' then
    raise exception 'Demo account was not refused';
  end if;
end $$;
reset role;
do $$ begin
  if not exists(select 1 from auth.users where id='44444444-4444-4444-8444-444444444444') then raise exception 'Demo login deleted'; end if;
end $$;

select 'account deletion checks passed' as result;
rollback;
