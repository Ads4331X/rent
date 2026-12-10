-- =====================================================================
-- Rent app — apply ALL pending migrations (idempotent, safe to re-run)
-- Paste this whole file into Supabase → SQL Editor → Run.
-- =====================================================================

-- 1) EXPENSES ---------------------------------------------------------
create table if not exists public.expenses (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  category text not null default 'Other',
  description text,
  expense_date date not null default current_date,
  created_at timestamptz not null default now()
);

alter table public.expenses enable row level security;
do $$ begin
  create policy "Users manage their own expenses" on public.expenses
    for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
exception when duplicate_object then null; end $$;

create index if not exists expenses_owner_date_idx
  on public.expenses (owner_id, expense_date desc);

-- 2) SETTINGS ---------------------------------------------------------
create table if not exists public.app_settings (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;
do $$ begin
  create policy "Owners manage own settings" on public.app_settings
    for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
exception when duplicate_object then null; end $$;

-- 3) FIXED RATES ------------------------------------------------------
create table if not exists public.fixed_rates (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  category text not null default 'Other',
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  unit text not null default 'month' check (unit in ('month', 'unit')),
  effective_date date not null default current_date,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, name)
);

alter table public.fixed_rates enable row level security;
do $$ begin
  create policy "Owners manage fixed rates" on public.fixed_rates
    for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
exception when duplicate_object then null; end $$;

create index if not exists fixed_rates_owner_idx
  on public.fixed_rates (owner_id, active);

-- 4) NOTIFICATIONS ----------------------------------------------------
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  body text,
  type text not null default 'info',
  read boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.notifications enable row level security;
do $$ begin
  create policy "Owners manage own notifications" on public.notifications
    for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
exception when duplicate_object then null; end $$;

create index if not exists notifications_owner_idx
  on public.notifications (owner_id, created_at desc);

-- 5) AUTO-CREATE USER PROFILE ----------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.users (id, username, email)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'username',
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
