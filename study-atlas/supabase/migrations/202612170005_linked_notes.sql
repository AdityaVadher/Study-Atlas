-- A module's side note is a real handwritten note: side_notes points at it.
alter table public.side_notes
 add column note_id uuid references public.reader_documents(id) on delete set null;

-- Images clipped from a document and placed on a page of a note, with the source region for links back.
create table public.note_clips (
 id uuid primary key,
 user_id uuid not null references auth.users on delete cascade,
 document_id uuid not null references public.reader_documents(id) on delete cascade,
 page integer not null check (page > 0),
 rect jsonb not null check (jsonb_typeof(rect) = 'array'),
 path text not null,
 source_document_id uuid references public.reader_documents(id) on delete set null,
 source_page integer check (source_page > 0),
 source_rect jsonb,
 created_at timestamptz not null default now()
);
create index note_clips_document_idx on public.note_clips (user_id, document_id);
create index note_clips_source_idx on public.note_clips (user_id, source_document_id);
alter table public.note_clips enable row level security;
revoke all on public.note_clips from public, anon, authenticated;
grant select, insert, update, delete on public.note_clips to service_role;
