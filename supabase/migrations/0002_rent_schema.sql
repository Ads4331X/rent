-- Core rental schema (idempotent). Safe to run on existing DB.
-- Keeps existing data; only adds missing tables/columns/policies.

create extension if not exists pgcrypto;

-- USERS (profile) -----------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  username text,
  email text,
  phone text,
  profile_pic text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.users add column if not exists phone text;
alter table public.users add column if not exists profile_pic text;

alter table public.users enable row level security;
do $$ begin
  create policy "Users manage own profile" on public.users
    for all using (auth.uid() = id) with check (auth.uid() = id);
exception when duplicate_object then null; end $$;

-- PROPERTIES ----------------------------------------------------------------
create table if not exists public.properties (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, name)
);

alter table public.properties enable row level security;
do $$ begin
  create policy "Owners manage properties" on public.properties
    for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
exception when duplicate_object then null; end $$;

-- FLOORS --------------------------------------------------------------------
create table if not exists public.floors (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  property_id bigint references public.properties (id) on delete set null,
  name text not null,
  tenant_name text,
  created_at timestamptz not null default now(),
  unique (owner_id, name)
);

alter table public.floors add column if not exists tenant_name text;
alter table public.floors add column if not exists property_id bigint references public.properties (id) on delete set null;

alter table public.floors enable row level security;
do $$ begin
  create policy "Owners manage floors" on public.floors
    for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
exception when duplicate_object then null; end $$;

-- FLOOR DEFAULTS ------------------------------------------------------------
create table if not exists public.floor_defaults (
  id bigint generated always as identity primary key,
  floor_id bigint not null references public.floors (id) on delete cascade unique,
  rent numeric(12,2) not null default 0,
  water numeric(12,2) not null default 0,
  garbage numeric(12,2) not null default 0,
  electricity_rate numeric(12,2) not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.floor_defaults enable row level security;
do $$ begin
  create policy "Owners manage floor defaults" on public.floor_defaults
    for all using (
      exists (select 1 from public.floors f where f.id = floor_id and f.owner_id = auth.uid())
    ) with check (
      exists (select 1 from public.floors f where f.id = floor_id and f.owner_id = auth.uid())
    );
exception when duplicate_object then null; end $$;

-- BILLS ---------------------------------------------------------------------
create table if not exists public.bills (
  id bigint generated always as identity primary key,
  floor_id bigint not null references public.floors (id) on delete cascade,
  month date not null,
  status text not null default 'pending',
  total_billed numeric(12,2) not null default 0,
  tenant_name text,
  prev_reading numeric(12,2) not null default 0,
  curr_reading numeric(12,2) not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

alter table public.bills add column if not exists tenant_name text;
alter table public.bills add column if not exists prev_reading numeric(12,2) not null default 0;
alter table public.bills add column if not exists curr_reading numeric(12,2) not null default 0;
alter table public.bills add column if not exists notes text;
alter table public.bills add column if not exists total_billed numeric(12,2) not null default 0;
alter table public.bills add column if not exists status text not null default 'pending';

alter table public.bills enable row level security;
do $$ begin
  create policy "Owners manage bills" on public.bills
    for all using (
      exists (select 1 from public.floors f where f.id = floor_id and f.owner_id = auth.uid())
    ) with check (
      exists (select 1 from public.floors f where f.id = floor_id and f.owner_id = auth.uid())
    );
exception when duplicate_object then null; end $$;

create index if not exists bills_floor_month_idx on public.bills (floor_id, month desc);

-- BILL ITEMS ----------------------------------------------------------------
create table if not exists public.bill_items (
  id bigint generated always as identity primary key,
  bill_id bigint not null references public.bills (id) on delete cascade,
  name text not null,
  quantity numeric(12,2) not null default 1,
  rate numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

alter table public.bill_items enable row level security;
do $$ begin
  create policy "Owners manage bill items" on public.bill_items
    for all using (
      exists (
        select 1 from public.bills b
        join public.floors f on f.id = b.floor_id
        where b.id = bill_id and f.owner_id = auth.uid()
      )
    ) with check (
      exists (
        select 1 from public.bills b
        join public.floors f on f.id = b.floor_id
        where b.id = bill_id and f.owner_id = auth.uid()
      )
    );
exception when duplicate_object then null; end $$;

create index if not exists bill_items_bill_idx on public.bill_items (bill_id);

-- PAYMENTS ------------------------------------------------------------------
create table if not exists public.payments (
  id bigint generated always as identity primary key,
  bill_id bigint not null references public.bills (id) on delete cascade,
  amount_paid numeric(12,2) not null default 0,
  method text,
  paid_on date not null default current_date,
  note text,
  created_at timestamptz not null default now()
);

alter table public.payments add column if not exists method text;
alter table public.payments add column if not exists paid_on date not null default current_date;
alter table public.payments add column if not exists note text;

alter table public.payments enable row level security;
do $$ begin
  create policy "Owners manage payments" on public.payments
    for all using (
      exists (
        select 1 from public.bills b
        join public.floors f on f.id = b.floor_id
        where b.id = bill_id and f.owner_id = auth.uid()
      )
    ) with check (
      exists (
        select 1 from public.bills b
        join public.floors f on f.id = b.floor_id
        where b.id = bill_id and f.owner_id = auth.uid()
      )
    );
exception when duplicate_object then null; end $$;

create index if not exists payments_bill_idx on public.payments (bill_id);

-- PAYMENT METHODS -----------------------------------------------------------
create table if not exists public.payment_methods (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (owner_id, name)
);

alter table public.payment_methods enable row level security;
do $$ begin
  create policy "Owners manage payment methods" on public.payment_methods
    for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
exception when duplicate_object then null; end $$;

-- PUSH TOKENS ---------------------------------------------------------------
create table if not exists public.user_push_tokens (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  token text not null,
  platform text,
  updated_at timestamptz not null default now(),
  unique (user_id, token)
);

alter table public.user_push_tokens enable row level security;
do $$ begin
  create policy "Users manage own push tokens" on public.user_push_tokens
    for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
exception when duplicate_object then null; end $$;

-- EXPENSES (ensure exists) --------------------------------------------------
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
