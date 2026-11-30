-- Shared VTG profile photographs and organisation branding.
-- Profile photos are public assets, but uploads are restricted to the authenticated owner.
-- Business logos continue to use the existing verified vtg-company-logos bucket/workflow.

alter table public.profiles
  add column if not exists avatar_url text,
  add column if not exists avatar_alt text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vtg-profile-images', 'vtg-profile-images', true, 5242880,
        array['image/jpeg','image/png','image/webp']::text[])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "VTG members upload own profile images" on storage.objects;
create policy "VTG members upload own profile images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'vtg-profile-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active = true
  )
);

drop policy if exists "VTG members delete own profile images" on storage.objects;
create policy "VTG members delete own profile images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'vtg-profile-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- Only linked trade partners are returned; never expose a global profile directory.
drop function if exists public.vtg_chat_contacts();
create function public.vtg_chat_contacts()
returns table(user_id uuid, display_name text, role text, avatar_url text, logo_url text)
language sql stable security definer
set search_path = public, private, pg_temp
as $$
  select p.id,
         private.vtg_member_name(p.id),
         p.role::text,
         p.avatar_url,
         case p.role::text
           when 'supplier' then sp.logo_url
           when 'bank' then bp.logo_url
           else null
         end
  from public.profiles p
  left join public.supplier_profiles sp on sp.user_id = p.id
  left join public.bank_profiles bp on bp.user_id = p.id
  where p.is_active = true
    and p.account_environment = 'trade'
    and private.vtg_trade_linked((select auth.uid()), p.id)
  order by 2;
$$;
revoke all on function public.vtg_chat_contacts() from public, anon;
grant execute on function public.vtg_chat_contacts() to authenticated;

-- Conversation member identities are visible only to participants of that conversation.
create or replace function public.vtg_list_conversations()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(t.x order by (t.x->>'last_message_at') desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', c.id,
      'title', c.title,
      'is_group', c.is_group,
      'last_message_at', c.last_message_at,
      'members', (
        select coalesce(jsonb_agg(
          jsonb_build_object(
            'user_id', p.id,
            'name', private.vtg_member_name(p.id),
            'role', p.role::text,
            'avatar_url', p.avatar_url,
            'logo_url', case p.role::text
              when 'supplier' then sp.logo_url
              when 'bank' then bp.logo_url
              else null
            end
          ) order by private.vtg_member_name(p.id)
        ), '[]'::jsonb)
        from public.conversation_participants cp2
        join public.profiles p on p.id = cp2.user_id
        left join public.supplier_profiles sp on sp.user_id = p.id
        left join public.bank_profiles bp on bp.user_id = p.id
        where cp2.conversation_id = c.id
      ),
      'last', (
        select jsonb_build_object(
          'id', m.id, 'kind', m.kind, 'body', left(m.body, 120),
          'sender_id', m.sender_id, 'created_at', m.created_at,
          'deleted', m.deleted_at is not null
        )
        from public.messages m
        where m.conversation_id = c.id
          and not exists (
            select 1 from public.vtg_message_hides h
            where h.message_id = m.id and h.user_id = (select auth.uid())
          )
        order by m.created_at desc limit 1
      ),
      'unread', (
        select count(*) from public.messages m
        where m.conversation_id = c.id
          and m.sender_id <> (select auth.uid())
          and m.deleted_at is null
          and not exists (
            select 1 from public.vtg_message_hides h
            where h.message_id = m.id and h.user_id = (select auth.uid())
          )
          and not exists (
            select 1 from public.vtg_message_receipts r
            where r.message_id = m.id and r.user_id = (select auth.uid()) and r.read_at is not null
          )
      ),
      'live_call', (
        select jsonb_build_object('id', k.id, 'kind', k.kind, 'started_by', k.started_by)
        from public.vtg_calls k
        where k.conversation_id = c.id and k.status = 'active'
        limit 1
      )
    ) as x
    from public.conversations c
    where private.vtg_is_conversation_member(c.id)
  ) t;
$$;
revoke all on function public.vtg_list_conversations() from public, anon;
grant execute on function public.vtg_list_conversations() to authenticated;
