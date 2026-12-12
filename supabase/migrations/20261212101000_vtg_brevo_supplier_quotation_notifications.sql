-- Notify buyers when a supplier submits a quote through the RFQ sourcing workflow.
create or replace function public.vtg_notify_supplier_trade_quotation()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_buyer uuid; v_product text; v_ref text;
begin
 select r.buyer_id,r.product,r.reference into v_buyer,v_product,v_ref
 from public.buyer_trade_requests r where r.id=new.request_id;
 if v_buyer is not null then
  insert into public.vtg_notifications(user_id,title,body,notification_type,entity_type,entity_id)
  values(v_buyer,'A supplier submitted a quotation',
    'A supplier has submitted a quotation for your sourcing request '||coalesce(v_ref,'')||' ('||coalesce(v_product,'product')||'). Sign in to compare the offer.',
    'supplier_quotation','buyer_trade_request',new.request_id::text);
 end if;
 return new;
end $$;
drop trigger if exists vtg_supplier_trade_quotation_email_notification on public.supplier_trade_quotations;
create trigger vtg_supplier_trade_quotation_email_notification
after insert on public.supplier_trade_quotations
for each row execute function public.vtg_notify_supplier_trade_quotation();
revoke all on function public.vtg_notify_supplier_trade_quotation() from public,anon,authenticated;