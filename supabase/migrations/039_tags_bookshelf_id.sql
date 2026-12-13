-- 폴더(상위 태그)를 사용자 책장에 배정. 책과 같은 bookshelves.id 를 쓴다.

alter table public.tags
  add column if not exists bookshelf_id uuid references public.bookshelves (id) on delete set null;

create index if not exists tags_user_bookshelf
  on public.tags (user_id, bookshelf_id);

notify pgrst, 'reload schema';
