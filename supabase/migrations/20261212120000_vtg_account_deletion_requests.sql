create table if not exists public.vtg_account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  user_email text not null,
  full_name text,
  account_role text not null,
  reason text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','completed','cancelled')),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid,
  admin_notes text
);

create unique index if not exists vtg_account_deletion_one_pending_per_user
  on public.vtg_account_deletion_requests(user_id) where status = 'pending';
create index if not exists vtg_account_deletion_requests_status_date
  on public.vtg_account_deletion_requests(status, requested_at desc);

alter table public.vtg_account_deletion_requests enable row level security;
revoke all on public.vtg_account_deletion_requests from anon, authenticated;
grant all on public.vtg_account_deletion_requests to service_role;

comment on table public.vtg_account_deletion_requests is
  'Private, service-role-only queue for user-initiated account deletion requests. Business, payment and audit records are retained and reviewed before account removal.';
