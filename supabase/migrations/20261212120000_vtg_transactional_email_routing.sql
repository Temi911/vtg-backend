-- VTG transactional email routing, department manager assignments and scheduled queue delivery.
create table if not exists public.vtg_department_email_managers (
 id uuid primary key default gen_random_uuid(),
 department_key text not null,
 manager_user_id uuid not null references public.profiles(id) on delete cascade,
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 unique(department_key,manager_user_id)
);
create index if not exists vtg_department_email_managers_active_idx on public.vtg_department_email_managers(department_key) where is_active=true;
alter table public.vtg_department_email_managers enable row level security;
revoke all on public.vtg_department_email_managers from anon;
grant select,insert,update,delete on public.vtg_department_email_managers to authenticated;
drop policy if exists "VTG admins manage department email managers" on public.vtg_department_email_managers;
create policy "VTG admins manage department email managers" on public.vtg_department_email_managers for all to authenticated
using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.vtg_account_role and p.is_active=true))
with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'::public.vtg_account_role and p.is_active=true));

create or replace function public.vtg_notify_assigned_workforce(p_entity_type text,p_entity_id uuid,p_title text,p_body text,p_type text)
returns void language plpgsql security definer set search_path=''
as $$
begin
 with related_tasks as (
  select t.workspace_role,t.assigned_to from public.vtg_workforce_tasks t
  where t.entity_type=p_entity_type and t.entity_id=p_entity_id and t.status not in ('cancelled','canceled','completed')
 ), recipients as (
  select assigned_to as user_id from related_tasks where assigned_to is not null
  union select m.manager_user_id from related_tasks t join public.vtg_department_email_managers m on m.department_key=t.workspace_role and m.is_active=true
 )
 insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id)
 select distinct r.user_id,p_title,p_body,p_type,p_entity_type,p_entity_id::text from recipients r
 join public.profiles p on p.id=r.user_id and p.is_active=true
 where not exists(select 1 from public.vtg_notifications n where n.user_id=r.user_id and n.notification_type=p_type and n.entity_type=p_entity_type and n.entity_id=p_entity_id::text and n.title=p_title);
end $$;
revoke all on function public.vtg_notify_assigned_workforce(text,uuid,text,text,text) from public,anon,authenticated;

create or replace function public.vtg_notify_new_rfq_admins()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id)
 select p.id,'New buyer sourcing request','A buyer published RFQ '||coalesce(new.reference,'')||' for '||coalesce(new.product,'a product')||'. Review it in the VTG operations workspace.','new_rfq_admin','buyer_trade_request',new.id::text
 from public.profiles p where p.role='admin'::public.vtg_account_role and p.is_active=true;
 perform public.vtg_notify_assigned_workforce('buyer_trade_request',new.id,'New RFQ assigned to your workspace','A buyer published RFQ '||coalesce(new.reference,'')||' for '||coalesce(new.product,'a product')||'. Review the request and take the next assigned action.','workforce_rfq');
 return new;
end $$;

create or replace function public.vtg_notify_supplier_trade_quotation()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_buyer uuid; v_product text; v_ref text;
begin
 select r.buyer_id,r.product,r.reference into v_buyer,v_product,v_ref from public.buyer_trade_requests r where r.id=new.request_id;
 if v_buyer is not null then
  insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id)
  values(v_buyer,'A supplier submitted a quotation','A supplier has submitted a quotation for your sourcing request '||coalesce(v_ref,'')||' ('||coalesce(v_product,'product')||'). Sign in to compare the offer.','supplier_quotation','buyer_trade_request',new.request_id::text);
 end if;
 perform public.vtg_notify_assigned_workforce('buyer_trade_request',new.request_id,'Supplier quotation received','A supplier submitted a quotation for RFQ '||coalesce(v_ref,'')||'. Review the offer and coordinate the next step.','workforce_quotation');
 return new;
end $$;

create or replace function public.vtg_notify_order_event()
returns trigger language plpgsql security definer set search_path=''
as $$
declare t text; b text;
begin
 if tg_op='INSERT' then t:='A new trade order has been created'; b:='Your VTG trade order '||coalesce(new.reference,'')||' has been created. Sign in to review its details.';
 elsif new.status is distinct from old.status then t:='Trade order status updated'; b:='Order '||coalesce(new.reference,'')||' status changed to '||new.status::text||'. Sign in to review the latest details.';
 else return new; end if;
 perform public.vtg_notify_parties(new.buyer_id,new.supplier_id,t,b,'trade_order_update','trade_order',new.id);
 perform public.vtg_notify_assigned_workforce('trade_order',new.id,t,b,'workforce_order');
 return new;
end $$;

create or replace function public.vtg_notify_shipment_status()
returns trigger language plpgsql security definer set search_path=''
as $$
declare b uuid; s uuid; r text; msg text;
begin
 if new.status is not distinct from old.status then return new; end if;
 select o.buyer_id,o.supplier_id,o.reference into b,s,r from public.trade_orders o where o.id=new.order_id;
 msg:='Shipment for order '||coalesce(r,'')||' is now '||new.status||'. Sign in to view tracking details.';
 perform public.vtg_notify_parties(b,s,'Shipment status updated',msg,'shipment_status','shipment',new.id);
 perform public.vtg_notify_assigned_workforce('shipment',new.id,'Shipment status updated',msg,'workforce_shipment');
 return new;
end $$;

create or replace function public.vtg_notify_role_decision()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.status is distinct from old.status and new.status in ('approved','rejected') then
  insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id)
  values(new.user_id,case when new.status='approved' then 'Your VTG account application is approved' else 'Your VTG account application has an update' end,
   'The VTG team has reviewed your '||new.requested_role::text||' application. Sign in to view the decision and next steps.','business_application_decision','role_request',new.id::text);
  perform public.vtg_notify_assigned_workforce('role_request',new.id,'VTG account application reviewed','A '||new.requested_role::text||' application has been reviewed. Check the verification workspace for the outcome and any follow-up.','workforce_verification');
 end if;
 return new;
end $$;

create or replace function public.vtg_notify_workforce_task_assignment()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_title text; v_body text;
begin
 if tg_op='UPDATE' and new.assigned_to is not distinct from old.assigned_to and new.workspace_role is not distinct from old.workspace_role then return new; end if;
 v_title:='A VTG task is assigned to your department';
 v_body:='Task '||coalesce(new.reference,new.title,'')||' — '||coalesce(new.title,'Workforce task')||' has been assigned or updated in the '||coalesce(new.workspace_role,'VTG')||' workspace. Sign in to review the task.';
 insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id)
 select distinct recipient.user_id,v_title,v_body,'workforce_task_assignment','workforce_task',new.id::text
 from (
  select new.assigned_to as user_id where new.assigned_to is not null
  union select m.manager_user_id from public.vtg_department_email_managers m where m.department_key=new.workspace_role and m.is_active=true
 ) recipient join public.profiles p on p.id=recipient.user_id and p.is_active=true
 where not exists(select 1 from public.vtg_notifications n where n.user_id=recipient.user_id and n.notification_type='workforce_task_assignment' and n.entity_type='workforce_task' and n.entity_id=new.id::text and n.title=v_title);
 return new;
end $$;

create or replace function public.vtg_notify_payment_status()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_title text; v_body text; v_critical boolean;
begin
 if new.status is not distinct from old.status then return new; end if;
 v_critical:=new.status in ('failed','reversed','refunded','cancelled','canceled');
 v_title:=case when new.status in ('paid','succeeded','completed') then 'Payment confirmed' when v_critical then 'Payment requires attention' else 'Payment status updated' end;
 v_body:='Your VTG payment for '||coalesce(new.purpose,'trade transaction')||' is now '||new.status||'. Sign in to review the payment details.';
 perform public.vtg_notify_parties(new.payer_id,new.payee_id,v_title,v_body,'payment_status','payment_intent',new.id);
 perform public.vtg_notify_assigned_workforce('payment_intent',new.id,v_title,v_body,'workforce_payment');
 if v_critical then
  insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id)
  select p.id,'Critical payment exception',v_body,'admin_payment_exception','payment_intent',new.id::text from public.profiles p
  where p.role='admin'::public.vtg_account_role and p.is_active=true
  and not exists(select 1 from public.vtg_notifications n where n.user_id=p.id and n.notification_type='admin_payment_exception' and n.entity_id=new.id::text and n.title='Critical payment exception');
 end if;
 return new;
end $$;

create or replace function public.vtg_notify_inspection_payment_status()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_inspector uuid; v_title text; v_body text;
begin
 if new.status is not distinct from old.status then return new; end if;
 select inspector_id into v_inspector from public.vtg_inspection_requests where id=new.inspection_id;
 v_title:=case when new.status in ('paid','succeeded','completed') then 'Inspection payment confirmed' else 'Inspection payment status updated' end;
 v_body:='Your VTG inspection payment ('||coalesce(new.currency,'USD')||' '||coalesce(new.amount_usd::text,new.amount_ngn::text,'')||') is now '||new.status||'. Sign in to review the inspection details.';
 if new.buyer_id is not null then insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id) values(new.buyer_id,v_title,v_body,'inspection_payment_status','inspection_payment',new.id::text); end if;
 if v_inspector is not null then insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id) values(v_inspector,v_title,v_body,'inspection_payment_status','inspection_payment',new.id::text); end if;
 perform public.vtg_notify_assigned_workforce('inspection_payment',new.id,v_title,v_body,'workforce_inspection_payment');
 if new.status in ('failed','reversed','refunded','cancelled','canceled') then
  insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id)
  select p.id,'Critical inspection payment exception',v_body,'admin_inspection_payment_exception','inspection_payment',new.id::text from public.profiles p
  where p.role='admin'::public.vtg_account_role and p.is_active=true
  and not exists(select 1 from public.vtg_notifications n where n.user_id=p.id and n.notification_type='admin_inspection_payment_exception' and n.entity_id=new.id::text);
 end if;
 return new;
end $$;

create or replace function public.vtg_notify_inspection_assignment()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_body text;
begin
 if new.inspector_id is null or (tg_op='UPDATE' and new.inspector_id is not distinct from old.inspector_id) then return new; end if;
 v_body:='Inspection '||coalesce(new.reference,new.id::text)||' for '||coalesce(new.product_name,'a trade item')||' has been assigned to you. Sign in to review the scope, location and requested date.';
 insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id) values(new.inspector_id,'New inspection assigned',v_body,'inspection_assigned','inspection_request',new.id::text);
 perform public.vtg_notify_assigned_workforce('inspection_request',new.id,'New inspection assigned',v_body,'workforce_inspection_assignment');
 return new;
end $$;

drop trigger if exists vtg_new_rfq_admin_email_notification on public.buyer_trade_requests;
create trigger vtg_new_rfq_admin_email_notification after insert on public.buyer_trade_requests for each row execute function public.vtg_notify_new_rfq_admins();
drop trigger if exists vtg_supplier_trade_quotation_email_notification on public.supplier_trade_quotations;
create trigger vtg_supplier_trade_quotation_email_notification after insert on public.supplier_trade_quotations for each row execute function public.vtg_notify_supplier_trade_quotation();
drop trigger if exists vtg_trade_order_email_notification on public.trade_orders;
create trigger vtg_trade_order_email_notification after insert or update of status on public.trade_orders for each row execute function public.vtg_notify_order_event();
drop trigger if exists vtg_shipment_status_email_notification on public.shipments;
create trigger vtg_shipment_status_email_notification after update of status on public.shipments for each row execute function public.vtg_notify_shipment_status();
drop trigger if exists vtg_role_request_email_notification on public.role_requests;
create trigger vtg_role_request_email_notification after update of status on public.role_requests for each row execute function public.vtg_notify_role_decision();
drop trigger if exists vtg_workforce_task_email_notification on public.vtg_workforce_tasks;
create trigger vtg_workforce_task_email_notification after insert or update of assigned_to,workspace_role on public.vtg_workforce_tasks for each row execute function public.vtg_notify_workforce_task_assignment();
drop trigger if exists vtg_payment_intent_email_notification on public.vtg_payment_intents;
create trigger vtg_payment_intent_email_notification after update of status on public.vtg_payment_intents for each row execute function public.vtg_notify_payment_status();
drop trigger if exists vtg_inspection_payment_email_notification on public.vtg_inspection_payments;
create trigger vtg_inspection_payment_email_notification after update of status on public.vtg_inspection_payments for each row execute function public.vtg_notify_inspection_payment_status();
drop trigger if exists vtg_inspection_assignment_notification on public.vtg_inspection_requests;
create trigger vtg_inspection_assignment_notification after insert or update of inspector_id on public.vtg_inspection_requests for each row execute function public.vtg_notify_inspection_assignment();

revoke all on function public.vtg_notify_new_rfq_admins() from public,anon,authenticated;
revoke all on function public.vtg_notify_supplier_trade_quotation() from public,anon,authenticated;
revoke all on function public.vtg_notify_order_event() from public,anon,authenticated;
revoke all on function public.vtg_notify_shipment_status() from public,anon,authenticated;
revoke all on function public.vtg_notify_role_decision() from public,anon,authenticated;
revoke all on function public.vtg_notify_workforce_task_assignment() from public,anon,authenticated;
revoke all on function public.vtg_notify_payment_status() from public,anon,authenticated;
revoke all on function public.vtg_notify_inspection_payment_status() from public,anon,authenticated;
revoke all on function public.vtg_notify_inspection_assignment() from public,anon,authenticated;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create table if not exists public.vtg_email_dispatch_auth(id boolean primary key default true check(id),token_hash text not null,updated_at timestamptz not null default now());
alter table public.vtg_email_dispatch_auth enable row level security;
revoke all on public.vtg_email_dispatch_auth from public,anon,authenticated;
grant select on public.vtg_email_dispatch_auth to service_role;
do $$
declare v_token text := encode(gen_random_bytes(32),'hex');
begin
 if not exists(select 1 from vault.decrypted_secrets where name='vtg-email-dispatch-token') then
  insert into public.vtg_email_dispatch_auth(id,token_hash,updated_at) values(true,encode(sha256(convert_to(v_token,'UTF8')),'hex'),now()) on conflict(id) do update set token_hash=excluded.token_hash,updated_at=now();
  perform vault.create_secret(v_token,'vtg-email-dispatch-token','Private rotating bearer token for the VTG transactional notification dispatcher.');
 end if;
end $$;
select cron.unschedule(jobid) from cron.job where jobname='vtg-email-dispatch-every-minute';
select cron.schedule('vtg-email-dispatch-every-minute','* * * * *',$job$
 select net.http_post(
  url := 'https://lxrurbdzphqvkjprlfuv.supabase.co/functions/v1/vtg-email',
  headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='vtg-email-dispatch-token' limit 1)),
  body := jsonb_build_object('event','dispatch_pending','limit',75)
 );
$job$);
