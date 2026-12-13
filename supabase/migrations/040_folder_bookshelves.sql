-- 폴더 책장은 책 책장(bookshelves)과 별개다.
-- 039에서 폴더에 책 책장 id를 붙여 두었다면 그 연결은 끊는다.

create table if not exists public.folder_bookshelves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  name_normalized text generated always as (
    lower(regexp_replace(trim(name), '\s+', ' ', 'g'))
  ) stored,
  constraint folder_bookshelves_name_not_empty check (length(trim(name)) > 0)
);

create unique index if not exists folder_bookshelves_user_name_norm
  on public.folder_bookshelves (user_id, name_normalized);
create index if not exists folder_bookshelves_user_created
  on public.folder_bookshelves (user_id, created_at desc);

alter table public.folder_bookshelves enable row level security;

drop policy if exists folder_bookshelves_select on public.folder_bookshelves;
drop policy if exists folder_bookshelves_insert on public.folder_bookshelves;
drop policy if exists folder_bookshelves_update on public.folder_bookshelves;
drop policy if exists folder_bookshelves_delete on public.folder_bookshelves;

create policy folder_bookshelves_select on public.folder_bookshelves
  for select using (public.require_own_user(user_id));
create policy folder_bookshelves_insert on public.folder_bookshelves
  for insert with check (public.require_own_user(user_id));
create policy folder_bookshelves_update on public.folder_bookshelves
  for update using (public.require_own_user(user_id));
create policy folder_bookshelves_delete on public.folder_bookshelves
  for delete using (public.require_own_user(user_id));

grant select, insert, update, delete on table public.folder_bookshelves to authenticated;

alter table public.tags
  drop column if exists bookshelf_id;

alter table public.tags
  add column if not exists folder_bookshelf_id uuid references public.folder_bookshelves (id) on delete set null;

create index if not exists tags_user_folder_bookshelf
  on public.tags (user_id, folder_bookshelf_id);

notify pgrst, 'reload schema';
