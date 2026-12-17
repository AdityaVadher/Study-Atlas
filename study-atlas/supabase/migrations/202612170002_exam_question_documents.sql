-- Hosted copy of each question's paper in the app's reader, so "Open paper" stays in Study Atlas.
alter table public.exam_questions
  add column if not exists document_id uuid references public.reader_documents(id) on delete set null,
  add column if not exists document_page integer check (document_page is null or document_page > 0);
