-- Seller Pro subscription payments through the existing Paystack ledger.
alter table public.vtg_payments drop constraint if exists vtg_payments_purpose_check;
alter table public.vtg_payments add constraint vtg_payments_purpose_check check (purpose in ('order','service_fee','subscription'));
alter table public.vtg_payments add column if not exists plan_key text;
alter table public.vtg_payments add column if not exists months integer check (months is null or months between 1 and 12);

create or replace function private.vtg_activate_subscription() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cur timestamptz;
begin
  if new.status = 'paid' and old.status is distinct from 'paid' and new.purpose = 'subscription' and new.plan_key = 'pro' then
    select current_period_end into cur from public.vtg_seller_subscriptions where supplier_id = new.buyer_id and plan_key = 'pro' and status = 'active' and current_period_end > now();
    insert into public.vtg_seller_subscriptions(supplier_id, plan_key, status, current_period_end, note, updated_at)
    values (new.buyer_id, 'pro', 'active', coalesce(cur, now()) + make_interval(months => coalesce(new.months,1)), 'Paid via Paystack', now())
    on conflict (supplier_id) do update set plan_key='pro', status='active', current_period_end=excluded.current_period_end, note='Paid via Paystack', updated_at=now();
    insert into public.vtg_notifications(user_id, title, body, notification_type, entity_type, entity_id)
    values (new.buyer_id, 'Seller Pro is active', 'Your VTG AI Agent and reduced commission are now on. Open Seller Pro to set it up.', 'billing', 'payment', new.id);
  end if;
  return new;
end $$;
drop trigger if exists vtg_activate_subscription on public.vtg_payments;
create trigger vtg_activate_subscription after update on public.vtg_payments for each row execute function private.vtg_activate_subscription();
