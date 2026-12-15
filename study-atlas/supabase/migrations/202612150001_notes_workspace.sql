alter table public.folders
 add column parent_id uuid,
 add foreign key (parent_id, user_id) references public.folders(id, user_id)
 on delete set null (parent_id),
 add check (parent_id <> id);

alter table public.reader_documents
 add column folder_id uuid,
 add foreign key (folder_id, owner_id) references public.folders(id, user_id)
 on delete set null (folder_id);

alter table public.reader_documents
 drop constraint reader_documents_kind_check,
 add check (kind in ('Module','Samsung Notes','Past paper','MTP','RTP','Handwritten'));

alter table public.reader_documents
 add column background text not null default 'blank'
 check (background in ('blank','ruled','dotted','grid'));

create table public.notes_position (
 user_id uuid primary key references auth.users on delete cascade,
 document_id uuid not null,
 document_type text not null check (document_type in ('reader','guide','file')),
 page integer not null check (page > 0)
);
alter table public.notes_position enable row level security;
revoke all on public.notes_position from public,anon,authenticated;
grant select,insert,update,delete on public.notes_position to service_role;
