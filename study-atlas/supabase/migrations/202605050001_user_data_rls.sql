-- Study Atlas user-data schema for Supabase Postgres.
-- Apply from Supabase Dashboard > SQL Editor or with the Supabase CLI.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null unique,
  created_at timestamptz not null default now(),
  last_signed_in_at timestamptz
);

create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  unique (user_id, name),
  unique (id, user_id)
);

create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  subject text,
  category text not null,
  folder_id uuid,
  file_name text,
  mime_type text,
  file_path text,
  preview text not null default '',
  content text not null default '',
  word_count integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (folder_id) references public.folders(id) on delete set null
);

create table if not exists public.lecture_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  folder_id uuid,
  material_id uuid,
  drive_url text,
  file_name text,
  mime_type text,
  local_path text,
  preview text not null default '',
  created_at timestamptz not null default now(),
  foreign key (folder_id) references public.folders(id) on delete set null,
  foreign key (material_id) references public.materials(id) on delete set null
);

create table if not exists public.analyses (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials(id) on delete cascade,
  kind text not null,
  title text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (material_id, kind)
);

create table if not exists public.cards (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials(id) on delete cascade,
  topic text not null,
  prompt text not null,
  answer text not null,
  source_excerpt text not null default '',
  origin text not null default 'human',
  rank text not null default 'N',
  due_at timestamptz not null,
  interval_days integer not null default 0,
  ease numeric not null default 2.5,
  repetitions integer not null default 0,
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.review_logs (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  rating integer not null,
  due_before timestamptz not null,
  due_after timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.course_subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (user_id, name),
  unique (id, user_id)
);

create table if not exists public.course_chapters (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.course_subjects(id) on delete cascade,
  title text not null,
  difficulty text not null default 'medium',
  lecture_done boolean not null default false,
  revision1_done boolean not null default false,
  revision2_done boolean not null default false,
  revision3_done boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.study_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  target text not null default '',
  studied text not null default '',
  tasks jsonb not null default '[]'::jsonb,
  completed boolean not null default false,
  rolled_from_date date,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

create table if not exists public.pomodoro_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  intention text,
  focus_minutes integer not null,
  break_minutes integer not null,
  completed_at timestamptz not null default now()
);

create table if not exists public.app_settings (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  value jsonb not null default 'null'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

create table if not exists public.user_drive_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  refresh_token text not null,
  folder_id text not null,
  connected_email text,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists materials_user_id_created_at_idx on public.materials(user_id, created_at desc);
create index if not exists folders_user_id_name_idx on public.folders(user_id, lower(name));
create index if not exists lecture_notes_user_id_created_at_idx on public.lecture_notes(user_id, created_at desc);
create index if not exists analyses_material_id_kind_idx on public.analyses(material_id, kind);
create index if not exists cards_material_id_due_at_idx on public.cards(material_id, due_at);
create index if not exists review_logs_card_id_created_at_idx on public.review_logs(card_id, created_at desc);
create index if not exists course_subjects_user_id_name_idx on public.course_subjects(user_id, lower(name));
create index if not exists course_chapters_subject_id_created_at_idx on public.course_chapters(subject_id, created_at);
create index if not exists pomodoro_sessions_user_id_completed_at_idx on public.pomodoro_sessions(user_id, completed_at desc);

alter table public.profiles enable row level security;
alter table public.folders enable row level security;
alter table public.materials enable row level security;
alter table public.lecture_notes enable row level security;
alter table public.analyses enable row level security;
alter table public.cards enable row level security;
alter table public.review_logs enable row level security;
alter table public.course_subjects enable row level security;
alter table public.course_chapters enable row level security;
alter table public.study_days enable row level security;
alter table public.pomodoro_sessions enable row level security;
alter table public.app_settings enable row level security;
alter table public.user_drive_connections enable row level security;

create policy "profiles owner select" on public.profiles for select using (id = auth.uid());
create policy "profiles owner insert" on public.profiles for insert with check (id = auth.uid());
create policy "profiles owner update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles owner delete" on public.profiles for delete using (id = auth.uid());

create policy "folders owner all" on public.folders for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "materials owner select" on public.materials for select using (user_id = auth.uid());
create policy "materials owner insert" on public.materials for insert with check (
  user_id = auth.uid()
  and (folder_id is null or exists (select 1 from public.folders where folders.id = materials.folder_id and folders.user_id = auth.uid()))
);
create policy "materials owner update" on public.materials for update using (user_id = auth.uid()) with check (
  user_id = auth.uid()
  and (folder_id is null or exists (select 1 from public.folders where folders.id = materials.folder_id and folders.user_id = auth.uid()))
);
create policy "materials owner delete" on public.materials for delete using (user_id = auth.uid());
create policy "lecture notes owner select" on public.lecture_notes for select using (user_id = auth.uid());
create policy "lecture notes owner insert" on public.lecture_notes for insert with check (
  user_id = auth.uid()
  and (folder_id is null or exists (select 1 from public.folders where folders.id = lecture_notes.folder_id and folders.user_id = auth.uid()))
  and (material_id is null or exists (select 1 from public.materials where materials.id = lecture_notes.material_id and materials.user_id = auth.uid()))
);
create policy "lecture notes owner update" on public.lecture_notes for update using (user_id = auth.uid()) with check (
  user_id = auth.uid()
  and (folder_id is null or exists (select 1 from public.folders where folders.id = lecture_notes.folder_id and folders.user_id = auth.uid()))
  and (material_id is null or exists (select 1 from public.materials where materials.id = lecture_notes.material_id and materials.user_id = auth.uid()))
);
create policy "lecture notes owner delete" on public.lecture_notes for delete using (user_id = auth.uid());
create policy "course subjects owner all" on public.course_subjects for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "study days owner all" on public.study_days for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "pomodoro sessions owner all" on public.pomodoro_sessions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "app settings owner all" on public.app_settings for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "analyses material owner select" on public.analyses for select using (
  exists (select 1 from public.materials where materials.id = analyses.material_id and materials.user_id = auth.uid())
);
create policy "analyses material owner insert" on public.analyses for insert with check (
  exists (select 1 from public.materials where materials.id = analyses.material_id and materials.user_id = auth.uid())
);
create policy "analyses material owner update" on public.analyses for update using (
  exists (select 1 from public.materials where materials.id = analyses.material_id and materials.user_id = auth.uid())
) with check (
  exists (select 1 from public.materials where materials.id = analyses.material_id and materials.user_id = auth.uid())
);
create policy "analyses material owner delete" on public.analyses for delete using (
  exists (select 1 from public.materials where materials.id = analyses.material_id and materials.user_id = auth.uid())
);

create policy "cards material owner select" on public.cards for select using (
  exists (select 1 from public.materials where materials.id = cards.material_id and materials.user_id = auth.uid())
);
create policy "cards material owner insert" on public.cards for insert with check (
  exists (select 1 from public.materials where materials.id = cards.material_id and materials.user_id = auth.uid())
);
create policy "cards material owner update" on public.cards for update using (
  exists (select 1 from public.materials where materials.id = cards.material_id and materials.user_id = auth.uid())
) with check (
  exists (select 1 from public.materials where materials.id = cards.material_id and materials.user_id = auth.uid())
);
create policy "cards material owner delete" on public.cards for delete using (
  exists (select 1 from public.materials where materials.id = cards.material_id and materials.user_id = auth.uid())
);

create policy "review logs card owner select" on public.review_logs for select using (
  exists (
    select 1 from public.cards
    join public.materials on materials.id = cards.material_id
    where cards.id = review_logs.card_id and materials.user_id = auth.uid()
  )
);
create policy "review logs card owner insert" on public.review_logs for insert with check (
  exists (
    select 1 from public.cards
    join public.materials on materials.id = cards.material_id
    where cards.id = review_logs.card_id and materials.user_id = auth.uid()
  )
);
create policy "review logs card owner delete" on public.review_logs for delete using (
  exists (
    select 1 from public.cards
    join public.materials on materials.id = cards.material_id
    where cards.id = review_logs.card_id and materials.user_id = auth.uid()
  )
);

create policy "course chapters subject owner select" on public.course_chapters for select using (
  exists (select 1 from public.course_subjects where course_subjects.id = course_chapters.subject_id and course_subjects.user_id = auth.uid())
);
create policy "course chapters subject owner insert" on public.course_chapters for insert with check (
  exists (select 1 from public.course_subjects where course_subjects.id = course_chapters.subject_id and course_subjects.user_id = auth.uid())
);
create policy "course chapters subject owner update" on public.course_chapters for update using (
  exists (select 1 from public.course_subjects where course_subjects.id = course_chapters.subject_id and course_subjects.user_id = auth.uid())
) with check (
  exists (select 1 from public.course_subjects where course_subjects.id = course_chapters.subject_id and course_subjects.user_id = auth.uid())
);
create policy "course chapters subject owner delete" on public.course_chapters for delete using (
  exists (select 1 from public.course_subjects where course_subjects.id = course_chapters.subject_id and course_subjects.user_id = auth.uid())
);

-- No direct end-user policy is created for user_drive_connections because it stores refresh tokens.
-- The app should access this table only from trusted server code with the service-role key.
