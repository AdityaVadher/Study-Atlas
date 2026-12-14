-- Return a bounded set of passages. The caller supplies the verified user ID.
create function public.study_passages(student uuid, question text)
returns table(source_label text,href text,passage text)
language sql stable security invoker set search_path='' as $$
 with sources(label,link,body) as (
  select d.title||' · p. '||p.n,
   case when d.kind in ('Module','Samsung Notes') then '/study/notes/' else '/study/files/' end||d.id||'?page='||p.n,p.txt
  from public.reader_documents d cross join lateral unnest(d.page_text) with ordinality p(txt,n)
  where d.published or d.owner_id=student
  union all
  select m.title,'/study/files',m.content from public.materials m where m.user_id=student
  union all
  select m.title||' · '||a.kind,'/study/notes',
    case when a.kind='notebook-html' then regexp_replace(a.payload->>'html','<[^>]+>',' ','g')
    else (select string_agg(t #>> '{}',' ') from jsonb_path_query(a.payload,'$.** ? (@.type() == "string")') t) end
  from public.analyses a join public.materials m on m.id=a.material_id
  where m.user_id=student and a.kind in ('notebook-html','notes','summary')
  union all
  select n.title||' · preview','/study/notes',n.preview from public.lecture_notes n where n.user_id=student
  union all
  select coalesce(c.material_title,c.subject_name,'Personal')||' · flashcard','/study/flashcards',
    concat_ws(' ',c.prompt,c.answer,c.explanation,c.source_excerpt) from public.study_visible_cards(student) c
  union all
  select m.title||' · p. '||c.page_from,null,c.body from public.content_chunks c
  join public.study_modules m on m.id=c.module_id
  where public.is_published_module(m.id)
 ), terms as (
  select plainto_tsquery('english',w) as term from
  (select distinct w from regexp_split_to_table(lower(question),'[^[:alnum:]]+') w
   where length(w)>1 and w not in ('explain','tell','please','give','describe','define','find','show','what','which','how')) words
 ), blocks as (
  select label,link,substr(body,i,1100) as excerpt
  from sources cross join lateral generate_series(1,length(body),950) i
 ), ranked as (
  select label,link,excerpt, count(*) as hits
  from blocks cross join terms where to_tsvector('english',excerpt) @@ term
  group by label,link,excerpt
 )
 select label,link,excerpt from ranked order by hits desc,label,link,excerpt limit 10;
$$;
revoke execute on function public.study_passages(uuid,text) from public,anon,authenticated;
grant execute on function public.study_passages(uuid,text) to service_role;
