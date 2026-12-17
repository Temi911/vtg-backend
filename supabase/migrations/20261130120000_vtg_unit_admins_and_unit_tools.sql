-- Admin hierarchy for the staff workspaces and per-unit work tools.
--   Major admin  = profiles.role = 'admin'        -> everything, appoints unit admins
--   Manager      = workforce role 'manager'       -> sees every unit (existing behaviour)
--   Unit admin   = workforce member with member_level = 'unit_admin' in a unit -> manages only that unit
--   Member       = everyone else in a unit        -> works on their own tasks

alter table public.vtg_workforce_members add column if not exists member_level text not null default 'member';
alter table public.vtg_workforce_invitations add column if not exists member_level text not null default 'member';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'vtg_workforce_members_level_check') then
    alter table public.vtg_workforce_members add constraint vtg_workforce_members_level_check check (member_level in ('member','unit_admin'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'vtg_workforce_invitations_level_check') then
    alter table public.vtg_workforce_invitations add constraint vtg_workforce_invitations_level_check check (member_level in ('member','unit_admin'));
  end if;
end $$;

-- Accepting an invitation now carries the level over.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.vtg_accept_workforce_invitation(uuid,uuid,text,text)'::regprocedure);
  n := replace(d,
    E'INSERT INTO public.vtg_workforce_members(user_id,workspace_role,status,invited_by)\n  VALUES (p_user_id,inv.workspace_role,''active'',inv.invited_by)\n  ON CONFLICT (user_id,workspace_role) DO UPDATE\n  SET status = ''active'', invited_by = excluded.invited_by, updated_at = now();',
    E'INSERT INTO public.vtg_workforce_members(user_id,workspace_role,status,invited_by,member_level)\n  VALUES (p_user_id,inv.workspace_role,''active'',inv.invited_by,inv.member_level)\n  ON CONFLICT (user_id,workspace_role) DO UPDATE\n  SET status = ''active'', invited_by = excluded.invited_by, member_level = excluded.member_level, updated_at = now();');
  if n = d then raise exception 'accept function pattern not found'; end if;
  execute n;
end $$;

-- Gate now also returns the units the caller administers.
drop function if exists private.vtg_wf_gate();
create function private.vtg_wf_gate(out o_uid uuid, out o_roles text[], out o_manager boolean, out o_admin boolean, out o_units text[])
 language plpgsql
 stable
 security definer
 set search_path to ''
as $$
declare all_units text[] := array['staff','manager','agent','logistics','compliance','support','finance','inspector','marketing'];
begin
  o_uid := auth.uid();
  if o_uid is null then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  o_admin := coalesce(private.vtg_is_admin(), false);
  select coalesce(array_agg(m.workspace_role), array[]::text[]),
         coalesce(array_agg(m.workspace_role) filter (where m.member_level = 'unit_admin'), array[]::text[])
    into o_roles, o_units
    from public.vtg_workforce_members m
   where m.user_id = o_uid and m.status = 'active';
  if not o_admin and coalesce(array_length(o_roles, 1), 0) = 0 then
    raise exception 'Active workforce access required' using errcode = '42501';
  end if;
  o_manager := o_admin or 'manager' = any(o_roles);
  if o_admin then o_roles := all_units; end if;
  if o_manager then o_units := all_units; end if;
end;
$$;
revoke all on function private.vtg_wf_gate() from public, anon, authenticated;

-- Overview now reports the caller's administration scope.
create or replace function public.vtg_wf_overview()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $$
declare g record; r jsonb;
begin
  select * into g from private.vtg_wf_gate();
  select jsonb_build_object(
    'roles', to_jsonb(g.o_roles),
    'admin_units', to_jsonb(g.o_units),
    'is_manager', g.o_manager,
    'is_major_admin', g.o_admin,
    'my_tasks', (select count(*) from public.vtg_workforce_tasks t where t.assigned_to = g.o_uid and t.status in ('open','in_progress','blocked')),
    'approvals', (select count(*) from public.vtg_workforce_handoffs h where h.status = 'pending' and h.to_workspace_role = any(g.o_roles) and (h.initiated_by <> g.o_uid or h.to_workspace_role = any(g.o_units))),
    'handoffs', (select count(*) from public.vtg_workforce_handoffs h where h.status = 'pending' and (h.initiated_by = g.o_uid or h.to_workspace_role = any(g.o_roles))),
    'overdue', (select count(*) from public.vtg_workforce_tasks t where t.due_at < now() and t.status in ('open','in_progress','blocked') and private.vtg_wf_task_visible(t, g.o_uid, g.o_roles, g.o_manager)),
    'unit_open', (select count(*) from public.vtg_workforce_tasks t where t.workspace_role = any(g.o_units) and t.status in ('open','in_progress','blocked')),
    'unit_unassigned', (select count(*) from public.vtg_workforce_tasks t where t.workspace_role = any(g.o_units) and t.assigned_to is null and t.status in ('open','in_progress','blocked'))
  ) into r;
  return r;
end;
$$;

-- Task list: can_update / can_manage follow unit administration.
create or replace function public.vtg_wf_tasks(p_scope text default 'mine', p_search text default null, p_status text default null, p_kind text default 'all', p_limit integer default 60)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $$
declare g record; q text := lower(btrim(coalesce(p_search, ''))); res jsonb;
begin
  select * into g from private.vtg_wf_gate();
  select coalesce(jsonb_agg(x.j order by (x.j->>'status' in ('completed','cancelled')), x.sort_ts), '[]'::jsonb) into res from (
    select jsonb_build_object(
             'id', t.id, 'reference', t.reference, 'title', t.title, 'description', t.description,
             'status', t.status, 'priority', t.priority, 'workspace_role', t.workspace_role,
             'due_at', t.due_at, 'created_at', t.created_at, 'completed_at', t.completed_at,
             'entity_type', t.entity_type, 'entity_id', t.entity_id,
             'assigned_to', t.assigned_to, 'assigned_name', ap.full_name,
             'created_by_name', cp.full_name, 'mine', t.assigned_to = g.o_uid,
             'can_manage', t.workspace_role = any(g.o_units),
             'can_update', (t.workspace_role = any(g.o_units) or t.assigned_to = g.o_uid or (t.assigned_to is null and t.workspace_role = any(g.o_roles)))
           ) as j,
           coalesce(t.due_at, t.created_at + interval '100 years') as sort_ts
      from public.vtg_workforce_tasks t
      left join public.profiles ap on ap.id = t.assigned_to
      left join public.profiles cp on cp.id = t.created_by
     where private.vtg_wf_task_visible(t, g.o_uid, g.o_roles, g.o_manager)
       and (case p_scope when 'team' then true when 'unit' then t.workspace_role = any(g.o_units) else t.assigned_to = g.o_uid end)
       and (p_status is null or p_status = '' or p_status = 'all' or t.status = p_status)
       and (q = '' or position(q in lower(t.title)) > 0 or position(q in lower(t.reference)) > 0 or position(q in lower(t.description)) > 0)
       and (case p_kind
              when 'trade' then t.entity_type in ('buyer_request','supplier_quote','trade_order','shipment','inspection_request','payment_record')
              when 'verification' then t.entity_type in ('verification_document','product')
              when 'support' then t.entity_type = 'support_case'
              else true end)
     order by (t.status in ('completed','cancelled')), coalesce(t.due_at, t.created_at + interval '100 years'), t.created_at desc
     limit least(greatest(coalesce(p_limit, 60), 1), 200)
  ) x;
  return res;
end;
$$;

create or replace function public.vtg_wf_task_create(p_title text, p_description text default '', p_priority text default 'normal', p_due_at timestamptz default null, p_workspace_role text default null, p_assigned_to uuid default null, p_entity_type text default null, p_entity_id uuid default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $$
declare g record; v_role text; v_title text := btrim(coalesce(p_title, '')); v_id uuid; v_ref text;
begin
  select * into g from private.vtg_wf_gate();
  if char_length(v_title) < 3 or char_length(v_title) > 180 then
    raise exception 'The task title must be 3 to 180 characters' using errcode = '22023';
  end if;
  if char_length(coalesce(p_description, '')) > 4000 then
    raise exception 'The description is too long' using errcode = '22023';
  end if;
  if coalesce(p_priority, 'normal') not in ('low','normal','high','urgent') then
    raise exception 'Invalid priority' using errcode = '22023';
  end if;
  v_role := coalesce(nullif(p_workspace_role, ''), case when 'staff' = any(g.o_roles) then 'staff' else g.o_roles[1] end);
  if not (v_role = any(g.o_roles)) then
    raise exception 'You can only create tasks for your own workspace' using errcode = '42501';
  end if;
  if p_assigned_to is not null and p_assigned_to <> g.o_uid then
    if not (v_role = any(g.o_units)) then
      raise exception 'Only a unit administrator can assign a task to someone else' using errcode = '42501';
    end if;
    if not exists (select 1 from public.vtg_workforce_members m where m.user_id = p_assigned_to and m.status = 'active' and (m.workspace_role = v_role or g.o_manager))
       and not exists (select 1 from public.profiles p where p.id = p_assigned_to and p.role = 'admin' and p.is_active) then
      raise exception 'That person is not an active member of this unit' using errcode = '22023';
    end if;
  end if;
  v_ref := 'WF-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));
  insert into public.vtg_workforce_tasks (reference, workspace_role, title, description, status, priority, created_by, assigned_to, due_at, entity_type, entity_id)
  values (v_ref, v_role, v_title, coalesce(p_description, ''), 'open', coalesce(p_priority, 'normal'), g.o_uid, p_assigned_to, p_due_at, nullif(p_entity_type, ''), p_entity_id)
  returning id into v_id;
  insert into public.vtg_workforce_activity (actor_id, task_id, event_type, details)
  values (g.o_uid, v_id, 'task_created', jsonb_build_object('reference', v_ref, 'title', v_title, 'workspace_role', v_role));
  return jsonb_build_object('id', v_id, 'reference', v_ref);
end;
$$;

create or replace function public.vtg_wf_task_set_status(p_task_id uuid, p_status text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $$
declare g record; t public.vtg_workforce_tasks;
begin
  select * into g from private.vtg_wf_gate();
  if p_status not in ('open','in_progress','blocked','completed','cancelled') then
    raise exception 'Invalid status' using errcode = '22023';
  end if;
  select * into t from public.vtg_workforce_tasks where id = p_task_id for update;
  if not found or not private.vtg_wf_task_visible(t, g.o_uid, g.o_roles, g.o_manager) then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;
  if not (t.workspace_role = any(g.o_units) or t.assigned_to = g.o_uid) then
    raise exception 'Only the assigned person or a unit administrator can change this task' using errcode = '42501';
  end if;
  if p_status = 'cancelled' and not (t.workspace_role = any(g.o_units)) then
    raise exception 'Only a unit administrator can cancel a task' using errcode = '42501';
  end if;
  update public.vtg_workforce_tasks
     set status = p_status, completed_at = case when p_status = 'completed' then now() else null end
   where id = p_task_id;
  insert into public.vtg_workforce_activity (actor_id, task_id, event_type, details)
  values (g.o_uid, p_task_id, case when p_status = 'completed' then 'task_completed' else 'task_updated' end,
          jsonb_build_object('reference', t.reference, 'from', t.status, 'to', p_status));
  return jsonb_build_object('id', p_task_id, 'status', p_status);
end;
$$;

-- Unit admin assigns or reassigns a task inside their unit
create or replace function public.vtg_wf_task_assign(p_task_id uuid, p_user_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $$
declare g record; t public.vtg_workforce_tasks;
begin
  select * into g from private.vtg_wf_gate();
  select * into t from public.vtg_workforce_tasks where id = p_task_id for update;
  if not found or not (t.workspace_role = any(g.o_units)) then
    raise exception 'You can only assign tasks in a unit you administer' using errcode = '42501';
  end if;
  if t.status in ('completed','cancelled') then
    raise exception 'A finished task cannot be reassigned' using errcode = '22023';
  end if;
  if p_user_id is not null and not exists (select 1 from public.vtg_workforce_members m where m.user_id = p_user_id and m.status = 'active' and m.workspace_role = t.workspace_role)
     and not exists (select 1 from public.profiles p where p.id = p_user_id and p.role = 'admin' and p.is_active) then
    raise exception 'That person is not an active member of this unit' using errcode = '22023';
  end if;
  update public.vtg_workforce_tasks set assigned_to = p_user_id where id = p_task_id;
  insert into public.vtg_workforce_activity (actor_id, task_id, event_type, details)
  values (g.o_uid, p_task_id, 'task_updated', jsonb_build_object('reference', t.reference, 'assigned_to', p_user_id));
  return jsonb_build_object('id', p_task_id, 'assigned_to', p_user_id);
end;
$$;

create or replace function public.vtg_wf_handoff_create(p_task_id uuid, p_to_role text, p_note text default '')
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $$
declare g record; t public.vtg_workforce_tasks; v_id uuid;
begin
  select * into g from private.vtg_wf_gate();
  if p_to_role not in ('staff','manager','agent','logistics','compliance','support','finance','inspector','marketing') then
    raise exception 'Invalid receiving team' using errcode = '22023';
  end if;
  if char_length(coalesce(p_note, '')) > 2000 then
    raise exception 'The note is too long' using errcode = '22023';
  end if;
  select * into t from public.vtg_workforce_tasks where id = p_task_id for update;
  if not found or not private.vtg_wf_task_visible(t, g.o_uid, g.o_roles, g.o_manager) then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;
  if not (t.workspace_role = any(g.o_units) or t.assigned_to = g.o_uid) then
    raise exception 'Only the assigned person or a unit administrator can hand this task over' using errcode = '42501';
  end if;
  if t.status in ('completed','cancelled') then
    raise exception 'A finished task cannot be handed over' using errcode = '22023';
  end if;
  if t.workspace_role = p_to_role then
    raise exception 'The task already belongs to that team' using errcode = '22023';
  end if;
  if exists (select 1 from public.vtg_workforce_handoffs h where h.task_id = p_task_id and h.status = 'pending') then
    raise exception 'This task already has a pending handoff' using errcode = '22023';
  end if;
  insert into public.vtg_workforce_handoffs (task_id, from_workspace_role, to_workspace_role, initiated_by, note)
  values (p_task_id, t.workspace_role, p_to_role, g.o_uid, coalesce(p_note, ''))
  returning id into v_id;
  insert into public.vtg_workforce_activity (actor_id, task_id, handoff_id, event_type, details)
  values (g.o_uid, p_task_id, v_id, 'handoff_created', jsonb_build_object('reference', t.reference, 'from', t.workspace_role, 'to', p_to_role));
  return jsonb_build_object('id', v_id);
end;
$$;

create or replace function public.vtg_wf_handoffs(p_limit integer default 60)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $$
declare g record; res jsonb;
begin
  select * into g from private.vtg_wf_gate();
  select coalesce(jsonb_agg(x.j order by x.ts desc), '[]'::jsonb) into res from (
    select jsonb_build_object(
             'id', h.id, 'task_id', h.task_id, 'reference', t.reference, 'title', t.title,
             'from_workspace_role', h.from_workspace_role, 'to_workspace_role', h.to_workspace_role,
             'status', h.status, 'note', h.note, 'created_at', h.created_at, 'decided_at', h.decided_at,
             'initiated_by_name', ip.full_name, 'accepted_by_name', ac.full_name,
             'direction', case when h.initiated_by = g.o_uid then 'outgoing' else 'incoming' end,
             'can_decide', (h.status = 'pending' and h.to_workspace_role = any(g.o_roles) and (h.initiated_by <> g.o_uid or h.to_workspace_role = any(g.o_units))),
             'can_cancel', (h.status = 'pending' and (h.initiated_by = g.o_uid or h.from_workspace_role = any(g.o_units)))
           ) as j, h.created_at as ts
      from public.vtg_workforce_handoffs h
      join public.vtg_workforce_tasks t on t.id = h.task_id
      left join public.profiles ip on ip.id = h.initiated_by
      left join public.profiles ac on ac.id = h.accepted_by
     where g.o_manager or h.initiated_by = g.o_uid or h.to_workspace_role = any(g.o_roles) or h.from_workspace_role = any(g.o_roles)
     order by h.created_at desc
     limit least(greatest(coalesce(p_limit, 60), 1), 200)
  ) x;
  return res;
end;
$$;

create or replace function public.vtg_wf_handoff_decide(p_handoff_id uuid, p_decision text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $$
declare g record; h public.vtg_workforce_handoffs; t public.vtg_workforce_tasks;
begin
  select * into g from private.vtg_wf_gate();
  if p_decision not in ('accepted','rejected','cancelled') then
    raise exception 'Invalid decision' using errcode = '22023';
  end if;
  select * into h from public.vtg_workforce_handoffs where id = p_handoff_id for update;
  if not found then raise exception 'Handoff not found' using errcode = 'P0002'; end if;
  if h.status <> 'pending' then raise exception 'This handoff has already been decided' using errcode = '22023'; end if;
  select * into t from public.vtg_workforce_tasks where id = h.task_id for update;
  if p_decision = 'cancelled' then
    if not (h.initiated_by = g.o_uid or h.from_workspace_role = any(g.o_units)) then
      raise exception 'Only the sender or the sending unit administrator can cancel a handoff' using errcode = '42501';
    end if;
  else
    if not (h.to_workspace_role = any(g.o_roles)) then
      raise exception 'Only the receiving team can decide this handoff' using errcode = '42501';
    end if;
    if h.initiated_by = g.o_uid and not (h.to_workspace_role = any(g.o_units)) then
      raise exception 'You cannot approve your own handoff' using errcode = '42501';
    end if;
  end if;
  update public.vtg_workforce_handoffs
     set status = p_decision, decided_at = now(), accepted_by = case when p_decision = 'accepted' then g.o_uid else null end
   where id = p_handoff_id;
  if p_decision = 'accepted' then
    update public.vtg_workforce_tasks set workspace_role = h.to_workspace_role, assigned_to = g.o_uid, status = 'in_progress' where id = h.task_id;
  end if;
  insert into public.vtg_workforce_activity (actor_id, task_id, handoff_id, event_type, details)
  values (g.o_uid, h.task_id, h.id,
          case p_decision when 'accepted' then 'handoff_accepted' else 'handoff_rejected' end,
          jsonb_build_object('reference', t.reference, 'decision', p_decision, 'to', h.to_workspace_role));
  return jsonb_build_object('id', h.id, 'status', p_decision);
end;
$$;

-- Support cases: the support unit, and any unit administrator of support (managers/admins included via o_units)
create or replace function public.vtg_wf_team()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $$
declare g record; res jsonb;
begin
  select * into g from private.vtg_wf_gate();
  select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(p.full_name, p.email), 'workspace_role', m.workspace_role, 'member_level', m.member_level) order by p.full_name), '[]'::jsonb)
    into res
    from public.vtg_workforce_members m join public.profiles p on p.id = m.user_id
   where m.status = 'active' and m.workspace_role = any(g.o_units);
  return res;
end;
$$;

-- Everyone in the units I administer, with workload
create or replace function public.vtg_wf_unit_members()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $$
declare g record; res jsonb;
begin
  select * into g from private.vtg_wf_gate();
  if coalesce(array_length(g.o_units, 1), 0) = 0 then
    raise exception 'Unit administrator access required' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(x.j order by x.ord), '[]'::jsonb) into res from (
    select jsonb_build_object(
             'user_id', m.user_id, 'name', coalesce(p.full_name, p.email), 'email', p.email,
             'workspace_role', m.workspace_role, 'member_level', m.member_level, 'status', m.status,
             'open_tasks', (select count(*) from public.vtg_workforce_tasks t where t.assigned_to = m.user_id and t.status in ('open','in_progress','blocked')),
             'overdue_tasks', (select count(*) from public.vtg_workforce_tasks t where t.assigned_to = m.user_id and t.status in ('open','in_progress','blocked') and t.due_at < now()),
             'can_change', (m.user_id <> g.o_uid and (g.o_manager or m.member_level <> 'unit_admin'))
           ) as j, m.workspace_role || coalesce(p.full_name, p.email, '') as ord
      from public.vtg_workforce_members m join public.profiles p on p.id = m.user_id
     where m.workspace_role = any(g.o_units) and m.status in ('active','suspended')
  ) x;
  return res;
end;
$$;

-- Suspend or reactivate someone in a unit I administer
create or replace function public.vtg_wf_set_member_status(p_user_id uuid, p_workspace_role text, p_status text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $$
declare g record; m public.vtg_workforce_members; v_active boolean;
begin
  select * into g from private.vtg_wf_gate();
  if p_status not in ('active','suspended') then raise exception 'Invalid status' using errcode = '22023'; end if;
  if p_user_id = g.o_uid then raise exception 'You cannot change your own access' using errcode = '42501'; end if;
  if not (p_workspace_role = any(g.o_units)) then raise exception 'You can only manage a unit you administer' using errcode = '42501'; end if;
  select * into m from public.vtg_workforce_members where user_id = p_user_id and workspace_role = p_workspace_role for update;
  if not found or m.status not in ('active','suspended') then raise exception 'Team member not found' using errcode = 'P0002'; end if;
  if m.member_level = 'unit_admin' and not g.o_manager then
    raise exception 'Only a major administrator can change another unit administrator' using errcode = '42501';
  end if;
  update public.vtg_workforce_members set status = p_status, updated_at = now() where id = m.id;
  select exists (select 1 from public.vtg_workforce_members x where x.user_id = p_user_id and x.status = 'active') into v_active;
  update public.profiles set is_active = v_active, updated_at = now() where id = p_user_id and role <> 'admin';
  insert into public.audit_events (actor_id, event_type, entity_type, entity_id, details)
  values (g.o_uid, 'workforce_access_' || p_status, 'workforce_member', m.id, jsonb_build_object('user_id', p_user_id, 'workspace_role', p_workspace_role, 'account_active', v_active));
  return jsonb_build_object('user_id', p_user_id, 'status', p_status);
end;
$$;

-- Major administrator appoints or removes a unit administrator
create or replace function public.vtg_wf_set_member_level(p_user_id uuid, p_workspace_role text, p_level text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $$
declare m public.vtg_workforce_members; v_id uuid := auth.uid();
begin
  if v_id is null or not coalesce(private.vtg_is_admin(), false) then
    raise exception 'Only a major administrator can appoint unit administrators' using errcode = '42501';
  end if;
  if p_level not in ('member','unit_admin') then raise exception 'Invalid level' using errcode = '22023'; end if;
  select * into m from public.vtg_workforce_members where user_id = p_user_id and workspace_role = p_workspace_role and status = 'active' for update;
  if not found then raise exception 'Active team member not found' using errcode = 'P0002'; end if;
  update public.vtg_workforce_members set member_level = p_level, updated_at = now() where id = m.id;
  insert into public.audit_events (actor_id, event_type, entity_type, entity_id, details)
  values (v_id, 'workforce_level_' || p_level, 'workforce_member', m.id, jsonb_build_object('user_id', p_user_id, 'workspace_role', p_workspace_role));
  return jsonb_build_object('user_id', p_user_id, 'workspace_role', p_workspace_role, 'member_level', p_level);
end;
$$;

-- ---------- Unit work tools (read-only operational views, no personal identities) ----------
create or replace function public.vtg_wf_unit_orders(p_limit integer default 80)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $$
declare g record; res jsonb;
begin
  select * into g from private.vtg_wf_gate();
  if not ('logistics' = any(g.o_roles)) then raise exception 'Logistics access required' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(x.j order by x.ts desc), '[]'::jsonb) into res from (
    select jsonb_build_object(
             'id', o.id, 'reference', o.reference, 'status', o.status, 'incoterm', o.incoterm,
             'origin_port', o.origin_port, 'destination_port', o.destination_port, 'quantity', o.quantity,
             'updated_at', o.updated_at, 'created_at', o.created_at,
             'last_event', (select e.event_label from public.shipment_tracking_events e where e.trade_order_id = o.id order by e.event_time desc nulls last limit 1),
             'last_event_at', (select e.event_time from public.shipment_tracking_events e where e.trade_order_id = o.id order by e.event_time desc nulls last limit 1),
             'tracking_refs', (select count(*) from public.shipment_tracking_references r where r.trade_order_id = o.id)
           ) as j, o.updated_at as ts
      from public.trade_orders o
     order by o.updated_at desc
     limit least(greatest(coalesce(p_limit, 80), 1), 200)
  ) x;
  return res;
end;
$$;

create or replace function public.vtg_wf_unit_inspections(p_limit integer default 80)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $$
declare g record; res jsonb;
begin
  select * into g from private.vtg_wf_gate();
  if not ('inspector' = any(g.o_roles)) then raise exception 'Inspection access required' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(x.j order by x.ts desc), '[]'::jsonb) into res from (
    select jsonb_build_object(
             'id', i.id, 'reference', i.reference, 'inspection_type', i.inspection_type, 'status', i.status,
             'product_name', i.product_name, 'category', i.category, 'country', i.country, 'city', i.city,
             'requested_date', i.requested_date, 'service_level', i.service_level, 'payment_status', i.payment_status,
             'assigned', i.inspector_id is not null, 'completed_at', i.completed_at, 'created_at', i.created_at
           ) as j, i.created_at as ts
      from public.vtg_inspection_requests i
     order by i.created_at desc
     limit least(greatest(coalesce(p_limit, 80), 1), 200)
  ) x;
  return res;
end;
$$;

create or replace function public.vtg_wf_unit_payments(p_limit integer default 80)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $$
declare g record; res jsonb;
begin
  select * into g from private.vtg_wf_gate();
  if not ('finance' = any(g.o_roles)) then raise exception 'Finance access required' using errcode = '42501'; end if;
  select jsonb_build_object(
    'inspection_payments', coalesce((select jsonb_agg(x.j order by x.ts desc) from (
        select jsonb_build_object('id', p.id, 'provider', p.provider, 'reference', p.provider_reference, 'status', p.status, 'amount_usd', p.amount_usd,
                                  'amount_ngn', p.amount_ngn, 'currency', p.currency, 'paid_at', p.paid_at, 'created_at', p.created_at) as j, p.created_at as ts
          from public.vtg_inspection_payments p order by p.created_at desc
         limit least(greatest(coalesce(p_limit, 80), 1), 200)) x), '[]'::jsonb),
    'payment_intents', coalesce((select jsonb_agg(y.j order by y.ts desc) from (
        select jsonb_build_object('id', i.id, 'purpose', i.purpose, 'status', i.status, 'amount', i.amount, 'currency', i.currency, 'provider', i.provider, 'created_at', i.created_at) as j, i.created_at as ts
          from public.vtg_payment_intents i order by i.created_at desc
         limit least(greatest(coalesce(p_limit, 80), 1), 200)) y), '[]'::jsonb)
  ) into res;
  return res;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'vtg_wf_overview()', 'vtg_wf_tasks(text,text,text,text,integer)',
    'vtg_wf_task_create(text,text,text,timestamptz,text,uuid,text,uuid)', 'vtg_wf_task_set_status(uuid,text)',
    'vtg_wf_task_assign(uuid,uuid)', 'vtg_wf_handoff_create(uuid,text,text)', 'vtg_wf_handoffs(integer)',
    'vtg_wf_handoff_decide(uuid,text)', 'vtg_wf_team()', 'vtg_wf_unit_members()',
    'vtg_wf_set_member_status(uuid,text,text)', 'vtg_wf_set_member_level(uuid,text,text)',
    'vtg_wf_unit_orders(integer)', 'vtg_wf_unit_inspections(integer)', 'vtg_wf_unit_payments(integer)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
