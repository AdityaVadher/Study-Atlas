-- One synced side note per account and reader document: text blocks and clip references.
-- Clip images live in the private atlas-reader bucket under <user>/side-notes/<document>/.
create table public.side_notes (
 user_id uuid not null references auth.users on delete cascade,
 document_id uuid not null references public.reader_documents(id) on delete cascade,
 blocks jsonb not null default '[]'::jsonb check (jsonb_typeof(blocks) = 'array'),
 preview text not null default '' check (char_length(preview) <= 200),
 clip_count integer not null default 0 check (clip_count >= 0),
 updated_at timestamptz not null default now(),
 primary key (user_id, document_id)
);
create index side_notes_document_idx on public.side_notes (document_id);
alter table public.side_notes enable row level security;
revoke all on public.side_notes from public, anon, authenticated;
grant select, insert, update, delete on public.side_notes to service_role;
