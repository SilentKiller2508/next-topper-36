create extension if not exists pgcrypto;

create table if not exists public.study_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  app_state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.study_accounts enable row level security;

create policy "Users can read their own study state"
  on public.study_accounts for select
  using (auth.uid() = user_id);

create policy "Users can insert their own study state"
  on public.study_accounts for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own study state"
  on public.study_accounts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('study-proofs', 'study-proofs', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "Users can upload their own proof photos"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'study-proofs'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "Users can read their own proof photos"
on storage.objects for select
to authenticated
using (
  bucket_id = 'study-proofs'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "Users can delete their own proof photos"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'study-proofs'
  and (storage.foldername(name))[1] = auth.uid()::text
);
