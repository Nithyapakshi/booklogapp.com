-- Signed-out Ask AI: a small per-device daily cap.
-- PREVIEW FIRST; production only after the owner's explicit go.
-- Additive only: one new table and two new functions. No existing table, row, policy, function or trigger changes.
--
-- Why this exists: on 29 December 2026 the owner decided a signed-out visitor typing a phrase into the guest
-- Find-a-book box should get real answers instead of a dead end. That supersedes the 29 November rule that Ask AI
-- needs a sign-in. The cost stays bounded: the same 1000-character input cap as signed in, one retry in the
-- client, and this cap of 3 requests per device per UTC day. The provider's own daily spend limit is the backstop.
--
-- guest_ai_calls: today's request count per device id. The insert-or-increment holds the row lock on
-- (device, day), so two requests arriving together cannot both slip under the cap.
-- guest_ai_allow(p_device): true when this request may run, false when the day's allowance is used up. Fails
-- closed on a malformed id. Called with the anon key, so it is granted to anon and authenticated only.
-- guest_ai_left(p_device): how many are left, so the page can word a failure without exposing server errors.
begin;

create table public.guest_ai_calls (
  device text not null check (device ~ '^[a-f0-9]{32}$'),
  day date not null,
  calls integer not null check (calls between 1 and 3),
  primary key (device, day)
);
alter table public.guest_ai_calls enable row level security;
revoke all on public.guest_ai_calls from public, anon, authenticated;

create function public.guest_ai_allow(p_device text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if p_device is null or p_device !~ '^[a-f0-9]{32}$' then return false; end if;
  insert into public.guest_ai_calls as g (device, day, calls)
  values (p_device, (now() at time zone 'utc')::date, 1)
  on conflict (device, day) do update set calls = g.calls + 1 where g.calls < 3
  returning g.calls into n;
  return n is not null;
end $$;

create function public.guest_ai_left(p_device text) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  used integer;
begin
  if p_device is null or p_device !~ '^[a-f0-9]{32}$' then return null; end if;
  select c.calls into used from public.guest_ai_calls c
   where c.device = p_device and c.day = (now() at time zone 'utc')::date;
  return greatest(3 - coalesce(used, 0), 0);
end $$;

revoke all on function public.guest_ai_allow(text) from public;
revoke all on function public.guest_ai_left(text) from public;
grant execute on function public.guest_ai_allow(text) to anon, authenticated;
grant execute on function public.guest_ai_left(text) to anon, authenticated;

commit;
