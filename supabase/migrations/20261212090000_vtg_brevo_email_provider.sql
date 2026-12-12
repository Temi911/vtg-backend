-- Generalize the VTG email delivery ledger for the Brevo provider cutover.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'vtg_email_deliveries'
      and column_name = 'resend_message_id'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'vtg_email_deliveries'
      and column_name = 'provider_message_id'
  ) then
    alter table public.vtg_email_deliveries
      rename column resend_message_id to provider_message_id;
  end if;
end $$;

comment on column public.vtg_email_deliveries.provider_message_id is
  'Message identifier returned by the active transactional email provider (Brevo).';
