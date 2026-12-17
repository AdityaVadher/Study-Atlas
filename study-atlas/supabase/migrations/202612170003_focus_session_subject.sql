-- Study time per paper: remember the paper (subject key such as 'afm', 'fr', 'custom:film') each
-- focus session was recorded against. Null for sessions without a subject and for sessions saved
-- before this column existed; the app falls back to the session's task or title for those.
alter table public.pomodoro_sessions add column if not exists subject text;

create index if not exists pomodoro_sessions_user_id_subject_idx
  on public.pomodoro_sessions (user_id, subject);
