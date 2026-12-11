-- Copy existing per-user flashcards and review history into the new tables from 202612110001.
-- Safe to run more than once: rows already copied are skipped (matched on legacy ids).
-- The old public.cards / public.review_logs tables are NOT changed or deleted.
--
-- FSRS starts fresh: every copied card gets state 0 (New) with zero stability/difficulty,
-- but keeps its old due date so students aren't hit with their whole library as due at once.
-- Old SM-2 reviews are kept as history (is_legacy = true) with ratings mapped to FSRS's 1-4 scale:
--   old 1-2 ("Need Work") -> 1 Again, old 3 -> 2 Hard, old 4 ("I Know This") -> 3 Good, old 5 -> 4 Easy.

begin;

insert into public.study_cards (
  owner_id, chapter_id, legacy_material_id, legacy_card_id,
  topic, prompt, answer, source_excerpt, origin, status, created_at, updated_at
)
select
  m.user_id,
  null,
  c.material_id,
  c.id,
  c.topic,
  c.prompt,
  c.answer,
  c.source_excerpt,
  case when c.origin = 'ai' then 'ai' else 'human' end,
  'active',
  c.created_at,
  c.created_at
from public.cards c
join public.materials m on m.id = c.material_id
on conflict (legacy_card_id) do nothing;

insert into public.card_progress (
  user_id, card_id, due, state, rank, updated_at
)
select
  sc.owner_id,
  sc.id,
  c.due_at,
  0,
  case when c.rank in ('N', 'S', 'A', 'B', 'C') then c.rank else 'N' end,
  now()
from public.cards c
join public.study_cards sc on sc.legacy_card_id = c.id
on conflict (user_id, card_id) do nothing;

insert into public.card_reviews (
  user_id, card_id, rating, due, reviewed_at, is_legacy, legacy_review_log_id
)
select
  sc.owner_id,
  sc.id,
  case
    when r.rating <= 2 then 1
    when r.rating = 3 then 2
    when r.rating = 4 then 3
    else 4
  end,
  r.due_before,
  r.created_at,
  true,
  r.id
from public.review_logs r
join public.study_cards sc on sc.legacy_card_id = r.card_id
on conflict (legacy_review_log_id) do nothing;

commit;
