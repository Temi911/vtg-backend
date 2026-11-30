-- Buyer profile photos are staged until an administrator approves them.
alter table public.profiles
  add column if not exists pending_avatar_url text,
  add column if not exists avatar_review_status text not null default 'none',
  add column if not exists avatar_reviewed_at timestamptz,
  add column if not exists avatar_reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists avatar_review_note text;

update public.profiles
   set avatar_review_status = case when avatar_url is not null and btrim(avatar_url) <> '' then 'approved' else 'none' end
 where avatar_review_status = 'none';

alter table public.profiles drop constraint if exists profiles_avatar_review_status_check;
alter table public.profiles add constraint profiles_avatar_review_status_check
  check (avatar_review_status in ('none','pending','approved','rejected'));
create index if not exists profiles_avatar_review_queue_idx
  on public.profiles (avatar_review_status, updated_at)
  where avatar_review_status = 'pending' and pending_avatar_url is not null;

-- Users may stage a photo for review, but cannot publish or approve it themselves.
revoke update (avatar_url, avatar_alt, avatar_review_status, avatar_reviewed_at, avatar_reviewed_by, avatar_review_note)
  on public.profiles from authenticated;
grant update (pending_avatar_url, updated_at) on public.profiles to authenticated;

create or replace function private.vtg_stage_profile_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() = new.id and new.pending_avatar_url is distinct from old.pending_avatar_url then
    if new.pending_avatar_url is null
       or position('/vtg-profile-images/' || new.id::text || '/' in new.pending_avatar_url) = 0 then
      raise exception 'Upload a profile photo to your own VTG profile image folder.' using errcode = '42501';
    end if;
    new.avatar_review_status := 'pending';
    new.avatar_review_note := null;
    new.avatar_reviewed_at := null;
    new.avatar_reviewed_by := null;
  end if;
  return new;
end;
$$;
revoke all on function private.vtg_stage_profile_photo() from public, anon, authenticated;
drop trigger if exists vtg_stage_profile_photo on public.profiles;
create trigger vtg_stage_profile_photo
before update of pending_avatar_url on public.profiles
for each row execute function private.vtg_stage_profile_photo();

create or replace function public.vtg_admin_profile_photo_queue()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.vtg_admin_gate();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'user_id', p.id,
      'full_name', p.full_name,
      'email', p.email,
      'pending_avatar_url', p.pending_avatar_url,
      'submitted_at', p.updated_at,
      'previous_avatar_url', p.avatar_url
    ) order by p.updated_at asc)
    from public.profiles p
    where p.avatar_review_status = 'pending'
      and p.pending_avatar_url is not null
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.vtg_admin_profile_photo_queue() from public, anon;
grant execute on function public.vtg_admin_profile_photo_queue() to authenticated;

create or replace function public.vtg_admin_review_profile_photo(
  p_user_id uuid,
  p_decision text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 1000), '');
begin
  perform private.vtg_admin_gate();
  if p_decision not in ('approved','rejected') then
    raise exception 'Decision must be approved or rejected.' using errcode = '22023';
  end if;
  if p_decision = 'rejected' and v_note is null then
    raise exception 'Provide a reason when rejecting a profile photo.' using errcode = '22023';
  end if;

  select * into v_profile
    from public.profiles
   where id = p_user_id
     and avatar_review_status = 'pending'
     and pending_avatar_url is not null
   for update;
  if not found then
    raise exception 'This profile photo is no longer waiting for review.' using errcode = 'P0002';
  end if;

  if p_decision = 'approved' then
    update public.profiles
       set avatar_url = pending_avatar_url,
           avatar_alt = coalesce(nullif(full_name, ''), 'Buyer') || ' profile photo',
           pending_avatar_url = null,
           avatar_review_status = 'approved',
           avatar_reviewed_at = now(),
           avatar_reviewed_by = auth.uid(),
           avatar_review_note = v_note,
           updated_at = now()
     where id = p_user_id;
  else
    update public.profiles
       set pending_avatar_url = null,
           avatar_review_status = 'rejected',
           avatar_reviewed_at = now(),
           avatar_reviewed_by = auth.uid(),
           avatar_review_note = v_note,
           updated_at = now()
     where id = p_user_id;
  end if;

  perform private.vtg_audit(
    'profile_photo_review',
    'profile',
    p_user_id,
    jsonb_build_object('decision', p_decision, 'note', v_note, 'subject_user_id', p_user_id)
  );
  return jsonb_build_object('user_id', p_user_id, 'decision', p_decision, 'reviewed_at', now());
end;
$$;
revoke all on function public.vtg_admin_review_profile_photo(uuid, text, text) from public, anon;
grant execute on function public.vtg_admin_review_profile_photo(uuid, text, text) to authenticated;
