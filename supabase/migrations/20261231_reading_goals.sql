-- PREVIEW FIRST. Yearly reading goal.
-- One new private table and its own usage trigger. No existing table, column, row or function is changed.
-- Do not run on production until the owner approves the tested release.
-- Account deletion already clears every public table with a user_id column, so it covers this one.
begin;

-- One goal per reader per year. Earlier years are kept.
create table public.reading_goals (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  year smallint not null check (year between 2026 and 2100),
  target smallint not null check (target between 1 and 999),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, year)
);

-- Readers see and change only their own goals. user_id can never be sent by the app.
alter table public.reading_goals enable row level security;
revoke all on public.reading_goals from public, anon, authenticated;
grant select, delete on public.reading_goals to authenticated;
grant insert (year, target), update (year, target) on public.reading_goals to authenticated;
create policy reading_goals_read_own on public.reading_goals for select to authenticated
  using (user_id = (select auth.uid()));
create policy reading_goals_add_own on public.reading_goals for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy reading_goals_change_own on public.reading_goals for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy reading_goals_remove_own on public.reading_goals for delete to authenticated
  using (user_id = (select auth.uid()));

create function public.touch_reading_goal() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger touch_reading_goal before update on public.reading_goals
  for each row execute function public.touch_reading_goal();

-- Usage: goal.set, goal.changed (with the old target) and goal.removed. Never blocks the reader's save.
create function public.usage_reading_goals() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.usage_record(new.user_id, 'goal.set', null, jsonb_build_object('year', new.year, 'target', new.target));
  elsif tg_op = 'DELETE' then
    perform public.usage_record(old.user_id, 'goal.removed', null, jsonb_build_object('year', old.year, 'target', old.target));
  elsif new.target is distinct from old.target then
    perform public.usage_record(new.user_id, 'goal.changed', null, jsonb_build_object('year', new.year, 'target', new.target, 'was', old.target));
  end if;
  return null;
exception when others then
  return null;
end $$;
create trigger zz_usage_reading_goals after insert or update or delete on public.reading_goals
  for each row execute function public.usage_reading_goals();

revoke all on function public.touch_reading_goal() from public, anon, authenticated;
revoke all on function public.usage_reading_goals() from public, anon, authenticated;
commit;
