-- Paystack payments for trade orders and VTG service fees.
-- Buyers can read their own rows; all writes go through the vtg-payments edge function (service role).
create table if not exists public.vtg_payments (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  purpose text not null check (purpose in ('order','service_fee')),
  order_id uuid references public.trade_orders(id) on delete restrict,
  description text,
  amount_ngn numeric(14,2) not null check (amount_ngn > 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  source_currency text,
  source_amount numeric(14,2),
  exchange_rate numeric(14,4),
  provider text not null default 'paystack',
  provider_reference text unique,
  status text not null default 'pending' check (status in ('invoiced','pending','paid','failed','cancelled')),
  provider_status text,
  checkout_url text,
  paid_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (purpose <> 'order' or order_id is not null)
);
create unique index if not exists vtg_payments_one_paid_per_order on public.vtg_payments(order_id) where purpose = 'order' and status = 'paid';
create index if not exists vtg_payments_buyer_idx on public.vtg_payments(buyer_id, created_at desc);
alter table public.vtg_payments enable row level security;
drop policy if exists vtg_payments_buyer_read on public.vtg_payments;
create policy vtg_payments_buyer_read on public.vtg_payments for select to authenticated using (buyer_id = (select auth.uid()));
revoke all on public.vtg_payments from anon, authenticated;
grant select on public.vtg_payments to authenticated;

-- Idempotent confirmation: the webhook and the buyer's return visit can both call it safely.
create or replace function public.vtg_confirm_payment(p_payment_id uuid, p_reference text, p_amount_ngn numeric, p_paid_at timestamptz)
returns boolean language plpgsql security definer set search_path = public as $$
declare r public.vtg_payments%rowtype;
begin
  select * into r from public.vtg_payments where id = p_payment_id for update;
  if not found then return false; end if;
  if r.status = 'paid' then return true; end if;
  if r.provider_reference is distinct from p_reference or r.amount_ngn <> p_amount_ngn then return false; end if;
  update public.vtg_payments set status='paid', provider_status='success', paid_at=coalesce(p_paid_at, now()), updated_at=now() where id = r.id;
  return true;
end $$;
revoke all on function public.vtg_confirm_payment(uuid,text,numeric,timestamptz) from public, anon, authenticated;
grant execute on function public.vtg_confirm_payment(uuid,text,numeric,timestamptz) to service_role;
