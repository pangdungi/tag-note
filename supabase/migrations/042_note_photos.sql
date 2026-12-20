-- 메모 사진. 사용자·메모 ID별로 저장하고, 글 왼쪽/오른쪽과 너비 비율을 둔다.
-- 라이브 DB에는 요청이 있을 때만 실행한다.

create table if not exists public.note_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  note_id uuid not null references public.notes (id) on delete cascade,
  storage_path text not null,
  side text not null default 'left' check (side in ('left', 'right')),
  width_ratio real not null default 0.42 check (width_ratio >= 0.18 and width_ratio <= 1),
  image_width integer,
  image_height integer,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists note_photos_note_sort
  on public.note_photos (note_id, sort_order, created_at);

alter table public.note_photos enable row level security;

drop policy if exists note_photos_select on public.note_photos;
drop policy if exists note_photos_insert on public.note_photos;
drop policy if exists note_photos_update on public.note_photos;
drop policy if exists note_photos_delete on public.note_photos;

create policy note_photos_select on public.note_photos
  for select using (user_id = auth.uid());

create policy note_photos_insert on public.note_photos
  for insert with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.notes n
      where n.id = note_id and n.user_id = auth.uid()
    )
  );

create policy note_photos_update on public.note_photos
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy note_photos_delete on public.note_photos
  for delete using (user_id = auth.uid());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'note-photos',
  'note-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists note_photos_storage_select on storage.objects;
drop policy if exists note_photos_storage_insert on storage.objects;
drop policy if exists note_photos_storage_update on storage.objects;
drop policy if exists note_photos_storage_delete on storage.objects;

create policy note_photos_storage_select on storage.objects
  for select using (
    bucket_id = 'note-photos'
    and split_part(name, '/', 1) = auth.uid()::text
  );

create policy note_photos_storage_insert on storage.objects
  for insert with check (
    bucket_id = 'note-photos'
    and auth.uid() is not null
    and split_part(name, '/', 1) = auth.uid()::text
  );

create policy note_photos_storage_update on storage.objects
  for update using (
    bucket_id = 'note-photos'
    and split_part(name, '/', 1) = auth.uid()::text
  );

create policy note_photos_storage_delete on storage.objects
  for delete using (
    bucket_id = 'note-photos'
    and split_part(name, '/', 1) = auth.uid()::text
  );
