alter table public.vtg_notifications add column if not exists email_sent_at timestamptz;
update public.vtg_notifications set email_sent_at=created_at where email_sent_at is null and created_at < now();
create index if not exists vtg_notifications_email_pending_idx on public.vtg_notifications(created_at) where email_sent_at is null;
create or replace function public.vtg_notify_parties(p_a uuid,p_b uuid,p_title text,p_body text,p_type text,p_entity text,p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_a is not null then insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id) values(p_a,p_title,p_body,p_type,p_entity,p_id::text); end if;
 if p_b is not null and p_b is distinct from p_a then insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id) values(p_b,p_title,p_body,p_type,p_entity,p_id::text); end if;
end $$;
revoke all on function public.vtg_notify_parties(uuid,uuid,text,text,text,text,uuid) from public,anon,authenticated;

create or replace function public.vtg_notify_trade_quote_event() returns trigger language plpgsql security definer set search_path='' as $$
declare v_product text; v_ref text;
begin
 select coalesce(p.name,'your product'),o.reference into v_product,v_ref from public.trade_orders o left join public.products p on p.id=o.product_id where o.id=new.order_id;
 if tg_op='INSERT' then
  insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id) values(new.supplier_id,'New quotation request','A buyer requested a quotation for '||v_product||'. Order reference: '||coalesce(v_ref,'pending')||'.','quote_request','trade_quote',new.id::text);
 elsif new.status is distinct from old.status and new.status in ('quoted','declined') then
  insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id) values(new.buyer_id,case when new.status='quoted' then 'A supplier sent a quotation' else 'A supplier declined your request' end,'There is an update to your quotation request for '||v_product||'. Order reference: '||coalesce(v_ref,'pending')||'.','quote_response','trade_quote',new.id::text);
 end if; return new;
end $$;
drop trigger if exists vtg_trade_quote_email_notification on public.trade_quotes;
create trigger vtg_trade_quote_email_notification after insert or update of status on public.trade_quotes for each row execute function public.vtg_notify_trade_quote_event();

create or replace function public.vtg_notify_order_event() returns trigger language plpgsql security definer set search_path='' as $$
declare t text; b text;
begin
 if tg_op='INSERT' then t:='A new trade order has been created'; b:='Your VTG trade order '||coalesce(new.reference,'')||' has been created. Sign in to review its details.';
 elsif new.status is distinct from old.status then t:='Trade order status updated'; b:='Order '||coalesce(new.reference,'')||' status changed to '||new.status::text||'. Sign in to review the latest details.';
 else return new; end if;
 perform public.vtg_notify_parties(new.buyer_id,new.supplier_id,t,b,'trade_order_update','trade_order',new.id); return new;
end $$;
drop trigger if exists vtg_trade_order_email_notification on public.trade_orders;
create trigger vtg_trade_order_email_notification after insert or update of status on public.trade_orders for each row execute function public.vtg_notify_order_event();

create or replace function public.vtg_notify_shipment_event() returns trigger language plpgsql security definer set search_path='' as $$
declare b uuid; s uuid; r text;
begin
 select o.buyer_id,o.supplier_id,o.reference into b,s,r from public.shipments sh join public.trade_orders o on o.id=sh.order_id where sh.id=new.shipment_id;
 perform public.vtg_notify_parties(b,s,'Shipment tracking update','Shipment '||coalesce(r,'')||': '||new.description||case when nullif(new.location,'') is not null then ' Location: '||new.location||'.' else '' end,'shipment_event','shipment',new.shipment_id);
 return new;
end $$;
drop trigger if exists vtg_shipment_event_email_notification on public.shipment_events;
create trigger vtg_shipment_event_email_notification after insert on public.shipment_events for each row execute function public.vtg_notify_shipment_event();

create or replace function public.vtg_notify_shipment_status() returns trigger language plpgsql security definer set search_path='' as $$
declare b uuid; s uuid; r text;
begin
 if new.status is not distinct from old.status then return new; end if;
 select o.buyer_id,o.supplier_id,o.reference into b,s,r from public.trade_orders o where o.id=new.order_id;
 perform public.vtg_notify_parties(b,s,'Shipment status updated','Shipment for order '||coalesce(r,'')||' is now '||new.status||'. Sign in to view tracking details.','shipment_status','shipment',new.id); return new;
end $$;
drop trigger if exists vtg_shipment_status_email_notification on public.shipments;
create trigger vtg_shipment_status_email_notification after update of status on public.shipments for each row execute function public.vtg_notify_shipment_status();

create or replace function public.vtg_notify_payment_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status is not distinct from old.status then return new; end if;
 perform public.vtg_notify_parties(new.payer_id,new.payee_id,case when new.status in ('paid','succeeded','completed') then 'Payment confirmed' else 'Payment status updated' end,'Your VTG payment status is now '||new.status||'. Sign in to review the payment details.','payment_status','payment_intent',new.id); return new;
end $$;
drop trigger if exists vtg_payment_intent_email_notification on public.vtg_payment_intents;
create trigger vtg_payment_intent_email_notification after update of status on public.vtg_payment_intents for each row execute function public.vtg_notify_payment_status();

create or replace function public.vtg_notify_inspection_payment_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status is distinct from old.status then insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id) values(new.buyer_id,case when new.status='paid' then 'Inspection payment confirmed' else 'Inspection payment status updated' end,'Your VTG inspection payment status is now '||new.status||'. Sign in to review payment details.','inspection_payment_status','inspection_payment',new.id::text); end if; return new;
end $$;
drop trigger if exists vtg_inspection_payment_email_notification on public.vtg_inspection_payments;
create trigger vtg_inspection_payment_email_notification after update of status on public.vtg_inspection_payments for each row execute function public.vtg_notify_inspection_payment_status();

create or replace function public.vtg_notify_role_decision() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status is distinct from old.status and new.status in ('approved','rejected') then
  insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id) values(new.user_id,case when new.status='approved' then 'Your VTG account application is approved' else 'Your VTG account application has an update' end,'The VTG team has reviewed your '||new.requested_role::text||' application. Sign in to view the decision and next steps.','business_application_decision','role_request',new.id::text);
 end if; return new;
end $$;
drop trigger if exists vtg_role_request_email_notification on public.role_requests;
create trigger vtg_role_request_email_notification after update of status on public.role_requests for each row execute function public.vtg_notify_role_decision();

create or replace function public.vtg_notify_new_rfq_admins() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id)
 select p.id,'New buyer sourcing request','A buyer published RFQ '||coalesce(new.reference,'')||' for '||coalesce(new.product,'a product')||'. Review it in the VTG operations workspace.','new_rfq_admin','buyer_trade_request',new.id::text
 from public.profiles p where p.role='admin'::public.vtg_account_role and p.is_active=true;
 return new;
end $$;
drop trigger if exists vtg_new_rfq_admin_email_notification on public.buyer_trade_requests;
create trigger vtg_new_rfq_admin_email_notification after insert on public.buyer_trade_requests for each row execute function public.vtg_notify_new_rfq_admins();

revoke all on function public.vtg_notify_trade_quote_event() from public,anon,authenticated;
revoke all on function public.vtg_notify_order_event() from public,anon,authenticated;
revoke all on function public.vtg_notify_shipment_event() from public,anon,authenticated;
revoke all on function public.vtg_notify_shipment_status() from public,anon,authenticated;
revoke all on function public.vtg_notify_payment_status() from public,anon,authenticated;
revoke all on function public.vtg_notify_inspection_payment_status() from public,anon,authenticated;
revoke all on function public.vtg_notify_role_decision() from public,anon,authenticated;
revoke all on function public.vtg_notify_new_rfq_admins() from public,anon,authenticated;
