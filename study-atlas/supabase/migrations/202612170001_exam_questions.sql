-- Official past-paper, RTP and MTP questions, both descriptive and MCQ, for a published course.
-- Students read them; only the service role writes them (scripts/import-ca-final.mjs).

create table if not exists public.exam_cases (
  id uuid primary key default gen_random_uuid(),
  external_key text not null unique,
  subject_id uuid not null references public.catalog_subjects(id) on delete cascade,
  title text not null default '',
  body text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.exam_questions (
  id uuid primary key default gen_random_uuid(),
  external_key text not null unique,
  subject_id uuid not null references public.catalog_subjects(id) on delete cascade,
  chapter_id uuid references public.catalog_chapters(id) on delete set null,
  case_id uuid references public.exam_cases(id) on delete set null,
  kind text not null check (kind in ('descriptive', 'mcq')),
  source_label text not null default '',      -- 'Exam May 2025', 'RTP Nov 2026'
  number text not null default '',
  topic text not null default '',
  body text not null,
  answer text not null default '',            -- descriptive: ICAI answer; mcq: empty
  options jsonb not null default '[]',        -- mcq option texts in order (a, b, c, d)
  correct_option text,                         -- mcq: 'a'..'d', 'a/c' when ICAI accepts several, 'none' when it gave marks to all
  source_url text,                             -- original paper
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists exam_questions_subject on public.exam_questions(subject_id, chapter_id, kind, sort_order);

alter table public.exam_cases enable row level security;
alter table public.exam_questions enable row level security;
revoke all on public.exam_cases, public.exam_questions from public, anon, authenticated;
grant select on public.exam_cases, public.exam_questions to authenticated;
grant select, insert, update, delete on public.exam_cases, public.exam_questions to service_role;

drop policy if exists "exam cases published read" on public.exam_cases;
create policy "exam cases published read" on public.exam_cases for select to authenticated
  using (public.is_published_subject(subject_id));

drop policy if exists "exam questions published read" on public.exam_questions;
create policy "exam questions published read" on public.exam_questions for select to authenticated
  using (public.is_published_subject(subject_id));
