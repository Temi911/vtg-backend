-- Revert the optional VTG rider earnings feature.
drop table if exists public.vtg_rider_payout_requests;
drop table if exists public.vtg_rider_earnings;
drop table if exists public.vtg_rider_deliveries;
drop table if exists public.vtg_rider_settings;
-- Keep the now-unused rider enum label to avoid rewriting unrelated RLS policies.
