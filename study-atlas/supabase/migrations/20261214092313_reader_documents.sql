-- Only server routes access these tables. Reader access requires an account and
-- either ownership or explicit publication by a deck administrator.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('atlas-reader','atlas-reader',false,52428800,array['application/pdf']);

create table public.reader_documents(
 id uuid primary key,
 owner_id uuid not null references auth.users on delete cascade,
 title text not null,
 kind text not null check(kind in ('Module','Samsung Notes','Past paper','MTP','RTP')),
 published boolean not null default false,
 questions jsonb not null default '[]',
 pages integer not null check(pages>0),
 page_text text[] not null,
 created_at timestamptz not null default now()
);
create index reader_owner on public.reader_documents(owner_id);
create table public.reader_marks(
 document_id uuid not null references public.reader_documents on delete cascade,
 user_id uuid not null references auth.users on delete cascade,
 page integer not null check(page>=0), -- zero holds manual paper completion
 revision uuid not null default gen_random_uuid(),
 value jsonb not null,
 primary key(document_id,user_id,page)
);
create index reader_marks_user on public.reader_marks(user_id,page);
alter table public.reader_documents enable row level security;
alter table public.reader_marks enable row level security;
revoke all on public.reader_documents,public.reader_marks from public,anon,authenticated;
grant select,insert,update,delete on public.reader_documents,public.reader_marks to service_role;

create function public.solved_reader_cards(student uuid, ids uuid[]) returns table(card_id uuid)
language sql stable security invoker set search_path='' as $$
 select distinct c.id from public.study_cards c join public.card_reviews r on r.card_id=c.id
 where r.user_id=student and c.id=any(ids) and r.rating>=3 and c.content_version=r.card_content_version
$$;
revoke execute on function public.solved_reader_cards(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.solved_reader_cards(uuid,uuid[]) to service_role;
