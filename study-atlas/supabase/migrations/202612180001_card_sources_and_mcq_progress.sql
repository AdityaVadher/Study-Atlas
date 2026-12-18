-- Where an official card's question comes from, for the Source filter on Cards, and each student's
-- schedule for MCQs answered as cards. Additive: existing card text and progress are untouched.

alter table public.study_cards add column if not exists source_kind text
  check (source_kind in ('textbook', 'exam'));  -- 'exam' = past paper, RTP or MTP

-- Mirrors card_progress. MCQs stay in exam_questions, so the daily card queue and its counts don't change.
create table if not exists public.exam_question_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.exam_questions(id) on delete cascade,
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
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index if not exists exam_question_progress_question_idx on public.exam_question_progress(question_id);

-- Only trusted server code reads or writes it.
alter table public.exam_question_progress enable row level security;
revoke all on public.exam_question_progress from public, anon, authenticated;
grant select, insert, update, delete on public.exam_question_progress to service_role;
