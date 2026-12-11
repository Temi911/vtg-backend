-- Revert the optional VTG rider earnings feature.
drop table if exists public.vtg_rider_payout_requests;
drop table if exists public.vtg_rider_earnings;
drop table if exists public.vtg_rider_deliveries;
drop table if exists public.vtg_rider_settings;

-- No rider profiles or requests existed at rollback time.
drop index if exists public.profiles_role_idx;
alter table public.profiles alter column role drop default;
alter table public.profiles alter column role type text using role::text;
alter table public.role_requests alter column requested_role type text using requested_role::text;
drop type public.vtg_account_role;
create type public.vtg_account_role as enum ('buyer','supplier','bank','admin','agent');
alter table public.profiles alter column role type public.vtg_account_role using role::public.vtg_account_role;
alter table public.role_requests alter column requested_role type public.vtg_account_role using requested_role::public.vtg_account_role;
alter table public.profiles alter column role set default 'buyer'::public.vtg_account_role;
create index profiles_role_idx on public.profiles using btree (role);
