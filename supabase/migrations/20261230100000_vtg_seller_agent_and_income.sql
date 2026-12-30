-- VTG Seller Agent (Pro) + income model: plans, subscriptions, commission ledger, agent settings/leads/activity.

-- 1. Plans -------------------------------------------------------------------------------------
create table if not exists public.vtg_seller_plans (
  plan_key text primary key check (plan_key in ('free','pro')),
  title text not null,
  monthly_price_usd numeric(10,2) not null default 0,
  commission_bps integer not null check (commission_bps between 0 and 3000),
  ai_agent boolean not null default false,
  ai_replies_per_month integer not null default 0,
  features jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.vtg_seller_plans enable row level security;
drop policy if exists vtg_seller_plans_read on public.vtg_seller_plans;
create policy vtg_seller_plans_read on public.vtg_seller_plans for select to authenticated using (true);
revoke all on public.vtg_seller_plans from anon, authenticated;
grant select on public.vtg_seller_plans to authenticated;
insert into public.vtg_seller_plans(plan_key,title,monthly_price_usd,commission_bps,ai_agent,ai_replies_per_month,features) values
 ('free','Seller Free',0,300,false,0,'["Product catalogue and quotations","Chat with buyers","3% platform commission on paid orders"]'),
 ('pro','Seller Pro',49,150,true,2000,'["VTG AI Agent answers buyers and takes order requests for you","Reduced 1.5% platform commission on paid orders","Priority listing review","Agent activity log and one-tap order confirmation"]')
on conflict (plan_key) do nothing;

create table if not exists public.vtg_seller_subscriptions (
  supplier_id uuid primary key references public.profiles(id) on delete cascade,
  plan_key text not null default 'free' references public.vtg_seller_plans(plan_key),
  status text not null default 'active' check (status in ('active','expired','cancelled')),
  current_period_end timestamptz,
  granted_by uuid references public.profiles(id),
  note text,
  updated_at timestamptz not null default now()
);
alter table public.vtg_seller_subscriptions enable row level security;
drop policy if exists vtg_seller_sub_owner_read on public.vtg_seller_subscriptions;
create policy vtg_seller_sub_owner_read on public.vtg_seller_subscriptions for select to authenticated using (supplier_id = (select auth.uid()));
revoke all on public.vtg_seller_subscriptions from anon, authenticated;
grant select on public.vtg_seller_subscriptions to authenticated;

create or replace function private.vtg_effective_plan(p_supplier uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.plan_key from public.vtg_seller_subscriptions s
    where s.supplier_id = p_supplier and s.status = 'active' and s.plan_key = 'pro'
      and (s.current_period_end is null or s.current_period_end > now())), 'free');
$$;

-- 2. Agent settings, activity, leads ----------------------------------------------------------
create table if not exists public.vtg_seller_agent_settings (
  supplier_id uuid primary key references public.profiles(id) on delete cascade,
  enabled boolean not null default false,
  mode text not null default 'draft' check (mode in ('draft','auto')),
  tone text not null default 'professional' check (tone in ('professional','friendly','concise')),
  instructions text check (instructions is null or char_length(instructions) <= 1500),
  updated_at timestamptz not null default now()
);
alter table public.vtg_seller_agent_settings enable row level security;
drop policy if exists vtg_agent_settings_owner_read on public.vtg_seller_agent_settings;
create policy vtg_agent_settings_owner_read on public.vtg_seller_agent_settings for select to authenticated using (supplier_id = (select auth.uid()));
revoke all on public.vtg_seller_agent_settings from anon, authenticated;
grant select on public.vtg_seller_agent_settings to authenticated;

create table if not exists public.vtg_agent_activity (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  trigger_message_id uuid,
  action text not null check (action in ('replied','drafted','order_lead','skipped','error')),
  detail text,
  created_at timestamptz not null default now()
);
create index if not exists vtg_agent_activity_supplier_idx on public.vtg_agent_activity(supplier_id, created_at desc);
alter table public.vtg_agent_activity enable row level security;
drop policy if exists vtg_agent_activity_owner_read on public.vtg_agent_activity;
create policy vtg_agent_activity_owner_read on public.vtg_agent_activity for select to authenticated using (supplier_id = (select auth.uid()));
revoke all on public.vtg_agent_activity from anon, authenticated;
grant select on public.vtg_agent_activity to authenticated;

create table if not exists public.vtg_agent_drafts (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  trigger_message_id uuid,
  body text not null check (char_length(body) between 1 and 4000),
  status text not null default 'pending' check (status in ('pending','sent','discarded')),
  created_at timestamptz not null default now()
);
alter table public.vtg_agent_drafts enable row level security;
drop policy if exists vtg_agent_drafts_owner_read on public.vtg_agent_drafts;
create policy vtg_agent_drafts_owner_read on public.vtg_agent_drafts for select to authenticated using (supplier_id = (select auth.uid()));
revoke all on public.vtg_agent_drafts from anon, authenticated;
grant select on public.vtg_agent_drafts to authenticated;

create table if not exists public.vtg_agent_order_leads (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.profiles(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  product_name text,
  quantity integer not null check (quantity > 0),
  unit_price numeric(14,2) not null default 0 check (unit_price >= 0),
  currency text not null default 'USD',
  incoterm text,
  destination_port text,
  notes text check (notes is null or char_length(notes) <= 1000),
  status text not null default 'pending' check (status in ('pending','confirmed','declined')),
  order_id uuid references public.trade_orders(id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists vtg_agent_leads_supplier_idx on public.vtg_agent_order_leads(supplier_id, created_at desc);
alter table public.vtg_agent_order_leads enable row level security;
drop policy if exists vtg_agent_leads_party_read on public.vtg_agent_order_leads;
create policy vtg_agent_leads_party_read on public.vtg_agent_order_leads for select to authenticated
  using (supplier_id = (select auth.uid()) or buyer_id = (select auth.uid()));
revoke all on public.vtg_agent_order_leads from anon, authenticated;
grant select on public.vtg_agent_order_leads to authenticated;

-- Messages written by the agent are labelled so buyers always know.
alter table public.messages add column if not exists sent_by_ai boolean not null default false;

-- 3. Seller-facing RPCs ------------------------------------------------------------------------
create or replace function public.vtg_my_seller_plan() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); k text; p public.vtg_seller_plans%rowtype; s public.vtg_seller_subscriptions%rowtype;
begin
  if me is null then raise exception 'Sign in required' using errcode='42501'; end if;
  k := private.vtg_effective_plan(me);
  select * into p from public.vtg_seller_plans where plan_key = k;
  select * into s from public.vtg_seller_subscriptions where supplier_id = me;
  return jsonb_build_object('plan', k, 'title', p.title, 'commission_bps', p.commission_bps, 'ai_agent', p.ai_agent,
    'monthly_price_usd', (select monthly_price_usd from public.vtg_seller_plans where plan_key='pro'),
    'pro_commission_bps', (select commission_bps from public.vtg_seller_plans where plan_key='pro'),
    'period_end', s.current_period_end,
    'replies_this_month', (select count(*) from public.vtg_agent_activity a where a.supplier_id = me and a.action in ('replied','drafted') and a.created_at >= date_trunc('month', now())));
end $$;
revoke all on function public.vtg_my_seller_plan() from public, anon;
grant execute on function public.vtg_my_seller_plan() to authenticated;

create or replace function public.vtg_set_agent_settings(p_enabled boolean, p_mode text, p_tone text, p_instructions text)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if not exists (select 1 from public.profiles where id = me and role = 'supplier' and is_active) then raise exception 'Seller account required' using errcode='42501'; end if;
  if p_enabled and private.vtg_effective_plan(me) <> 'pro' then raise exception 'The VTG AI Agent is part of Seller Pro' using errcode='42501'; end if;
  insert into public.vtg_seller_agent_settings(supplier_id, enabled, mode, tone, instructions, updated_at)
  values (me, coalesce(p_enabled,false), coalesce(p_mode,'draft'), coalesce(p_tone,'professional'), nullif(left(btrim(coalesce(p_instructions,'')),1500),''), now())
  on conflict (supplier_id) do update set enabled=excluded.enabled, mode=excluded.mode, tone=excluded.tone, instructions=excluded.instructions, updated_at=now();
end $$;
revoke all on function public.vtg_set_agent_settings(boolean,text,text,text) from public, anon;
grant execute on function public.vtg_set_agent_settings(boolean,text,text,text) to authenticated;

create or replace function public.vtg_confirm_agent_lead(p_lead_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); l public.vtg_agent_order_leads%rowtype; oid uuid;
begin
  select * into l from public.vtg_agent_order_leads where id = p_lead_id and supplier_id = me for update;
  if not found then raise exception 'Order request not found' using errcode='42501'; end if;
  if l.status <> 'pending' then return l.order_id; end if;
  insert into public.trade_orders(buyer_id, supplier_id, product_id, quantity, unit_price, currency, incoterm, destination_port, notes)
  values (l.buyer_id, l.supplier_id, l.product_id, l.quantity, l.unit_price, l.currency, l.incoterm, l.destination_port,
          left('Taken by VTG AI Agent in chat and confirmed by the seller. ' || coalesce(l.notes,''), 1000))
  returning id into oid;
  update public.vtg_agent_order_leads set status='confirmed', order_id=oid, decided_at=now() where id = l.id;
  insert into public.vtg_notifications(user_id, title, body, notification_type, entity_type, entity_id)
  values (l.buyer_id, 'Order confirmed by the seller', coalesce(l.product_name,'Your requested product') || ' x ' || l.quantity || ' is now an order.', 'order', 'order', oid);
  return oid;
end $$;
revoke all on function public.vtg_confirm_agent_lead(uuid) from public, anon;
grant execute on function public.vtg_confirm_agent_lead(uuid) to authenticated;

create or replace function public.vtg_decline_agent_lead(p_lead_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.vtg_agent_order_leads set status='declined', decided_at=now() where id = p_lead_id and supplier_id = auth.uid() and status = 'pending';
end $$;
revoke all on function public.vtg_decline_agent_lead(uuid) from public, anon;
grant execute on function public.vtg_decline_agent_lead(uuid) to authenticated;

-- Sends a held draft as the seller (draft mode).
create or replace function public.vtg_send_agent_draft(p_draft_id uuid, p_discard boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.vtg_agent_drafts%rowtype;
begin
  select * into d from public.vtg_agent_drafts where id = p_draft_id and supplier_id = auth.uid() and status = 'pending' for update;
  if not found then return; end if;
  if p_discard then update public.vtg_agent_drafts set status='discarded' where id = d.id; return; end if;
  insert into public.messages(conversation_id, sender_id, body, sent_by_ai) values (d.conversation_id, d.supplier_id, d.body, true);
  update public.vtg_agent_drafts set status='sent' where id = d.id;
end $$;
revoke all on function public.vtg_send_agent_draft(uuid,boolean) from public, anon;
grant execute on function public.vtg_send_agent_draft(uuid,boolean) to authenticated;

-- 4. Income: commission ledger + admin tools --------------------------------------------------
create table if not exists public.vtg_commission_ledger (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.vtg_payments(id) on delete restrict,
  order_id uuid references public.trade_orders(id) on delete set null,
  supplier_id uuid references public.profiles(id) on delete set null,
  plan_key text not null,
  gross_ngn numeric(14,2) not null,
  commission_bps integer not null,
  commission_ngn numeric(14,2) not null,
  status text not null default 'accrued' check (status in ('accrued','settled','waived')),
  created_at timestamptz not null default now()
);
alter table public.vtg_commission_ledger enable row level security;
drop policy if exists vtg_commission_supplier_read on public.vtg_commission_ledger;
create policy vtg_commission_supplier_read on public.vtg_commission_ledger for select to authenticated using (supplier_id = (select auth.uid()));
revoke all on public.vtg_commission_ledger from anon, authenticated;
grant select on public.vtg_commission_ledger to authenticated;

create or replace function private.vtg_accrue_commission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sup uuid; k text; bps integer;
begin
  if new.status = 'paid' and old.status is distinct from 'paid' and new.purpose = 'order' and new.order_id is not null then
    select supplier_id into sup from public.trade_orders where id = new.order_id;
    k := case when sup is null then 'free' else private.vtg_effective_plan(sup) end;
    select commission_bps into bps from public.vtg_seller_plans where plan_key = k;
    insert into public.vtg_commission_ledger(payment_id, order_id, supplier_id, plan_key, gross_ngn, commission_bps, commission_ngn)
    values (new.id, new.order_id, sup, k, new.amount_ngn, bps, round(new.amount_ngn * bps / 10000.0, 2))
    on conflict (payment_id) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists vtg_accrue_commission on public.vtg_payments;
create trigger vtg_accrue_commission after update on public.vtg_payments for each row execute function private.vtg_accrue_commission();

create or replace function public.vtg_admin_grant_plan(p_supplier uuid, p_plan text, p_months integer default 1, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and is_active) then raise exception 'Admin only' using errcode='42501'; end if;
  insert into public.vtg_seller_subscriptions(supplier_id, plan_key, status, current_period_end, granted_by, note, updated_at)
  values (p_supplier, p_plan, 'active', case when p_plan='pro' then now() + make_interval(months => greatest(coalesce(p_months,1),1)) end, auth.uid(), p_note, now())
  on conflict (supplier_id) do update set plan_key=excluded.plan_key, status='active', current_period_end=excluded.current_period_end, granted_by=auth.uid(), note=excluded.note, updated_at=now();
  if p_plan <> 'pro' then update public.vtg_seller_agent_settings set enabled=false where supplier_id = p_supplier; end if;
end $$;
revoke all on function public.vtg_admin_grant_plan(uuid,text,integer,text) from public, anon;
grant execute on function public.vtg_admin_grant_plan(uuid,text,integer,text) to authenticated;

create or replace function public.vtg_admin_income_summary() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and is_active) then raise exception 'Admin only' using errcode='42501'; end if;
  return jsonb_build_object(
    'commission_accrued_ngn', coalesce((select sum(commission_ngn) from public.vtg_commission_ledger where status='accrued'),0),
    'commission_30d_ngn', coalesce((select sum(commission_ngn) from public.vtg_commission_ledger where created_at > now() - interval '30 days'),0),
    'gross_paid_orders_ngn', coalesce((select sum(gross_ngn) from public.vtg_commission_ledger),0),
    'service_fees_30d_ngn', coalesce((select sum(amount_ngn) from public.vtg_payments where purpose='service_fee' and status='paid' and paid_at > now() - interval '30 days'),0),
    'active_pro_sellers', (select count(*) from public.vtg_seller_subscriptions where plan_key='pro' and status='active' and (current_period_end is null or current_period_end > now())),
    'pro_mrr_usd', (select count(*) * (select monthly_price_usd from public.vtg_seller_plans where plan_key='pro') from public.vtg_seller_subscriptions where plan_key='pro' and status='active' and (current_period_end is null or current_period_end > now())));
end $$;
revoke all on function public.vtg_admin_income_summary() from public, anon;
grant execute on function public.vtg_admin_income_summary() to authenticated;

-- 5. Wake the agent when someone writes to a Pro seller that has it switched on ----------------
create or replace function private.vtg_wake_seller_agent() returns trigger
language plpgsql security definer set search_path = '' as $$
declare tok text;
begin
  if new.sent_by_ai or new.kind <> 'text' or new.deleted_at is not null then return new; end if;
  if not exists (
    select 1 from public.conversation_participants cp
    join public.vtg_seller_agent_settings s on s.supplier_id = cp.user_id and s.enabled
    where cp.conversation_id = new.conversation_id and cp.user_id <> new.sender_id
      and private.vtg_effective_plan(cp.user_id) = 'pro'
  ) then return new; end if;
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'vtg-email-dispatch-token' limit 1;
  if tok is null then return new; end if;
  perform net.http_post(
    url := 'https://lxrurbdzphqvkjprlfuv.supabase.co/functions/v1/vtg-seller-agent',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||tok),
    body := jsonb_build_object('message_id', new.id));
  return new;
exception when others then return new; -- chat must never fail because of the agent
end $$;
drop trigger if exists vtg_wake_seller_agent on public.messages;
create trigger vtg_wake_seller_agent after insert on public.messages for each row execute function private.vtg_wake_seller_agent();
