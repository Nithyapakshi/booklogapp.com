-- Public book pages (booklogapp.com/book/<slug>). PREVIEW FIRST; production only after the owner's explicit go.
-- Additive only: one new list table, one private exclusion table, new functions, one nightly job.
-- No existing table, row, policy, function or trigger changes.
--
-- Privacy:
-- - Public visitors can read published rows of book_pages and nothing else. The books table is never read by a page.
-- - Rows hold totals only: no names, notes, reviews, user ids or dates of reading.
-- - Average rating: only at 3 or more readers who rated the book.
-- - "Readers also logged": only for books with 3 or more readers, and only titles that at least 2 of them share.
-- - Demo accounts and the accounts in book_page_excluded_accounts (test accounts) are never counted.
begin;

create table public.book_pages (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{0,49}$'),
  title text not null check (length(title) between 1 and 200),
  author text not null check (length(author) between 1 and 200),
  genre text not null check (length(genre) between 1 and 60),
  summary text not null check (length(summary) between 20 and 200),
  cover_id bigint not null check (cover_id > 0),       -- Open Library cover number
  catalog_id text not null,                             -- the id used when a reader adds the book
  wave smallint not null check (wave > 0),
  match_keys text[] not null check (cardinality(match_keys) > 0),
  published boolean not null default false,
  readers integer not null default 0,
  reading integer not null default 0,
  finished integer not null default 0,
  want integer not null default 0,
  rating numeric(2,1),
  also text[] not null default '{}',
  content_updated date not null default current_date,
  stats_at timestamptz
);
create index book_pages_genre_idx on public.book_pages (genre) where published;
alter table public.book_pages enable row level security;
revoke all on public.book_pages from public, anon, authenticated;
grant select (slug, title, author, genre, summary, cover_id, catalog_id, published, readers, reading, finished, want,
  rating, also, content_updated) on public.book_pages to anon, authenticated;
create policy "Anyone can read published book pages" on public.book_pages
  for select to anon, authenticated using (published);

create table public.book_page_excluded_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.book_page_excluded_accounts enable row level security;
revoke all on public.book_page_excluded_accounts from public, anon, authenticated;

-- One key per book: letters and digits of the title (anything in brackets dropped) and of the first author.
create function public.book_page_key(p_title text, p_author text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(lower(regexp_replace(coalesce(p_title, ''), '\([^)]*\)', '', 'g')), '[^[:alnum:]]+', '', 'g')
    || '|' || regexp_replace(lower(split_part(coalesce(p_author, ''), ',', 1)), '[^[:alnum:]]+', '', 'g');
$$;

-- Recounts every page from the shelves. One statement, so visitors never see half-updated totals.
create function public.refresh_book_pages() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  with keys as (
    select p.slug, k.key from public.book_pages p cross join lateral unnest(p.match_keys) as k(key)
  ), shelf as (
    select distinct k.slug, b.user_id, lower(b.status) as status, b.self_rating
    from public.books b
    join keys k on k.key = public.book_page_key(b.title, b.author)
    where not exists (select 1 from public.demo_accounts d where d.user_id = b.user_id)
      and not exists (select 1 from public.book_page_excluded_accounts x where x.user_id = b.user_id)
  ), totals as (
    select slug, count(distinct user_id) as readers,
      count(distinct user_id) filter (where status = 'reading') as reading,
      count(distinct user_id) filter (where status = 'completed') as finished,
      count(distinct user_id) filter (where status = 'queued') as want
    from shelf group by slug
  ), rated as (
    select slug, round(avg(r), 1) as rating
    from (select slug, user_id, avg(self_rating) as r from shelf where self_rating between 1 and 5 group by slug, user_id) one
    group by slug having count(*) >= 3
  ), readers_of as (
    select distinct slug, user_id from shelf
  ), pairs as (
    select a.slug, o.slug as other, count(*) as shared
    from readers_of a
    join totals t on t.slug = a.slug and t.readers >= 3
    join readers_of o on o.user_id = a.user_id and o.slug <> a.slug
    join public.book_pages op on op.slug = o.slug and op.published
    group by a.slug, o.slug having count(*) >= 2
  ), also as (
    select slug, (array_agg(other order by shared desc, other))[1:6] as others from pairs group by slug
  )
  update public.book_pages p set
    readers = coalesce(t.readers, 0), reading = coalesce(t.reading, 0),
    finished = coalesce(t.finished, 0), want = coalesce(t.want, 0),
    rating = r.rating, also = coalesce(a.others, '{}'), stats_at = now()
  from public.book_pages self
  left join totals t on t.slug = self.slug
  left join rated r on r.slug = self.slug
  left join also a on a.slug = self.slug
  where p.slug = self.slug;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.refresh_book_pages() from public, anon, authenticated;
revoke all on function public.book_page_key(text, text) from public, anon, authenticated;

-- Nightly at 22:30 UTC (02:30 Dubai), before the demo reset at 23:00.
create extension if not exists pg_cron;
select cron.schedule('booklog-book-pages-nightly', '30 22 * * *', $$select public.refresh_book_pages()$$);

commit;

-- To publish (production: only after the owner's go), then recount so "also logged" sees the new pages:
--   update public.book_pages set published = true where wave in (1, 2);
--   select public.refresh_book_pages();
-- To take pages down at once: update public.book_pages set published = false;
-- Undo: select cron.unschedule('booklog-book-pages-nightly'); drop function public.refresh_book_pages();
--   drop function public.book_page_key(text, text); drop table public.book_page_excluded_accounts, public.book_pages;
