-- Settings, fixed rates & notification history.
-- Idempotent: safe to run more than once.

-- PER-USER SETTINGS ---------------------------------------------------------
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

-- FIXED RATES & PRICING -----------------------------------------------------
-- Each row is a default price. Bills snapshot the rate at creation time,
-- so changing a default here never rewrites historical bills.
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

-- NOTIFICATION HISTORY ------------------------------------------------------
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
