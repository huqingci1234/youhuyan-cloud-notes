-- 在 Supabase Dashboard -> SQL Editor 中完整执行此文件
create extension if not exists pgcrypto;
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '无标题文档',
  body text not null default '',
  share_token uuid unique,
  is_shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists documents_owner_updated_idx on public.documents(owner_id, updated_at desc);
create index if not exists documents_share_token_idx on public.documents(share_token);
alter table public.documents enable row level security;
drop policy if exists "Owners can read their documents" on public.documents;
create policy "Owners can read their documents" on public.documents
for select to authenticated using (auth.uid() = owner_id);
create policy "Anyone can read shared documents" on public.documents
for select to anon, authenticated using (is_shared = true and share_token is not null);
drop policy if exists "Owners can create documents" on public.documents;
create policy "Owners can create documents" on public.documents
for insert to authenticated with check (auth.uid() = owner_id);
drop policy if exists "Owners can update documents" on public.documents;
create policy "Owners can update documents" on public.documents
for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
drop policy if exists "Owners can delete documents" on public.documents;
create policy "Owners can delete documents" on public.documents
for delete to authenticated using (auth.uid() = owner_id);
create or replace function public.touch_document_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists documents_updated_at on public.documents;
create trigger documents_updated_at before update on public.documents
for each row execute function public.touch_document_updated_at();

-- 访客只能通过不可枚举的分享令牌读取单篇文档，不能直接列出所有公开文档。
create or replace function public.get_shared_document(p_share_token uuid)
returns table(title text, body text, updated_at timestamptz)
language sql
security definer
set search_path = public
as $$
  select d.title, d.body, d.updated_at
  from public.documents d
  where d.share_token = p_share_token and d.is_shared = true
  limit 1;
$$;
revoke all on function public.get_shared_document(uuid) from public;
grant execute on function public.get_shared_document(uuid) to anon, authenticated;
