/* VTG staff dashboard: live tasks, handoffs, approvals, support cases and activity.
 * Everything is read and written through role-checked database functions (vtg_wf_*). Nothing is kept in the browser
 * as an official record, and no key other than the public publishable one is used here. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ROLES = { staff: 'Staff & Operations', manager: 'Management', agent: 'Trade Agent', logistics: 'Logistics & Clearing', compliance: 'Verification & Compliance', support: 'Customer Support', finance: 'Finance & Commissions', inspector: 'Inspection & Quality', marketing: 'Marketing & Catalogue' };
  var STATUS = { open: 'Open', in_progress: 'In progress', blocked: 'Blocked', completed: 'Completed', cancelled: 'Cancelled' };
  var FILTER = { all: 'all', open: 'open', progress: 'in_progress', blocked: 'blocked', done: 'completed' };
  var ACTIVITY = { task_created: 'created a task', task_updated: 'updated a task', task_completed: 'completed a task', handoff_created: 'handed a task over', handoff_accepted: 'accepted a handoff', handoff_rejected: 'declined a handoff' };
  var SUPPORT = { open: 'Open', in_review: 'In review', resolved: 'Resolved', closed: 'Closed' };
  var UNIT_PAGE = (new URLSearchParams(location.search).get('workspace') || 'staff').toLowerCase();
  if (!ROLES[UNIT_PAGE]) UNIT_PAGE = 'staff';
  var ICON = { overview: '▦', tasks: '☷', unit: '☰', team: '👥', handoffs: '⇄', approvals: '✓', reports: '▤', orders: '▰', inspections: '◇', payments: '$', support: '◎', trade: '⌁', verification: '◇' };
  var LABEL = { overview: 'Overview', tasks: 'My tasks', unit: 'Unit tasks', team: 'My team', handoffs: 'Handoffs', approvals: 'Approvals', reports: 'Activity', orders: 'Orders & shipments', inspections: 'Inspections', payments: 'Payments', support: 'Support cases', trade: 'Trade tasks', verification: 'Verification tasks' };
  var UNIT_INFO = {
    staff: ['Your daily task queue, handoffs and activity for general operations.', ['overview', 'tasks', 'handoffs', 'approvals', 'reports']],
    manager: ['Oversee every unit: assign work, watch workload and manage your teams.', ['overview', 'unit', 'team', 'approvals', 'handoffs', 'reports']],
    agent: ['Trade agent work: your cases, trade tasks and handoffs.', ['overview', 'tasks', 'trade', 'handoffs', 'approvals', 'reports']],
    logistics: ['Orders and shipment progress, with your own logistics task queue.', ['overview', 'orders', 'tasks', 'handoffs', 'approvals', 'reports']],
    compliance: ['Verification and compliance work, with your own review task queue.', ['overview', 'verification', 'tasks', 'handoffs', 'approvals', 'reports']],
    support: ['Customer help requests and your support task queue.', ['overview', 'support', 'tasks', 'handoffs', 'approvals', 'reports']],
    finance: ['Payments and commissions, with your own finance task queue.', ['overview', 'payments', 'tasks', 'handoffs', 'approvals', 'reports']],
    inspector: ['Inspection requests and your inspection task queue.', ['overview', 'inspections', 'tasks', 'handoffs', 'approvals', 'reports']],
    marketing: ['Catalogue and marketing work, with your own task queue.', ['overview', 'tasks', 'handoffs', 'approvals', 'reports']]
  };
  var view = 'overview', auth = null, ctx = { roles: [], manager: false, adminUnits: [], major: false }, team = [], unitMembers = [], busy = false;
  function lead() { return ctx.major || ctx.manager || ctx.adminUnits.indexOf(UNIT_PAGE) > -1; }
  function navItems() { var n = UNIT_INFO[UNIT_PAGE][1].slice(); if (UNIT_PAGE !== 'manager' && lead()) n.splice(n.indexOf('tasks') + 1, 0, 'unit', 'team'); return n; }
  function viewTitle(k) { return k === 'overview' ? ROLES[UNIT_PAGE] : (k === 'tasks' && lead() ? 'My tasks' : LABEL[k]); }

  function toast(msg) { var t = $('toast'); if (!t) return; t.textContent = msg; t.classList.add('show'); setTimeout(function () { t.classList.remove('show'); }, 3600); }
  function when(v) { if (!v) return '—'; var d = new Date(v); return isNaN(d) ? '—' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  function dateOnly(v) { if (!v) return 'No due date'; var d = new Date(v); return isNaN(d) ? '—' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
  function friendly(e) { var m = String((e && e.message) || e || ''); return m && m.length < 160 ? m : 'That could not be completed. Please try again.'; }

  function css() {
    if ($('vtg-wf-css')) return;
    var s = document.createElement('style'); s.id = 'vtg-wf-css';
    s.textContent = [
      '.wfBar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:10px}',
      '.wfBtn{border:1px solid var(--line);background:var(--panel);color:var(--ink);border-radius:9px;padding:7px 11px;font-weight:700;cursor:pointer;font-size:12px}',
      '.wfBtn:hover{border-color:var(--red)}.wfBtn.primary{background:#1558D6;border-color:#1558D6;color:#fff}.wfBtn.primary:hover{background:#0F46AE}',
      '.wfBtn[disabled]{opacity:.55;cursor:not-allowed}',
      '.wfForm{display:grid;gap:8px;border:1px solid var(--line);border-radius:11px;padding:13px;margin-bottom:11px;background:var(--panel)}',
      '.wfForm label{display:grid;gap:4px;font-weight:700;font-size:12px;color:var(--ink)}',
      '.wfForm input,.wfForm select,.wfForm textarea{border:1px solid var(--line);border-radius:8px;padding:8px;background:var(--panel);color:var(--ink);font:inherit}',
      '.wfForm[hidden]{display:none}',
      '.wfRow2{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}',
      '.wfTask{display:grid;gap:7px}.wfTop{display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:flex-start}',
      '.wfTitle{font-weight:800;color:var(--ink)}.wfMeta{color:var(--muted);font-size:12px}.wfActs{display:flex;flex-wrap:wrap;gap:6px}',
      '.wfTag{display:inline-flex;border-radius:20px;padding:3px 8px;font-size:11px;font-weight:800;background:var(--redSoft);color:var(--red)}',
      '.wfTag.warn{background:#FFF1D6;color:#7A4B00}.wfTag.bad{background:#FDE7E7;color:#9B1C1C}.wfTag.ok{background:#E3F6EC;color:#145C3E}',
      'html[data-theme="dark"] .wfTag{background:#17355F;color:#CFE0FF}html[data-theme="dark"] .wfTag.warn{background:#4A3600;color:#FFE2A0}',
      'html[data-theme="dark"] .wfTag.bad{background:#4D1D1D;color:#FFC9C9}html[data-theme="dark"] .wfTag.ok{background:#12392A;color:#B9F0D3}',
      'html[data-theme="dark"] .wfBtn.primary{background:#1558D6;color:#fff}',
      '.wfNote{white-space:pre-wrap;color:var(--ink);font-size:12.5px}',
      '.wfAssign{border:1px solid var(--line);border-radius:9px;padding:6px 8px;background:var(--panel);color:var(--ink);font-size:12px;font-weight:700}'
    ].join('');
    document.head.appendChild(s);
  }

  function rpc(name, args) {
    return auth.client.rpc(name, args || {}).then(function (r) {
      if (r.error) throw new Error(r.error.message || 'Request failed');
      return r.data;
    });
  }

  function setStat(id, value, note) {
    var el = $(id); if (!el) return;
    el.textContent = value; var sm = el.parentNode && el.parentNode.querySelector('small'); if (sm) sm.textContent = note;
  }
  function refreshStats() {
    return rpc('vtg_wf_overview').then(function (o) {
      ctx.roles = o.roles || []; ctx.manager = !!o.is_manager; ctx.adminUnits = o.admin_units || []; ctx.major = !!o.is_major_admin; ctx.unitOpen = o.unit_open || 0; ctx.unitUnassigned = o.unit_unassigned || 0;
      setStat('statTasks', o.my_tasks, 'Open, in progress or blocked and assigned to you');
      setStat('statApprovals', o.approvals, 'Incoming handoffs waiting for your team');
      setStat('statHandoffs', o.handoffs, 'Pending handoffs you sent or your team received');
      setStat('statOverdue', o.overdue, 'Past their due date and still unfinished');
    });
  }

  function priTag(p) { return '<span class="wfTag' + (p === 'urgent' ? ' bad' : p === 'high' ? ' warn' : '') + '">' + esc(p) + '</span>'; }
  function statusTag(s) { return '<span class="wfTag' + (s === 'completed' ? ' ok' : s === 'blocked' ? ' bad' : '') + '">' + esc(STATUS[s] || s) + '</span>'; }

  function taskCard(t) {
    var late = t.due_at && new Date(t.due_at) < new Date() && ['open', 'in_progress', 'blocked'].indexOf(t.status) > -1;
    var acts = '';
    if (t.can_update && t.status !== 'completed' && t.status !== 'cancelled') {
      if (!t.assigned_to) acts += '<button class="wfBtn" data-a="claim" data-id="' + esc(t.id) + '">Take this task</button>';
      else {
        if (t.status === 'open' || t.status === 'blocked') acts += '<button class="wfBtn" data-a="status" data-s="in_progress" data-id="' + esc(t.id) + '">Start</button>';
        if (t.status === 'in_progress') acts += '<button class="wfBtn" data-a="status" data-s="blocked" data-id="' + esc(t.id) + '">Mark blocked</button>';
        acts += '<button class="wfBtn primary" data-a="status" data-s="completed" data-id="' + esc(t.id) + '">Complete</button>';
        acts += '<button class="wfBtn" data-a="handover" data-id="' + esc(t.id) + '">Hand over</button>';
        if (t.can_manage) acts += '<button class="wfBtn" data-a="status" data-s="cancelled" data-id="' + esc(t.id) + '">Cancel</button>';
      }
    }
    if (t.can_manage && t.status !== 'completed' && t.status !== 'cancelled') {
      var mem = unitMembers.filter(function (m) { return m.workspace_role === t.workspace_role && m.status === 'active'; });
      acts += '<select class="wfAssign" data-a="assign" data-id="' + esc(t.id) + '" aria-label="Assign to"><option value="">' + (t.assigned_to ? 'Reassign…' : 'Assign to…') + '</option>' +
        mem.map(function (m) { return '<option value="' + esc(m.user_id) + '">' + esc(m.name) + '</option>'; }).join('') + (t.assigned_to ? '<option value="__none">Unassign</option>' : '') + '</select>';
    }
    return '<div class="task wfTask" data-task="' + esc(t.id) + '"><div class="wfTop"><div><div class="wfTitle">' + esc(t.title) + '</div>' +
      '<div class="wfMeta">' + esc(t.reference) + ' · ' + esc(ROLES[t.workspace_role] || t.workspace_role) + ' · ' + (t.assigned_name ? 'Assigned to ' + esc(t.assigned_name) : 'Unassigned') + '</div></div>' +
      '<div>' + priTag(t.priority) + ' ' + statusTag(t.status) + (late ? ' <span class="wfTag bad">Overdue</span>' : '') + '</div></div>' +
      (t.description ? '<div class="wfNote">' + esc(t.description) + '</div>' : '') +
      '<div class="wfMeta">Due: ' + esc(dateOnly(t.due_at)) + '</div>' +
      (acts ? '<div class="wfActs">' + acts + '</div>' : '') + '<div class="wfHandover"></div></div>';
  }

  function newTaskForm() {
    var own = (ctx.manager || ctx.major) ? (ctx.roles.length ? ctx.roles : ['staff']) : [UNIT_PAGE];
    var roleOpts = own.map(function (r) { return '<option value="' + esc(r) + '">' + esc(ROLES[r] || r) + '</option>'; }).join('');
    var assign = lead() ? '<label>Assign to<select name="assigned_to"><option value="">Leave unassigned</option>' + unitMembers.filter(function (m) { return m.status === 'active'; }).map(function (m) { return '<option value="' + esc(m.user_id) + '">' + esc(m.name) + ' (' + esc(ROLES[m.workspace_role] || m.workspace_role) + ')</option>'; }).join('') + '</select></label>' : '';
    return '<form class="wfForm" id="wfNewTask" hidden><label>Title<input name="title" required minlength="3" maxlength="180" placeholder="What needs to be done?"></label>' +
      '<label>Details<textarea name="description" rows="3" maxlength="4000" placeholder="Context, references, next step"></textarea></label>' +
      '<div class="wfRow2"><label>Team<select name="workspace_role">' + roleOpts + '</select></label>' +
      '<label>Priority<select name="priority"><option value="normal">Normal</option><option value="low">Low</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>' +
      '<label>Due date<input name="due" type="date"></label>' + assign + '</div>' +
      '<div class="wfActs"><button class="wfBtn primary" type="submit">Create task</button><button class="wfBtn" type="button" data-a="cancelnew">Cancel</button></div></form>';
  }

  function list() { return $('taskList'); }
  function empty(title, text) { return '<div class="empty"><strong>' + esc(title) + '</strong><p>' + esc(text) + '</p></div>'; }

  function handoffCard(h) {
    var acts = '';
    if (h.can_decide) acts += '<button class="wfBtn primary" data-a="hdecide" data-d="accepted" data-id="' + esc(h.id) + '">Accept</button><button class="wfBtn" data-a="hdecide" data-d="rejected" data-id="' + esc(h.id) + '">Decline</button>';
    if (h.can_cancel) acts += '<button class="wfBtn" data-a="hdecide" data-d="cancelled" data-id="' + esc(h.id) + '">Withdraw</button>';
    return '<div class="task wfTask"><div class="wfTop"><div><div class="wfTitle">' + esc(h.title) + '</div><div class="wfMeta">' + esc(h.reference) + ' · ' +
      esc(ROLES[h.from_workspace_role] || h.from_workspace_role) + ' → ' + esc(ROLES[h.to_workspace_role] || h.to_workspace_role) + ' · ' + (h.direction === 'outgoing' ? 'Sent by you' : 'From ' + esc(h.initiated_by_name || 'a team member')) + '</div></div>' +
      '<div><span class="wfTag' + (h.status === 'accepted' ? ' ok' : h.status === 'rejected' ? ' bad' : '') + '">' + esc(h.status) + '</span></div></div>' +
      (h.note ? '<div class="wfNote">' + esc(h.note) + '</div>' : '') + '<div class="wfMeta">Sent ' + esc(when(h.created_at)) + (h.decided_at ? ' · Decided ' + esc(when(h.decided_at)) : '') + '</div>' +
      (acts ? '<div class="wfActs">' + acts + '</div>' : '') + '</div>';
  }

  function supportCard(s) {
    var opts = Object.keys(SUPPORT).filter(function (k) { return k !== s.status; }).map(function (k) { return '<button class="wfBtn" data-a="support" data-s="' + k + '" data-id="' + esc(s.id) + '">' + esc(SUPPORT[k]) + '</button>'; }).join('');
    return '<div class="task wfTask"><div class="wfTop"><div><div class="wfTitle">' + esc(s.issue) + '</div><div class="wfMeta">' + esc(s.contact_email) + ' · ' + esc(s.account_role) + ' account · ' + esc(when(s.created_at)) + '</div></div>' +
      '<div><span class="wfTag' + (s.status === 'resolved' || s.status === 'closed' ? ' ok' : '') + '">' + esc(SUPPORT[s.status] || s.status) + '</span></div></div><div class="wfNote">' + esc(s.description) + '</div>' +
      '<div class="wfActs">Set status: ' + opts + '</div></div>';
  }

  function activityRow(a) {
    var d = a.details || {};
    var extra = d.to && d.from ? ' (' + esc(STATUS[d.from] || d.from) + ' → ' + esc(STATUS[d.to] || d.to) + ')' : '';
    return '<div class="task wfTask"><div class="wfTop"><div><div class="wfTitle">' + esc(a.actor_name) + ' ' + esc(ACTIVITY[a.event_type] || a.event_type) + '</div>' +
      '<div class="wfMeta">' + esc(a.reference || '') + (a.title ? ' · ' + esc(a.title) : '') + extra + '</div></div><div class="wfMeta">' + esc(when(a.created_at)) + '</div></div></div>';
  }


  function money(n, c) { if (n == null) return '—'; try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: c || 'USD', maximumFractionDigits: 2 }).format(n); } catch (e) { return String(n) + ' ' + (c || ''); } }
  function pretty(v) { return String(v == null ? '—' : v).replace(/_/g, ' '); }
  function rowCard(title, meta, tags, note) {
    return '<div class="task wfTask"><div class="wfTop"><div><div class="wfTitle">' + esc(title) + '</div><div class="wfMeta">' + meta + '</div></div><div>' + (tags || '') + '</div></div>' + (note ? '<div class="wfNote">' + note + '</div>' : '') + '</div>';
  }
  function orderCard(o) {
    return rowCard(o.reference || 'Order', esc([o.origin_port, o.destination_port].filter(Boolean).join(' → ') || 'Route not set') + (o.incoterm ? ' · ' + esc(o.incoterm) : '') + (o.quantity ? ' · Qty ' + esc(o.quantity) : ''),
      '<span class="wfTag' + (o.status === 'delivered' || o.status === 'completed' ? ' ok' : '') + '">' + esc(pretty(o.status)) + '</span>',
      (o.last_event ? 'Latest update: ' + esc(o.last_event) + ' (' + esc(when(o.last_event_at)) + ')' : 'No tracking update yet') + ' · ' + esc(o.tracking_refs || 0) + ' tracking reference(s)');
  }
  function inspectionCard(i) {
    return rowCard(i.reference || 'Inspection', esc([i.product_name, i.category].filter(Boolean).join(' · ') || pretty(i.inspection_type)) + ' · ' + esc([i.city, i.country].filter(Boolean).join(', ')),
      '<span class="wfTag' + (i.status === 'completed' ? ' ok' : '') + '">' + esc(pretty(i.status)) + '</span> <span class="wfTag' + (i.payment_status === 'paid' ? ' ok' : ' warn') + '">' + esc(pretty(i.payment_status || 'unpaid')) + '</span>',
      'Requested for ' + esc(dateOnly(i.requested_date)) + ' · ' + esc(pretty(i.service_level)) + ' · ' + (i.assigned ? 'Inspector assigned' : 'No inspector assigned yet'));
  }
  function payCard(p, kind) {
    var amt = kind === 'inspection' ? (p.amount_usd != null ? money(p.amount_usd, 'USD') : money(p.amount_ngn, 'NGN')) : money(p.amount, p.currency);
    return rowCard(kind === 'inspection' ? 'Inspection payment' : pretty(p.purpose || 'Payment'), esc(pretty(p.provider)) + (p.reference ? ' · ' + esc(p.reference) : '') + ' · ' + esc(when(p.paid_at || p.created_at)),
      '<span class="wfTag' + (p.status === 'paid' || p.status === 'succeeded' || p.status === 'success' ? ' ok' : p.status === 'failed' ? ' bad' : ' warn') + '">' + esc(pretty(p.status)) + '</span>', '<b>' + esc(amt) + '</b>');
  }
  function memberCard(m) {
    var acts = '';
    if (m.can_change) {
      acts += m.status === 'active' ? '<button class="wfBtn" data-a="mstatus" data-s="suspended" data-u="' + esc(m.user_id) + '" data-r="' + esc(m.workspace_role) + '">Suspend</button>' : '<button class="wfBtn primary" data-a="mstatus" data-s="active" data-u="' + esc(m.user_id) + '" data-r="' + esc(m.workspace_role) + '">Reactivate</button>';
    }
    return '<div class="task wfTask"><div class="wfTop"><div><div class="wfTitle">' + esc(m.name) + (m.member_level === 'unit_admin' ? ' <span class="wfTag">Unit admin</span>' : '') + '</div><div class="wfMeta">' + esc(m.email || '') + ' · ' + esc(ROLES[m.workspace_role] || m.workspace_role) + '</div></div>' +
      '<div><span class="wfTag' + (m.status === 'active' ? ' ok' : ' bad') + '">' + esc(m.status) + '</span></div></div>' +
      '<div class="wfMeta">' + esc(m.open_tasks) + ' open task(s)' + (m.overdue_tasks ? ' · <b>' + esc(m.overdue_tasks) + ' overdue</b>' : '') + '</div>' + (acts ? '<div class="wfActs">' + acts + '</div>' : '') + '</div>';
  }

  function controls(on) { var s = $('taskSearch'), f = $('taskFilter'); if (s) { s.disabled = !on; s.placeholder = on ? 'Search tasks, cases or references…' : 'Search is not used in this view'; } if (f) f.disabled = !on; }

  function renderNav() {
    var nav = $('wfNav'); if (!nav) return;
    nav.innerHTML = navItems().map(function (k) { return '<button data-view="' + k + '"' + (k === view ? ' class="active"' : '') + '><span class="ico">' + (ICON[k] || '•') + '</span>' + esc(k === 'tasks' ? 'My tasks' : LABEL[k]) + '</button>'; }).join('');
    var lbl = $('wfNavLabel'); if (lbl) lbl.textContent = ROLES[UNIT_PAGE];
  }
  function setHeader() {
    var t = viewTitle(view); if ($('pageTitle')) $('pageTitle').textContent = t; if ($('crumbCurrent')) $('crumbCurrent').textContent = t;
    if ($('eyebrow')) $('eyebrow').textContent = ROLES[UNIT_PAGE];
    var d = $('pageDesc'); if (d) d.textContent = UNIT_INFO[UNIT_PAGE][0];
    if ($('panelTitle')) $('panelTitle').textContent = t;
    var sub = { overview: 'Your assigned work', tasks: 'Work assigned to you', unit: 'Every open task in your unit', team: 'People in your unit and their workload', handoffs: 'Work moving between teams', approvals: 'Handoffs waiting for your decision', reports: 'Recent changes, newest first', orders: 'Latest orders and shipment updates', inspections: 'Inspection requests', payments: 'Payments and payment attempts', support: 'Help requests from users', trade: 'Trade-related tasks', verification: 'Verification and review tasks' };
    if ($('panelSubtitle')) $('panelSubtitle').textContent = sub[view] || '';
    document.querySelectorAll('#wfNav [data-view]').forEach(function (b) { b.classList.toggle('active', b.dataset.view === view); });
  }
  function renderSide() {
    var box = $('wfSide'); if (!box) return;
    var role = ctx.major ? 'Major administrator' : (ctx.adminUnits.indexOf(UNIT_PAGE) > -1 ? 'Unit administrator' : (ctx.manager ? 'Manager' : 'Team member'));
    var h = '<div class="roleRows"><div class="roleRow"><b>Unit</b><span>' + esc(ROLES[UNIT_PAGE]) + '</span></div><div class="roleRow"><b>Your role</b><span>' + esc(role) + '</span></div>';
    if (lead()) h += '<div class="roleRow"><b>Open tasks in unit</b><span>' + esc(ctx.unitOpen) + '</span></div><div class="roleRow"><b>Unassigned</b><span>' + esc(ctx.unitUnassigned) + '</span></div>';
    h += '</div><p class="wfMeta" style="margin-top:10px">' + (lead() ? 'You can assign tasks, add people and manage access for this unit.' : 'You work on tasks assigned to you. Ask your unit administrator for access changes.') + '</p>';
    box.innerHTML = h;
  }

  function render() {
    if (busy) return Promise.resolve(); busy = true;
    setHeader();
    var box = list(); var q = ($('taskSearch') && $('taskSearch').value) || ''; var st = FILTER[($('taskFilter') && $('taskFilter').value) || 'all'] || 'all';
    var head = '<div class="wfBar"><span class="wfMeta">' + esc(ROLES[UNIT_PAGE]) + '</span><button class="wfBtn primary" data-a="newtask">New task</button></div>' + newTaskForm();
    function mineOnly(r) { return r; }
    function inUnit(r) { return UNIT_PAGE === 'manager' ? r : r.filter(function (t) { return t.workspace_role === UNIT_PAGE; }); }
    var p;
    if (view === 'overview' || view === 'tasks') { controls(true); p = rpc('vtg_wf_tasks', { p_scope: 'mine', p_search: q, p_status: st, p_kind: 'all' }).then(function (r) { return head + (r.length ? mineOnly(r).map(taskCard).join('') : empty('No tasks assigned to you', 'Take an unassigned task from your unit or wait for assignment.')); }); }
    else if (view === 'unit') { controls(true); p = rpc('vtg_wf_tasks', { p_scope: 'unit', p_search: q, p_status: st, p_kind: 'all', p_limit: 200 }).then(function (r) { r = inUnit(r); return head + (r.length ? r.map(taskCard).join('') : empty('No tasks in this unit', 'Create a task and assign it to someone on your team.')); }); }
    else if (view === 'trade' || view === 'verification') { controls(true); p = rpc('vtg_wf_tasks', { p_scope: 'mine', p_search: q, p_status: st, p_kind: view }).then(function (r) { return head + (r.length ? r.map(taskCard).join('') : empty(view === 'trade' ? 'No trade tasks for you' : 'No verification tasks for you', 'Tasks tied to orders, shipments, documents and products assigned to you appear here.')); }); }
    else if (view === 'team') { controls(false); p = rpc('vtg_wf_unit_members').then(function (r) { unitMembers = r; r = UNIT_PAGE === 'manager' ? r : r.filter(function (m) { return m.workspace_role === UNIT_PAGE; }); return r.length ? r.map(memberCard).join('') : empty('No team members yet', 'Invite people to this unit from the administration area; they will appear here.'); }); }
    else if (view === 'orders') { controls(false); p = rpc('vtg_wf_unit_orders').then(function (r) { return r.length ? r.map(orderCard).join('') : empty('No orders yet', 'Orders and shipment updates will appear here.'); }); }
    else if (view === 'inspections') { controls(false); p = rpc('vtg_wf_unit_inspections').then(function (r) { return r.length ? r.map(inspectionCard).join('') : empty('No inspection requests', 'New requests from buyers will appear here.'); }); }
    else if (view === 'payments') { controls(false); p = rpc('vtg_wf_unit_payments').then(function (r) { var a = (r.inspection_payments || []).map(function (x) { return payCard(x, 'inspection'); }), b = (r.payment_intents || []).map(function (x) { return payCard(x, 'intent'); }); return a.concat(b).join('') || empty('No payments yet', 'Payments will appear here once buyers pay.'); }); }
    else if (view === 'handoffs') { controls(false); p = rpc('vtg_wf_handoffs').then(function (r) { return r.length ? r.map(handoffCard).join('') : empty('No handoffs yet', 'Use “Hand over” on one of your tasks to send it to another team.'); }); }
    else if (view === 'approvals') { controls(false); p = rpc('vtg_wf_handoffs').then(function (r) { r = r.filter(function (h) { return h.can_decide; }); return r.length ? r.map(handoffCard).join('') : empty('Nothing waiting for your approval', 'Handoffs sent to your teams will appear here for you to accept or decline.'); }); }
    else if (view === 'support') { controls(false); p = rpc('vtg_wf_support_list', { p_status: 'all' }).then(function (r) { return r.length ? r.map(supportCard).join('') : empty('No support requests', 'Account help requests from the website will appear here.'); }).catch(function () { return empty('Support access needed', 'Only the Customer Support team, managers and admins can open support cases.'); }); }
    else { controls(false); p = rpc('vtg_wf_activity', { p_limit: 100 }).then(function (r) { return r.length ? r.map(activityRow).join('') : empty('No activity yet', 'Task and handoff changes are recorded here automatically.'); }); }
    return p.then(function (html) { box.innerHTML = html; }).catch(function (e) { box.innerHTML = empty('Could not load this view', friendly(e)); }).then(function () { busy = false; renderSide(); });
  }

  function refresh() { return Promise.all([refreshStats().catch(function () {}), render()]); }
  function act(fn, ok) { return fn().then(function () { if (ok) toast(ok); return refresh(); }).catch(function (e) { toast(friendly(e)); }); }

  function bind() {
    var box = list();
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b || b.disabled) return; var a = b.dataset.a, id = b.dataset.id;
      if (a === 'newtask') { var f = $('wfNewTask'); if (f) { f.hidden = !f.hidden; if (!f.hidden) f.querySelector('input').focus(); } return; }
      if (a === 'cancelnew') { var f2 = $('wfNewTask'); if (f2) f2.hidden = true; return; }
      if (a === 'status') return act(function () { return rpc('vtg_wf_task_set_status', { p_task_id: id, p_status: b.dataset.s }); }, 'Task updated');
      if (a === 'mstatus') return act(function () { return rpc('vtg_wf_set_member_status', { p_user_id: b.dataset.u, p_workspace_role: b.dataset.r, p_status: b.dataset.s }); }, b.dataset.s === 'active' ? 'Access restored' : 'Access suspended');
      if (a === 'claim') return act(function () { return rpc('vtg_wf_task_claim', { p_task_id: id }); }, 'Task assigned to you');
      if (a === 'hdecide') return act(function () { return rpc('vtg_wf_handoff_decide', { p_handoff_id: id, p_decision: b.dataset.d }); }, 'Handoff ' + b.dataset.d);
      if (a === 'support') return act(function () { return rpc('vtg_wf_support_set_status', { p_id: id, p_status: b.dataset.s }); }, 'Support case updated');
      if (a === 'handover') {
        var card = b.closest('.wfTask'), slot = card.querySelector('.wfHandover');
        var opts = Object.keys(ROLES).map(function (r) { return '<option value="' + r + '">' + esc(ROLES[r]) + '</option>'; }).join('');
        slot.innerHTML = '<form class="wfForm" data-handover="' + esc(id) + '"><label>Hand over to<select name="to">' + opts + '</select></label><label>Note for the receiving team<textarea name="note" rows="2" maxlength="2000"></textarea></label><div class="wfActs"><button class="wfBtn primary" type="submit">Send handoff</button><button class="wfBtn" type="button" data-a="cancelhand">Cancel</button></div></form>';
        return;
      }
      if (a === 'cancelhand') { var s = b.closest('.wfHandover'); if (s) s.innerHTML = ''; }
    });
    box.addEventListener('change', function (e) {
      var sel = e.target.closest('select[data-a="assign"]'); if (!sel || !sel.value) return;
      var uid = sel.value === '__none' ? null : sel.value;
      act(function () { return rpc('vtg_wf_task_assign', { p_task_id: sel.dataset.id, p_user_id: uid }); }, uid ? 'Task assigned' : 'Task unassigned');
    });
    box.addEventListener('submit', function (e) {
      var f = e.target; e.preventDefault();
      if (f.id === 'wfNewTask') {
        var d = new FormData(f), due = d.get('due');
        var args = { p_title: d.get('title'), p_description: d.get('description') || '', p_priority: d.get('priority'), p_workspace_role: d.get('workspace_role'), p_due_at: due ? new Date(due + 'T17:00:00').toISOString() : null, p_assigned_to: d.get('assigned_to') || null };
        return act(function () { return rpc('vtg_wf_task_create', args); }, 'Task created');
      }
      if (f.dataset.handover) {
        var h = new FormData(f);
        return act(function () { return rpc('vtg_wf_handoff_create', { p_task_id: f.dataset.handover, p_to_role: h.get('to'), p_note: h.get('note') || '' }); }, 'Handoff sent');
      }
    });
    var timer; $('taskSearch').addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(render, 300); });
    $('taskFilter').addEventListener('change', render);
    $('wfNav').addEventListener('click', function (e) {
      var b = e.target.closest('[data-view]'); if (!b) return; view = b.dataset.view;
      var sb = document.querySelector('.sidebar'), ov = $('sidebarOverlay'); if (sb) sb.classList.remove('mobileOpen'); if (ov) ov.hidden = true;
      if ($('taskSearch')) $('taskSearch').value = ''; if ($('taskFilter')) $('taskFilter').value = 'all';
      renderNav(); render();
    });
  }

  function start() {
    css();
    Promise.resolve(window.VTG_AUTH_READY).then(function (a) {
      auth = a; if (!auth || !auth.client) throw new Error('Sign-in service unavailable');
      return refreshStats();
    }).then(function () {
      var pill = document.querySelector('#mainPanel .pill'); if (pill) pill.textContent = 'LIVE';
      var bt = $('bannerTitle'), bx = $('bannerText');
      if (bt) bt.textContent = 'Connected to live VTG records'; if (bx) bx.textContent = 'Tasks, handoffs, approvals and activity on this page are saved to VTG and recorded in the audit history.';
      renderNav(); return lead() ? rpc('vtg_wf_unit_members').then(function (m) { unitMembers = m || []; }).catch(function () {}) : null;
    }).then(function () { bind(); controls(false); return render(); })
      .catch(function (e) {
        var msg = String((e && e.message) || '');
        var box = list(); if (!box) return;
        box.innerHTML = empty(/workforce access/i.test(msg) ? 'Your account is not active on a staff team' : 'Could not connect to live records', /workforce access/i.test(msg) ? 'Ask an administrator to send you a staff invitation or to activate your workforce access.' : 'Please refresh the page or sign in again.');
      });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
