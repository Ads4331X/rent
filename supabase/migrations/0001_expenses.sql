-- Expenses: track maintenance, taxes, utilities and other running costs.
-- Run this in the Supabase SQL editor (or via `supabase db push`).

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
  create policy "Users manage their own expenses"
    on public.expenses
    for all
    using (auth.uid() = owner_id)
    with check (auth.uid() = owner_id);
exception when duplicate_object then null; end $$;

create index if not exists expenses_owner_date_idx
  on public.expenses (owner_id, expense_date desc);
