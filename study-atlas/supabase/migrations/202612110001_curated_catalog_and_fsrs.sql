-- Curated course catalog + per-student FSRS progress for Study Atlas.
-- Apply from Supabase Dashboard > SQL Editor or with the Supabase CLI, after the earlier migrations.
--
-- Design:
--   * SHARED catalog (courses, exam attempts, subjects, chapters, modules, chunks, official cards)
--     is published by admins from trusted server code (service-role key) and is read-only for students.
--   * PERSONAL data (progress, reviews, annotations, own cards, Q&A) is owned by one student.
--   * Official cards keep stable IDs: edit in place (bump content_version) or set status = 'retired';
--     never delete them, so student progress and review history survive content updates.
--   * Scheduling uses FSRS. card_progress / card_reviews columns mirror the ts-fsrs Card / ReviewLog fields.
--
-- The existing per-user tables (materials, cards, review_logs, course_subjects, course_chapters, ...)
-- are left untouched so the current app keeps working until the code is switched over.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists vector with schema extensions;  -- pgvector (Supabase keeps extensions in the extensions schema)

-- =====================================================================
-- SHARED CATALOG
-- =====================================================================

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,                 -- 'ca-final'; later other courses
  name text not null,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  label text not null,                       -- 'May 2027'
  exam_starts_on date,
  created_at timestamptz not null default now(),
  unique (course_id, label),
  unique (id, course_id)
);

create table if not exists public.catalog_subjects (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  code text not null,                        -- short code shown in the UI
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (course_id, code)
);

create table if not exists public.catalog_chapters (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.catalog_subjects(id) on delete cascade,
  number text not null,                      -- text so '3A' or 'Unit 2' works
  title text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- One row per edition of a study module (modules are revised by exam attempt).
create table if not exists public.study_modules (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.catalog_subjects(id) on delete cascade,
  title text not null,
  publisher text not null default 'ICAI',
  edition_label text,
  applicable_from_attempt_id uuid references public.exam_attempts(id) on delete set null,
  applicable_to_attempt_id uuid references public.exam_attempts(id) on delete set null,  -- null = still current
  storage_path text,                         -- PDF in storage (only if you have the right to host it)
  source_url text,                           -- link to the publisher's copy
  page_count integer,
  created_at timestamptz not null default now()
);

create table if not exists public.module_chapters (
  module_id uuid not null references public.study_modules(id) on delete cascade,
  chapter_id uuid not null references public.catalog_chapters(id) on delete cascade,
  page_from integer not null,
  page_to integer not null,
  primary key (module_id, chapter_id),
  check (page_to >= page_from)
);

-- Text chunks for retrieval-based Q&A, citing module + page.
create table if not exists public.content_chunks (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.study_modules(id) on delete cascade,
  chapter_id uuid references public.catalog_chapters(id) on delete set null,
  page_from integer not null,
  page_to integer not null,
  heading text,
  body text not null,
  embedding extensions.vector(768),                     -- must match the embedding model's output size
  created_at timestamptz not null default now(),
  check (page_to >= page_from)
);

-- Official cards (owner_id null) and student-made cards (owner_id = student) share one table,
-- so the study queue, scheduling and stats treat them the same.
create table if not exists public.study_cards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,   -- null = official card
  chapter_id uuid references public.catalog_chapters(id) on delete set null,
  legacy_material_id uuid references public.materials(id) on delete set null,  -- personal cards from the old library
  legacy_card_id uuid unique,                -- old public.cards.id, for the backfill (no FK: old table may be dropped later)
  topic text not null default '',
  prompt text not null,
  answer text not null,
  explanation text,                          -- optional exam-ready detail shown after reveal
  source_excerpt text not null default '',
  source_module_id uuid references public.study_modules(id) on delete set null,
  source_page integer,
  applicable_from_attempt_id uuid references public.exam_attempts(id) on delete set null,
  applicable_to_attempt_id uuid references public.exam_attempts(id) on delete set null,
  origin text not null default 'human' check (origin in ('official', 'human', 'ai')),
  status text not null default 'active' check (status in ('draft', 'active', 'retired')),
  content_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (owner_id is not null or chapter_id is not null),       -- official cards must sit in a chapter
  check ((owner_id is null) = (origin = 'official'))
);

-- =====================================================================
-- PERSONAL DATA
-- =====================================================================

create table if not exists public.enrollments (
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  target_attempt_id uuid,
  enrolled_at timestamptz not null default now(),
  primary key (user_id, course_id),
  foreign key (target_attempt_id, course_id) references public.exam_attempts(id, course_id)
);

-- FSRS scheduling state per student per card. Created on first review (or by the backfill).
-- state: 0 New, 1 Learning, 2 Review, 3 Relearning (ts-fsrs State enum).
create table if not exists public.card_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  card_id uuid not null references public.study_cards(id) on delete cascade,
  due timestamptz not null default now(),
  stability double precision not null default 0,
  difficulty double precision not null default 0,
  elapsed_days integer not null default 0,
  scheduled_days integer not null default 0,
  learning_steps integer not null default 0,
  reps integer not null default 0,
  lapses integer not null default 0,
  state smallint not null default 0 check (state between 0 and 3),
  last_review timestamptz,
  rank text not null default 'N' check (rank in ('N', 'S', 'A', 'B', 'C')),
  suspended boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, card_id)
);

-- Append-only review history. Streaks, XP, mastery and FSRS parameter tuning are derived from it.
-- rating: 1 Again, 2 Hard, 3 Good, 4 Easy (ts-fsrs Rating enum).
create table if not exists public.card_reviews (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  card_id uuid not null references public.study_cards(id) on delete cascade,
  card_content_version integer not null default 1,
  rating smallint not null check (rating between 1 and 4),
  state smallint check (state between 0 and 3),   -- state before this review
  due timestamptz,                                -- due date before this review
  stability double precision,
  difficulty double precision,
  elapsed_days integer,
  last_elapsed_days integer,
  scheduled_days integer,
  learning_steps integer,
  reviewed_at timestamptz not null default now(),
  duration_ms integer,
  is_legacy boolean not null default false,       -- copied from the old SM-2 review_logs
  legacy_review_log_id uuid unique
);

create table if not exists public.annotations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  module_id uuid not null references public.study_modules(id) on delete cascade,
  page integer not null,
  kind text not null check (kind in ('highlight', 'note', 'bookmark')),
  anchor jsonb not null default '{}'::jsonb,      -- quoted text + position, to re-anchor on a new edition
  color text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.qa_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  title text,
  scope jsonb not null default '{}'::jsonb,       -- optional subject / chapter / module filter
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.qa_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.qa_threads(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  body text not null,
  citations jsonb not null default '[]'::jsonb,   -- [{chunk_id, module_id, page_from, page_to}]
  created_at timestamptz not null default now()
);

-- =====================================================================
-- INDEXES
-- =====================================================================

create index if not exists exam_attempts_course_idx on public.exam_attempts(course_id, exam_starts_on);
create index if not exists catalog_subjects_course_idx on public.catalog_subjects(course_id, sort_order);
create index if not exists catalog_chapters_subject_idx on public.catalog_chapters(subject_id, sort_order);
create index if not exists study_modules_subject_idx on public.study_modules(subject_id);
create index if not exists content_chunks_module_page_idx on public.content_chunks(module_id, page_from);
create index if not exists content_chunks_chapter_idx on public.content_chunks(chapter_id);
create index if not exists content_chunks_embedding_idx on public.content_chunks using hnsw (embedding extensions.vector_cosine_ops);
create index if not exists study_cards_chapter_idx on public.study_cards(chapter_id) where status = 'active';
create index if not exists study_cards_owner_idx on public.study_cards(owner_id) where owner_id is not null;
create index if not exists card_progress_due_idx on public.card_progress(user_id, due) where not suspended;
create index if not exists card_reviews_user_time_idx on public.card_reviews(user_id, reviewed_at desc);
create index if not exists card_reviews_card_time_idx on public.card_reviews(card_id, reviewed_at desc);
create index if not exists annotations_user_module_idx on public.annotations(user_id, module_id, page);
create index if not exists qa_threads_user_idx on public.qa_threads(user_id, updated_at desc);
create index if not exists qa_messages_thread_idx on public.qa_messages(thread_id, created_at);

-- =====================================================================
-- ROW LEVEL SECURITY
-- Catalog writes have no policies on purpose: only trusted server code (service role) publishes content.
-- =====================================================================

alter table public.courses enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.catalog_subjects enable row level security;
alter table public.catalog_chapters enable row level security;
alter table public.study_modules enable row level security;
alter table public.module_chapters enable row level security;
alter table public.content_chunks enable row level security;
alter table public.study_cards enable row level security;
alter table public.enrollments enable row level security;
alter table public.card_progress enable row level security;
alter table public.card_reviews enable row level security;
alter table public.annotations enable row level security;
alter table public.qa_threads enable row level security;
alter table public.qa_messages enable row level security;

create or replace function public.is_published_course(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.courses where id = p_course_id and is_published);
$$;

create or replace function public.is_published_subject(p_subject_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.catalog_subjects s
    join public.courses c on c.id = s.course_id
    where s.id = p_subject_id and c.is_published
  );
$$;

create or replace function public.is_published_chapter(p_chapter_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.catalog_chapters ch
    join public.catalog_subjects s on s.id = ch.subject_id
    join public.courses c on c.id = s.course_id
    where ch.id = p_chapter_id and c.is_published
  );
$$;

create or replace function public.is_published_module(p_module_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.study_modules m
    join public.catalog_subjects s on s.id = m.subject_id
    join public.courses c on c.id = s.course_id
    where m.id = p_module_id and c.is_published
  );
$$;

-- A card the current user may study: their own, or an active official card in a published course.
create or replace function public.can_view_study_card(p_card_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.study_cards sc
    where sc.id = p_card_id
      and (
        sc.owner_id = auth.uid()
        or (sc.owner_id is null and sc.status = 'active' and public.is_published_chapter(sc.chapter_id))
      )
  );
$$;

-- Helpers are only needed by RLS policies for signed-in users; don't expose them to anon via /rpc.
revoke execute on function public.is_published_course(uuid), public.is_published_subject(uuid), public.is_published_chapter(uuid), public.is_published_module(uuid), public.can_view_study_card(uuid) from public, anon;
grant execute on function public.is_published_course(uuid), public.is_published_subject(uuid), public.is_published_chapter(uuid), public.is_published_module(uuid), public.can_view_study_card(uuid) to authenticated, service_role;

drop policy if exists "courses published read" on public.courses;
create policy "courses published read" on public.courses for select to authenticated using (is_published);

drop policy if exists "exam attempts published read" on public.exam_attempts;
create policy "exam attempts published read" on public.exam_attempts for select to authenticated
  using (public.is_published_course(course_id));

drop policy if exists "catalog subjects published read" on public.catalog_subjects;
create policy "catalog subjects published read" on public.catalog_subjects for select to authenticated
  using (public.is_published_course(course_id));

drop policy if exists "catalog chapters published read" on public.catalog_chapters;
create policy "catalog chapters published read" on public.catalog_chapters for select to authenticated
  using (public.is_published_subject(subject_id));

drop policy if exists "study modules published read" on public.study_modules;
create policy "study modules published read" on public.study_modules for select to authenticated
  using (public.is_published_subject(subject_id));

drop policy if exists "module chapters published read" on public.module_chapters;
create policy "module chapters published read" on public.module_chapters for select to authenticated
  using (public.is_published_module(module_id));

drop policy if exists "content chunks published read" on public.content_chunks;
create policy "content chunks published read" on public.content_chunks for select to authenticated
  using (public.is_published_module(module_id));

drop policy if exists "study cards read" on public.study_cards;
create policy "study cards read" on public.study_cards for select to authenticated using (
  owner_id = auth.uid()
  or (owner_id is null and status = 'active' and public.is_published_chapter(chapter_id))
);
drop policy if exists "study cards own insert" on public.study_cards;
create policy "study cards own insert" on public.study_cards for insert to authenticated with check (
  owner_id = auth.uid() and origin <> 'official'
  and (chapter_id is null or public.is_published_chapter(chapter_id))
);
drop policy if exists "study cards own update" on public.study_cards;
create policy "study cards own update" on public.study_cards for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and origin <> 'official');
drop policy if exists "study cards own delete" on public.study_cards;
create policy "study cards own delete" on public.study_cards for delete to authenticated using (owner_id = auth.uid());

drop policy if exists "enrollments owner all" on public.enrollments;
create policy "enrollments owner all" on public.enrollments for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_published_course(course_id));

drop policy if exists "card progress owner select" on public.card_progress;
create policy "card progress owner select" on public.card_progress for select to authenticated using (user_id = auth.uid());
drop policy if exists "card progress owner insert" on public.card_progress;
create policy "card progress owner insert" on public.card_progress for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_study_card(card_id));
drop policy if exists "card progress owner update" on public.card_progress;
create policy "card progress owner update" on public.card_progress for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_view_study_card(card_id));
drop policy if exists "card progress owner delete" on public.card_progress;
create policy "card progress owner delete" on public.card_progress for delete to authenticated using (user_id = auth.uid());

-- Reviews are append-only for students: no update policy.
drop policy if exists "card reviews owner select" on public.card_reviews;
create policy "card reviews owner select" on public.card_reviews for select to authenticated using (user_id = auth.uid());
drop policy if exists "card reviews owner insert" on public.card_reviews;
create policy "card reviews owner insert" on public.card_reviews for insert to authenticated
  with check (user_id = auth.uid() and not is_legacy and public.can_view_study_card(card_id));
drop policy if exists "card reviews owner delete" on public.card_reviews;
create policy "card reviews owner delete" on public.card_reviews for delete to authenticated using (user_id = auth.uid());

drop policy if exists "annotations owner all" on public.annotations;
create policy "annotations owner all" on public.annotations for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_published_module(module_id));

drop policy if exists "qa threads owner all" on public.qa_threads;
create policy "qa threads owner all" on public.qa_threads for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "qa messages thread owner select" on public.qa_messages;
create policy "qa messages thread owner select" on public.qa_messages for select to authenticated using (
  exists (select 1 from public.qa_threads t where t.id = qa_messages.thread_id and t.user_id = auth.uid())
);
drop policy if exists "qa messages thread owner insert" on public.qa_messages;
create policy "qa messages thread owner insert" on public.qa_messages for insert to authenticated with check (
  exists (select 1 from public.qa_threads t where t.id = qa_messages.thread_id and t.user_id = auth.uid())
);
drop policy if exists "qa messages thread owner delete" on public.qa_messages;
create policy "qa messages thread owner delete" on public.qa_messages for delete to authenticated using (
  exists (select 1 from public.qa_threads t where t.id = qa_messages.thread_id and t.user_id = auth.uid())
);

-- =====================================================================
-- GAME LAYER VIEWS (computed from card_reviews / card_progress; run with the caller's RLS)
-- =====================================================================

create or replace view public.user_review_days
with (security_invoker = true) as
select
  user_id,
  (reviewed_at at time zone 'Asia/Kolkata')::date as review_date,
  count(*) as reviews,
  count(*) filter (where rating >= 3) as correct
from public.card_reviews
group by user_id, (reviewed_at at time zone 'Asia/Kolkata')::date;

-- Share of a chapter's cards a student has in long-term memory (FSRS Review state, stability >= 21 days).
create or replace view public.user_chapter_mastery
with (security_invoker = true) as
select
  p.user_id,
  c.chapter_id,
  count(*) as cards_started,
  count(*) filter (where p.state = 2 and p.stability >= 21) as cards_mastered,
  count(*) filter (where p.due <= now() and not p.suspended) as cards_due
from public.card_progress p
join public.study_cards c on c.id = p.card_id
where c.chapter_id is not null and c.status = 'active'
group by p.user_id, c.chapter_id;
