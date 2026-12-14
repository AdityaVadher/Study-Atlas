-- Study queue support for the curated catalog (run after 202612110001).
--   * study_cards.legacy_material_id -> material_id (personal cards linked to a Library material)
--   * study_cards.external_key: stable key for official cards so deck re-uploads update in place
--   * study_cards.sort_order: card order within a chapter (set by deck uploads)
--   * one chapter number per subject
--   * server-only functions that build a student's card list, due queue and counts

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'study_cards' and column_name = 'legacy_material_id'
  ) then
    alter table public.study_cards rename column legacy_material_id to material_id;
  end if;
end $$;

alter table public.study_cards add column if not exists external_key text;
alter table public.study_cards add column if not exists sort_order integer not null default 0;
create unique index if not exists study_cards_official_external_key_idx
  on public.study_cards(external_key) where owner_id is null and external_key is not null;

create unique index if not exists catalog_chapters_subject_number_idx
  on public.catalog_chapters(subject_id, number);

do $$
begin
  if not exists (select 1 from pg_type where typname = 'study_card_row' and typnamespace = 'public'::regnamespace) then
    create type public.study_card_row as (
  id uuid,
  is_official boolean,
  material_id uuid,
  material_title text,
  course_id uuid,
  subject_id uuid,
  subject_code text,
  subject_name text,
  subject_sort integer,
  chapter_id uuid,
  chapter_number text,
  chapter_title text,
  chapter_sort integer,
  card_sort integer,
  topic text,
  prompt text,
  answer text,
  explanation text,
  source_excerpt text,
  source_page integer,
  origin text,
  content_version integer,
  rank text,
  due timestamptz,
  state smallint,
  stability double precision,
  difficulty double precision,
  reps integer,
  lapses integer,
  last_review timestamptz,
  created_at timestamptz
    );
  end if;
end $$;

-- Every card a student can see (own cards + active official cards in published courses),
-- joined with that student's progress. New cards have state 0 and no progress row yet.
create or replace function public.study_visible_cards(p_user_id uuid)
returns setof public.study_card_row
language sql
stable
security definer
set search_path = public
as $$
  select
    sc.id,
    sc.owner_id is null,
    sc.material_id,
    m.title,
    c.id,
    s.id,
    s.code,
    s.name,
    s.sort_order,
    ch.id,
    ch.number,
    ch.title,
    ch.sort_order,
    sc.sort_order,
    sc.topic,
    sc.prompt,
    sc.answer,
    sc.explanation,
    sc.source_excerpt,
    sc.source_page,
    sc.origin,
    sc.content_version,
    coalesce(p.rank, 'N'),
    coalesce(p.due, sc.created_at),
    coalesce(p.state, 0::smallint),
    coalesce(p.stability, 0),
    coalesce(p.difficulty, 0),
    coalesce(p.reps, 0),
    coalesce(p.lapses, 0),
    p.last_review,
    sc.created_at
  from public.study_cards sc
  left join public.catalog_chapters ch on ch.id = sc.chapter_id
  left join public.catalog_subjects s on s.id = ch.subject_id
  left join public.courses c on c.id = s.course_id
  left join public.materials m on m.id = sc.material_id
  left join public.card_progress p on p.card_id = sc.id and p.user_id = p_user_id
  where (
      sc.owner_id = p_user_id
      or (sc.owner_id is null and sc.status = 'active' and c.is_published)
    )
    and not coalesce(p.suspended, false);
$$;

-- All visible cards in a stable order, paged (PostgREST caps rows per request).
create or replace function public.study_card_rows(p_user_id uuid, p_limit integer default 1000, p_offset integer default 0)
returns setof public.study_card_row
language sql
stable
security definer
set search_path = public
as $$
  select v.*
  from public.study_visible_cards(p_user_id) v
  order by v.is_official, v.subject_sort nulls last, v.subject_code, v.chapter_sort nulls last, v.chapter_number, v.card_sort, v.created_at, v.id
  limit greatest(p_limit, 0) offset greatest(p_offset, 0);
$$;

-- Today's queue: reviews that are due, then new cards up to the daily new-card limit
-- (minus new cards already started since p_day_start).
create or replace function public.study_due_queue(
  p_user_id uuid,
  p_limit integer,
  p_new_per_day integer,
  p_day_start timestamptz
)
returns setof public.study_card_row
language sql
stable
security definer
set search_path = public
as $$
  with v as (
    select * from public.study_visible_cards(p_user_id)
  ),
  new_today as (
    select count(distinct r.card_id)::integer as n
    from public.card_reviews r
    where r.user_id = p_user_id and r.reviewed_at >= p_day_start and r.state = 0
  ),
  due_reviews as (
    select v.*, 0 as grp, row_number() over (order by v.due, v.id) as pos
    from v
    where v.state <> 0 and v.due <= now()
  ),
  new_cards as (
    select v.*, 1 as grp,
      row_number() over (
        order by v.is_official, v.subject_sort nulls last, v.subject_code, v.chapter_sort nulls last, v.chapter_number, v.card_sort, v.created_at, v.id
      ) as pos
    from v
    where v.state = 0
  )
  select q.id, q.is_official, q.material_id, q.material_title, q.course_id, q.subject_id, q.subject_code, q.subject_name,
         q.subject_sort, q.chapter_id, q.chapter_number, q.chapter_title, q.chapter_sort, q.card_sort, q.topic, q.prompt, q.answer,
         q.explanation, q.source_excerpt, q.source_page, q.origin, q.content_version, q.rank, q.due, q.state,
         q.stability, q.difficulty, q.reps, q.lapses, q.last_review, q.created_at
  from (
    select * from due_reviews
    union all
    select * from new_cards
    where pos <= greatest(p_new_per_day - (select n from new_today), 0)
  ) q
  order by q.grp, q.pos
  limit greatest(p_limit, 0);
$$;

create or replace function public.study_card_counts(p_user_id uuid, p_new_per_day integer, p_day_start timestamptz)
returns table (total_cards integer, due_reviews integer, new_cards integer, new_available integer)
language sql
stable
security definer
set search_path = public
as $$
  with v as (
    select state, due from public.study_visible_cards(p_user_id)
  ),
  new_today as (
    select count(distinct r.card_id)::integer as n
    from public.card_reviews r
    where r.user_id = p_user_id and r.reviewed_at >= p_day_start and r.state = 0
  )
  select
    (select count(*)::integer from v),
    (select count(*)::integer from v where state <> 0 and due <= now()),
    (select count(*)::integer from v where state = 0),
    least(
      (select count(*)::integer from v where state = 0),
      greatest(p_new_per_day - (select n from new_today), 0)
    );
$$;

-- These take a user id, so only trusted server code (service role) may call them.
revoke execute on function public.study_visible_cards(uuid) from public, anon, authenticated;
revoke execute on function public.study_card_rows(uuid, integer, integer) from public, anon, authenticated;
revoke execute on function public.study_due_queue(uuid, integer, integer, timestamptz) from public, anon, authenticated;
revoke execute on function public.study_card_counts(uuid, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.study_visible_cards(uuid) to service_role;
grant execute on function public.study_card_rows(uuid, integer, integer) to service_role;
grant execute on function public.study_due_queue(uuid, integer, integer, timestamptz) to service_role;
grant execute on function public.study_card_counts(uuid, integer, timestamptz) to service_role;
