-- Signed-out Ask AI: raise the per-device daily allowance from 3 to 5 (owner, 30 Dec 2026, for the 5 Jan launch).
-- PREVIEW FIRST; production only after the owner's explicit go.
-- Changes only the objects added in 20261229_guest_ai.sql: the calls check on guest_ai_calls and the two
-- functions. No other table, row, policy or function changes. Existing rows (all at most 3) stay valid.
-- Grants are unchanged: create or replace keeps them.
begin;

alter table public.guest_ai_calls drop constraint guest_ai_calls_calls_check;
alter table public.guest_ai_calls add constraint guest_ai_calls_calls_check check (calls between 1 and 5);

create or replace function public.guest_ai_allow(p_device text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if p_device is null or p_device !~ '^[a-f0-9]{32}$' then return false; end if;
  insert into public.guest_ai_calls as g (device, day, calls)
  values (p_device, (now() at time zone 'utc')::date, 1)
  on conflict (device, day) do update set calls = g.calls + 1 where g.calls < 5
  returning g.calls into n;
  return n is not null;
end $$;

create or replace function public.guest_ai_left(p_device text) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  used integer;
begin
  if p_device is null or p_device !~ '^[a-f0-9]{32}$' then return null; end if;
  select c.calls into used from public.guest_ai_calls c
   where c.device = p_device and c.day = (now() at time zone 'utc')::date;
  return greatest(5 - coalesce(used, 0), 0);
end $$;

commit;
