alter type public.vtg_account_role add value if not exists 'rider';

create table if not exists public.vtg_rider_settings (
 id boolean primary key default true check(id),
 commission_percent numeric(5,2) not null default 0 check(commission_percent between 0 and 100),
 currency text not null default 'NGN' check(currency in ('NGN','USD','CNY')),
 updated_by uuid references public.profiles(id),
 updated_at timestamptz not null default now()
);
insert into public.vtg_rider_settings(id,commission_percent,currency) values(true,0,'NGN') on conflict(id) do nothing;

create table if not exists public.vtg_rider_deliveries (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null unique references public.trade_orders(id) on delete restrict,
 rider_id uuid not null references public.profiles(id) on delete restrict,
 buyer_id uuid not null references public.profiles(id) on delete restrict,
 delivery_fee numeric(20,2) not null check(delivery_fee>0),
 currency text not null default 'NGN' check(currency in ('NGN','USD','CNY')),
 status text not null default 'assigned' check(status in ('assigned','picked_up','delivered_pending_confirmation','completed','cancelled','disputed')),
 assigned_by uuid references public.profiles(id),
 delivery_note text, proof_url text,
 completed_at timestamptz, buyer_confirmed_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.vtg_rider_earnings (
 id uuid primary key default gen_random_uuid(),
 delivery_id uuid not null unique references public.vtg_rider_deliveries(id) on delete restrict,
 rider_id uuid not null references public.profiles(id) on delete restrict,
 gross_amount numeric(20,2) not null check(gross_amount>0),
 commission_percent numeric(5,2) not null check(commission_percent between 0 and 100),
 commission_amount numeric(20,2) not null check(commission_amount>=0),
 net_amount numeric(20,2) not null check(net_amount>=0),
 currency text not null check(currency in ('NGN','USD','CNY')),
 status text not null default 'pending' check(status in ('pending','available','requested','paid','reversed')),
 created_at timestamptz not null default now(), available_at timestamptz, paid_at timestamptz
);
create table if not exists public.vtg_rider_payout_requests (
 id uuid primary key default gen_random_uuid(),
 rider_id uuid not null references public.profiles(id) on delete restrict,
 amount numeric(20,2) not null check(amount>0),
 currency text not null check(currency in ('NGN','USD','CNY')),
 bank_name text not null, account_name text not null,
 account_number_last4 text not null check(account_number_last4 ~ '^[0-9]{4}$'),
 status text not null default 'pending' check(status in ('pending','approved','paid','rejected')),
 admin_note text, reviewed_by uuid references public.profiles(id),
 created_at timestamptz not null default now(), reviewed_at timestamptz, paid_at timestamptz
);
create index if not exists vtg_rider_deliveries_rider_status_idx on public.vtg_rider_deliveries(rider_id,status,created_at desc);
create index if not exists vtg_rider_earnings_rider_status_idx on public.vtg_rider_earnings(rider_id,status,created_at desc);
create index if not exists vtg_rider_payout_requests_status_idx on public.vtg_rider_payout_requests(status,created_at desc);
alter table public.vtg_rider_settings enable row level security;
alter table public.vtg_rider_deliveries enable row level security;
alter table public.vtg_rider_earnings enable row level security;
alter table public.vtg_rider_payout_requests enable row level security;
drop policy if exists "Rider settings readable by signed in users" on public.vtg_rider_settings;
create policy "Rider settings readable by signed in users" on public.vtg_rider_settings for select to authenticated using(true);
drop policy if exists "Riders read own deliveries or admins read all" on public.vtg_rider_deliveries;
create policy "Riders read own deliveries or admins read all" on public.vtg_rider_deliveries for select to authenticated using(rider_id=(select auth.uid()) or buyer_id=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
drop policy if exists "Riders read own earnings or admins read all" on public.vtg_rider_earnings;
create policy "Riders read own earnings or admins read all" on public.vtg_rider_earnings for select to authenticated using(rider_id=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
drop policy if exists "Riders read own payout requests or admins read all" on public.vtg_rider_payout_requests;
create policy "Riders read own payout requests or admins read all" on public.vtg_rider_payout_requests for select to authenticated using(rider_id=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
revoke insert,update,delete on public.vtg_rider_settings,public.vtg_rider_deliveries,public.vtg_rider_earnings,public.vtg_rider_payout_requests from anon,authenticated;
grant select on public.vtg_rider_settings,public.vtg_rider_deliveries,public.vtg_rider_earnings,public.vtg_rider_payout_requests to authenticated;
