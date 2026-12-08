-- Run on the PREVIEW Supabase after 20261201_membership_keeps_precision.sql. Synthetic fixtures only; everything rolls back.
-- Checks that every book_membership transition keeps month-only and exact-day dates exactly as the reader set them.
begin;
-- A synthetic auth user so the books foreign key and RLS are satisfied; rolled back at the end.
insert into auth.users(id, email) values('22222222-2222-4222-8222-222222222222','precision-test@example.invalid') on conflict do nothing;
insert into books(id,user_id,title,author,status,self_rating,started_at,started_precision,finished_at,finished_precision)
values('precision-month','22222222-2222-4222-8222-222222222222','Synthetic month book','Test','completed',4,'2026-10-01','month','2026-11-01','month'),
      ('precision-day','22222222-2222-4222-8222-222222222222','Synthetic day book','Test','completed',5,'2026-10-12','day','2026-11-03','day'),
      ('precision-reading','22222222-2222-4222-8222-222222222222','Synthetic reading book','Test','reading',null,'2026-09-01','month',null,'day');
set local role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);

-- Completed (month) to Recommendations: both rows keep 'month'.
select status from book_membership('precision-month','recommended');
do $$ begin if exists(select 1 from books where id='precision-month' and (finished_precision<>'month' or started_precision<>'month' or finished_at<>'2026-11-01')) or (select count(*) from books where id='precision-month')<>2 then raise exception 'Month precision lost on recommend'; end if; end $$;
-- Remove from Recommendations: Completed copy keeps 'month'.
select status from book_membership('precision-month','recommended',true);
do $$ begin if not exists(select 1 from books where id='precision-month' and status='completed' and finished_precision='month') or exists(select 1 from books where id='precision-month' and status='recommended') then raise exception 'Month precision lost on un-recommend'; end if; end $$;

-- Completed (exact day) to Recommendations and back to Queued: exact day kept everywhere.
select status from book_membership('precision-day','recommended');
do $$ begin if exists(select 1 from books where id='precision-day' and (finished_precision<>'day' or finished_at<>'2026-11-03')) then raise exception 'Exact day changed on recommend'; end if; end $$;
select status from book_membership('precision-day','queued');
do $$ begin if exists(select 1 from books where id='precision-day' and status='recommended') or not exists(select 1 from books where id='precision-day' and status='completed' and finished_precision='day') then raise exception 'Exact day lost moving recommendation to queued'; end if; end $$;

-- Reading (month start, no finish) to Recommendations: start stays month-only, no finish date invented.
select status from book_membership('precision-reading','recommended');
do $$ begin if exists(select 1 from books where id='precision-reading' and (started_precision<>'month' or finished_at is not null)) or exists(select 1 from books where id='precision-reading' and status='reading') then raise exception 'Reading to recommended changed dates'; end if; end $$;
-- Recommendations back to Reading: the auto Completed copy goes, start date stays month-only.
select status from book_membership('precision-reading','reading');
do $$ begin if (select count(*) from books where id='precision-reading')<>1 or not exists(select 1 from books where id='precision-reading' and status='reading' and started_precision='month') then raise exception 'Recommendation to reading changed dates'; end if; end $$;
rollback;
