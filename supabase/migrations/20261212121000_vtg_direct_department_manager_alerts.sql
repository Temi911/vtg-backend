-- Route event alerts directly to the configured department manager even when no workforce task exists.
create or replace function public.vtg_notify_department_managers(
 p_department_key text,p_title text,p_body text,p_type text,p_entity_type text,p_entity_id uuid
) returns void language plpgsql security definer set search_path=''
as $$
begin
 insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id)
 select m.manager_user_id,p_title,p_body,p_type,p_entity_type,p_entity_id::text
 from public.vtg_department_email_managers m
 join public.profiles p on p.id=m.manager_user_id and p.is_active=true
 where m.department_key=p_department_key and m.is_active=true
 and not exists(select 1 from public.vtg_notifications n where n.user_id=m.manager_user_id and n.notification_type=p_type and n.entity_type=p_entity_type and n.entity_id=p_entity_id::text and n.title=p_title);
end $$;
revoke all on function public.vtg_notify_department_managers(text,text,text,text,text,uuid) from public,anon,authenticated;

-- Each event notifies its transaction parties, configured department manager(s), assigned workforce and (for critical exceptions) admins.
create or replace function public.vtg_notify_new_rfq_admins()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_title text := 'New buyer sourcing request'; v_body text;
begin
 v_body:='A buyer published RFQ '||coalesce(new.reference,'')||' for '||coalesce(new.product,'a product')||'. Review it in the VTG operations workspace.';
 insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id)
 select p.id,v_title,v_body,'new_rfq_admin','buyer_trade_request',new.id::text from public.profiles p
 where p.role='admin'::public.vtg_account_role and p.is_active=true;
 perform public.vtg_notify_department_managers('agent',v_title,v_body,'manager_rfq','buyer_trade_request',new.id);
 perform public.vtg_notify_assigned_workforce('buyer_trade_request',new.id,'New RFQ assigned to your workspace',v_body,'workforce_rfq');
 return new;
end $$;

create or replace function public.vtg_notify_supplier_trade_quotation()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_buyer uuid; v_product text; v_ref text; v_body text;
begin
 select r.buyer_id,r.product,r.reference into v_buyer,v_product,v_ref from public.buyer_trade_requests r where r.id=new.request_id;
 v_body:='A supplier has submitted a quotation for your sourcing request '||coalesce(v_ref,'')||' ('||coalesce(v_product,'product')||'). Sign in to compare the offer.';
 if v_buyer is not null then
  insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id)
  values(v_buyer,'A supplier submitted a quotation',v_body,'supplier_quotation','buyer_trade_request',new.request_id::text);
 end if;
 perform public.vtg_notify_department_managers('agent','Supplier quotation received','A supplier submitted a quotation for RFQ '||coalesce(v_ref,'')||'. Review the offer and coordinate the next step.','manager_quotation','buyer_trade_request',new.request_id);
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
 perform public.vtg_notify_department_managers('staff',t,b,'manager_order','trade_order',new.id);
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
 perform public.vtg_notify_department_managers('logistics','Shipment status updated',msg,'manager_shipment','shipment',new.id);
 perform public.vtg_notify_assigned_workforce('shipment',new.id,'Shipment status updated',msg,'workforce_shipment');
 return new;
end $$;

create or replace function public.vtg_notify_role_decision()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_body text;
begin
 if new.status is distinct from old.status and new.status in ('approved','rejected') then
  v_body:='The VTG team has reviewed your '||new.requested_role::text||' application. Sign in to view the decision and next steps.';
  insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id)
  values(new.user_id,case when new.status='approved' then 'Your VTG account application is approved' else 'Your VTG account application has an update' end,v_body,'business_application_decision','role_request',new.id::text);
  perform public.vtg_notify_department_managers('compliance','VTG account application reviewed',v_body,'manager_verification','role_request',new.id);
  perform public.vtg_notify_assigned_workforce('role_request',new.id,'VTG account application reviewed',v_body,'workforce_verification');
 end if;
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
 perform public.vtg_notify_department_managers('finance',v_title,v_body,'manager_payment','payment_intent',new.id);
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
 perform public.vtg_notify_department_managers('finance',v_title,v_body,'manager_inspection_payment','inspection_payment',new.id);
 perform public.vtg_notify_department_managers('inspector',v_title,v_body,'manager_inspection_payment_inspector','inspection_payment',new.id);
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
 perform public.vtg_notify_department_managers('inspector','New inspection assigned',v_body,'manager_inspection_assignment','inspection_request',new.id);
 perform public.vtg_notify_assigned_workforce('inspection_request',new.id,'New inspection assigned',v_body,'workforce_inspection_assignment');
 return new;
end $$;
