-- Staff (workforce) dashboard data layer.
-- Tables already exist with RLS on and no direct policies, so every read/write goes through these
-- SECURITY DEFINER functions. Each one checks the caller is signed in and is an ACTIVE workforce member
-- (or an admin) before touching anything, and records an append-only activity event for changes.

create or replace function private.vtg_wf_gate(out o_uid uuid, out o_roles text[], out o_manager boolean, out o_admin boolean)
 language plpgsql
 stable
 security definer
 set search_path to ''
as $$
begin
  o_uid := auth.uid();
  if o_uid is null then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  o_admin := coalesce(private.vtg_is_admin(), false);
  select coalesce(array_agg(m.workspace_role), array[]::text[]) into o_roles
    from public.vtg_workforce_members m
   where m.user_id = o_uid and m.status = 'active';
  if not o_admin and coalesce(array_length(o_roles, 1), 0) = 0 then
    raise exception 'Active workforce access required' using errcode = '42501';
  end if;
  o_manager := o_admin or 'manager' = any(o_roles);
  if o_admin then
    o_roles := array['staff','manager','agent','logistics','compliance','support','finance','inspector','marketing'];
  end if;
end;
$$;
revoke all on function private.vtg_wf_gate() from public, anon, authenticated;

create or replace function private.vtg_wf_task_visible(t public.vtg_workforce_tasks, p_uid uuid, p_roles text[], p_manager boolean)
 returns boolean
 language sql
 immutable
 set search_path to ''
as $$
  select p_manager or t.assigned_to = p_uid or t.created_by = p_uid or t.workspace_role = any(p_roles);
$$;
revoke all on function private.vtg_wf_task_visible(public.vtg_workforce_tasks, uuid, text[], boolean) from public, anon, authenticated;

-- 1. Summary counts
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
    'is_manager', g.o_manager,
    'my_tasks', (select count(*) from public.vtg_workforce_tasks t where t.assigned_to = g.o_uid and t.status in ('open','in_progress','blocked')),
    'approvals', (select count(*) from public.vtg_workforce_handoffs h where h.status = 'pending' and h.to_workspace_role = any(g.o_roles) and (h.initiated_by <> g.o_uid or g.o_manager)),
    'handoffs', (select count(*) from public.vtg_workforce_handoffs h where h.status = 'pending' and (h.initiated_by = g.o_uid or h.to_workspace_role = any(g.o_roles))),
    'overdue', (select count(*) from public.vtg_workforce_tasks t where t.due_at < now() and t.status in ('open','in_progress','blocked') and private.vtg_wf_task_visible(t, g.o_uid, g.o_roles, g.o_manager))
  ) into r;
  return r;
end;
$$;

-- 2. Task list. scope: mine | team. kind: all | trade | verification | support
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
             'can_update', (g.o_manager or t.assigned_to = g.o_uid or (t.assigned_to is null and t.workspace_role = any(g.o_roles)))
           ) as j,
           coalesce(t.due_at, t.created_at + interval '100 years') as sort_ts
      from public.vtg_workforce_tasks t
      left join public.profiles ap on ap.id = t.assigned_to
      left join public.profiles cp on cp.id = t.created_by
     where private.vtg_wf_task_visible(t, g.o_uid, g.o_roles, g.o_manager)
       and (case when p_scope = 'team' then true else t.assigned_to = g.o_uid end)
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

-- 3. Create a task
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
    if not g.o_manager then
      raise exception 'Only a manager can assign a task to someone else' using errcode = '42501';
    end if;
    if not exists (select 1 from public.vtg_workforce_members m where m.user_id = p_assigned_to and m.status = 'active')
       and not exists (select 1 from public.profiles p where p.id = p_assigned_to and p.role = 'admin' and p.is_active) then
      raise exception 'That person is not an active team member' using errcode = '22023';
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

-- 4. Change a task's status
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
  if not (g.o_manager or t.assigned_to = g.o_uid) then
    raise exception 'Only the assigned person or a manager can change this task' using errcode = '42501';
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

-- 5. Take an unassigned task in my workspace
create or replace function public.vtg_wf_task_claim(p_task_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $$
declare g record; t public.vtg_workforce_tasks;
begin
  select * into g from private.vtg_wf_gate();
  select * into t from public.vtg_workforce_tasks where id = p_task_id for update;
  if not found or t.assigned_to is not null or not (t.workspace_role = any(g.o_roles)) or t.status in ('completed','cancelled') then
    raise exception 'This task cannot be taken' using errcode = '42501';
  end if;
  update public.vtg_workforce_tasks set assigned_to = g.o_uid, status = case when status = 'open' then 'in_progress' else status end where id = p_task_id;
  insert into public.vtg_workforce_activity (actor_id, task_id, event_type, details)
  values (g.o_uid, p_task_id, 'task_updated', jsonb_build_object('reference', t.reference, 'claimed', true));
  return jsonb_build_object('id', p_task_id);
end;
$$;

-- 6. Hand a task to another workspace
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
  if not (g.o_manager or t.assigned_to = g.o_uid) then
    raise exception 'Only the assigned person or a manager can hand this task over' using errcode = '42501';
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

-- 7. Handoffs involving me (incoming to my teams, outgoing from me)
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
             'can_decide', (h.status = 'pending' and h.to_workspace_role = any(g.o_roles) and (h.initiated_by <> g.o_uid or g.o_manager)),
             'can_cancel', (h.status = 'pending' and (h.initiated_by = g.o_uid or g.o_manager))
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

-- 8. Accept / reject / cancel a handoff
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
    if not (h.initiated_by = g.o_uid or g.o_manager) then
      raise exception 'Only the sender or a manager can cancel a handoff' using errcode = '42501';
    end if;
  else
    if not (h.to_workspace_role = any(g.o_roles)) then
      raise exception 'Only the receiving team can decide this handoff' using errcode = '42501';
    end if;
    if h.initiated_by = g.o_uid and not g.o_manager then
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

-- 9. Activity history
create or replace function public.vtg_wf_activity(p_limit integer default 80)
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
             'id', a.id, 'event_type', a.event_type, 'details', a.details, 'created_at', a.created_at,
             'actor_name', coalesce(p.full_name, p.email, 'Team member'),
             'reference', t.reference, 'title', t.title
           ) as j, a.created_at as ts
      from public.vtg_workforce_activity a
      left join public.vtg_workforce_tasks t on t.id = a.task_id
      left join public.profiles p on p.id = a.actor_id
     where g.o_manager or a.actor_id = g.o_uid or (t.id is not null and private.vtg_wf_task_visible(t, g.o_uid, g.o_roles, g.o_manager))
     order by a.created_at desc
     limit least(greatest(coalesce(p_limit, 80), 1), 300)
  ) x;
  return res;
end;
$$;

-- 10. Support cases (support team, managers, admins only; contains customer contact details)
create or replace function public.vtg_wf_support_list(p_status text default null, p_limit integer default 60)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $$
declare g record; res jsonb;
begin
  select * into g from private.vtg_wf_gate();
  if not (g.o_manager or 'support' = any(g.o_roles)) then
    raise exception 'Support access required' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(x.j order by x.ts desc), '[]'::jsonb) into res from (
    select jsonb_build_object('id', s.id, 'account_role', s.account_role, 'contact_email', s.contact_email, 'issue', s.issue,
                              'description', s.description, 'status', s.status, 'created_at', s.created_at, 'updated_at', s.updated_at) as j,
           s.created_at as ts
      from public.vtg_account_support_requests s
     where p_status is null or p_status in ('', 'all') or s.status = p_status
     order by s.created_at desc
     limit least(greatest(coalesce(p_limit, 60), 1), 200)
  ) x;
  return res;
end;
$$;

create or replace function public.vtg_wf_support_set_status(p_id uuid, p_status text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $$
declare g record; n integer;
begin
  select * into g from private.vtg_wf_gate();
  if not (g.o_manager or 'support' = any(g.o_roles)) then
    raise exception 'Support access required' using errcode = '42501';
  end if;
  if p_status not in ('open','in_review','resolved','closed') then
    raise exception 'Invalid status' using errcode = '22023';
  end if;
  update public.vtg_account_support_requests set status = p_status, updated_at = now() where id = p_id;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Support request not found' using errcode = 'P0002'; end if;
  return jsonb_build_object('id', p_id, 'status', p_status);
end;
$$;

-- Team members a manager can assign work to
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
  if not g.o_manager then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(p.full_name, p.email), 'workspace_role', m.workspace_role) order by p.full_name), '[]'::jsonb)
    into res
    from public.vtg_workforce_members m join public.profiles p on p.id = m.user_id
   where m.status = 'active';
  return res;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'vtg_wf_overview()', 'vtg_wf_tasks(text,text,text,text,integer)',
    'vtg_wf_task_create(text,text,text,timestamptz,text,uuid,text,uuid)', 'vtg_wf_task_set_status(uuid,text)',
    'vtg_wf_task_claim(uuid)', 'vtg_wf_handoff_create(uuid,text,text)', 'vtg_wf_handoffs(integer)',
    'vtg_wf_handoff_decide(uuid,text)', 'vtg_wf_activity(integer)', 'vtg_wf_support_list(text,integer)',
    'vtg_wf_support_set_status(uuid,text)', 'vtg_wf_team()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
