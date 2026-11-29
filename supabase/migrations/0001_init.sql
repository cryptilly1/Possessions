-- Possession: initial schema (local mode).
-- Apply with the Supabase CLI (`supabase db push`) or paste into the SQL editor.
--
-- Design: one row per House, one row per entity. Entity payloads live in `data jsonb`
-- (validated by Zod in the app), with `house_id` and `id` as real columns for ownership,
-- indexing and RLS. Every table is locked to the House owner.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at   timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- houses
create table if not exists public.houses (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users (id) on delete cascade,
  data       jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists houses_owner_idx on public.houses (owner_id);

-- Ownership check used by every policy. SECURITY DEFINER avoids recursive RLS lookups.
create or replace function public.owns_house(h uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.houses where id = h and owner_id = auth.uid());
$$;

-- ---------------------------------------------------------------- entity tables
do $$
declare
  t text;
begin
  foreach t in array array['possessions', 'evidence', 'rituals', 'curses', 'haunts', 'rites', 'activity']
  loop
    execute format($f$
      create table if not exists public.%I (
        house_id   uuid not null references public.houses (id) on delete cascade,
        id         text not null,
        data       jsonb not null,
        updated_at timestamptz not null default now(),
        primary key (house_id, id)
      )$f$, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner_all', t);
    execute format($f$
      create policy %I on public.%I
        for all
        using (public.owns_house(house_id))
        with check (public.owns_house(house_id))$f$, t || '_owner_all', t);
  end loop;
end
$$;

-- ---------------------------------------------------------------- RLS: houses + profiles
alter table public.houses   enable row level security;
alter table public.profiles enable row level security;

drop policy if exists houses_owner_all on public.houses;
create policy houses_owner_all on public.houses
  for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists profiles_self_all on public.profiles;
create policy profiles_self_all on public.profiles
  for all
  using (id = auth.uid())
  with check (id = auth.uid());

-- ---------------------------------------------------------------- storage: Evidence bucket
-- Files live at {house_id}/{filename}. Only the House owner can read or write them.
insert into storage.buckets (id, name, public)
values ('evidence', 'evidence', false)
on conflict (id) do nothing;

drop policy if exists evidence_owner_all on storage.objects;
create policy evidence_owner_all on storage.objects
  for all
  using (
    bucket_id = 'evidence'
    and public.owns_house(((storage.foldername(name))[1])::uuid)
  )
  with check (
    bucket_id = 'evidence'
    and public.owns_house(((storage.foldername(name))[1])::uuid)
  );
