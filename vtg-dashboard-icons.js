/* VTG dashboards: consistent line icons for the left navigation.
 * Replaces the old text symbols (▦ ⇄ ✓ ₦ …) with simple professional SVG icons chosen from each item's label.
 * Works for static items and for items that a dashboard script adds later. Safe to load more than once. */
(function () {
  'use strict';
  if (window.__vtgIcons) return; window.__vtgIcons = true;
  var P = {
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
    tasks: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.3 1.3L7 5M3.5 12l1.3 1.3L7 11M3.5 18l1.3 1.3L7 17"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 5.2a3.2 3.2 0 0 1 0 5.6M18 14.4c1.9.8 3 2.6 3 5.6"/>',
    user: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7"/>',
    swap: '<path d="M4 8h14M14 4l4 4-4 4"/><path d="M20 16H6M10 12l-4 4 4 4"/>',
    shield: '<path d="M12 3 5 6v5.5c0 4.3 2.9 7.9 7 9.5 4.1-1.6 7-5.2 7-9.5V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    card: '<rect x="3" y="5.5" width="18" height="13" rx="2.2"/><path d="M3 10h18M7 15h3"/>',
    chart: '<path d="M4 20V4"/><path d="M4 20h16"/><path d="m7.5 15 3.5-4 3 2.5 4.5-6"/>',
    file: '<path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10.5a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5Z"/><path d="M14 3.5V8h4M9.5 12.5h5M9.5 16h5"/>',
    box: '<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Z"/><path d="m3.5 7.5 8.5 4.5 8.5-4.5M12 12v9"/>',
    truck: '<path d="M3 6.5h11v9H3zM14 10h4l3 3v2.5h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.6 5.2 3.6 8.5s-1.2 6.1-3.6 8.5c-2.4-2.4-3.6-5.2-3.6-8.5S9.6 5.9 12 3.5Z"/>',
    chat: '<path d="M20.5 11.5a8 8 0 0 1-11.7 7.1L4 20l1.4-4.4A8 8 0 1 1 20.5 11.5Z"/><path d="M9 11h6M9 14h3.5"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15L6 16.5Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5.5 5.5"/>',
    store: '<path d="M4 9.5 5.5 4h13L20 9.5"/><path d="M4 9.5c0 1.4 1 2.5 2.3 2.5S8.6 10.9 8.6 9.5c0 1.4 1 2.5 2.7 2.5s2.7-1.1 2.7-2.5c0 1.4 1 2.5 2.7 2.5s2.3-1.1 2.3-2.5"/><path d="M5.5 12v8h13v-8M10 20v-4.5h4V20"/>',
    bank: '<path d="M3.5 9.5 12 4l8.5 5.5z"/><path d="M6 11.5v6M10 11.5v6M14 11.5v6M18 11.5v6M4 20h16"/>',
    scale: '<path d="M12 4v16M7 20h10M5 7h14"/><path d="m5 7-3 6a3 3 0 0 0 6 0L5 7ZM19 7l-3 6a3 3 0 0 0 6 0l-3-6Z"/>',
    spark: '<path d="M12 3.5 13.8 9l5.7 1.8-5.7 1.8L12 18l-1.8-5.4-5.7-1.8L10.2 9 12 3.5Z"/><path d="M19 3v3M17.5 4.5h3"/>',
    cart: '<path d="M3 4h2.5l2.2 10.5h10.3l2-7.5H6.4"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="16.5" cy="19" r="1.4"/>',
    calc: '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M8.5 8h7M9 12.5h1M12 12.5h1M15 12.5h1M9 16h1M12 16h1M15 16h1"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    dot: '<circle cx="12" cy="12" r="3.2"/>'
  };
  var MAP = [
    [/overview|dashboard|command centre|workspace$/, 'grid'],
    [/tasks|checklist/, 'tasks'],
    [/handoff|approval|negotiat|shared trade desk|trade desk|swap/, 'swap'],
    [/trade operations|operations/, 'swap'],
    [/reports? ?& ?audit|audit log|reports/, 'chart'],
    [/verif|complian|trust|risk|audit|security|quality|kyc/, 'shield'],
    [/payment|wallet|finance|commission|fx|₦|trade finance/, 'card'],
    [/analytic|report|portfolio|intelligence|activity|growth|sell & grow/, 'chart'],
    [/document|rfq|quotation|letter of credit|\blc\b|contract|invoice|requests/, 'file'],
    [/order|fulfil|production|product|catalogue|marketplace|inventory/, 'box'],
    [/logistic|shipment|shipping|freight|sea\b|atlas|tracking|map/, 'truck'],
    [/network|global|world|trade tools/, 'globe'],
    [/message|chat|meeting|support|connect|help|enquir/, 'chat'],
    [/notification|alert/, 'bell'],
    [/setting|profile|access|permission/, 'gear'],
    [/inspect|search|opportunit|discover/, 'search'],
    [/storefront|marketing|company|business/, 'store'],
    [/bank/, 'bank'],
    [/dispute|legal|policy/, 'scale'],
    [/\bai\b|assistant/, 'spark'],
    [/cart|landed/, 'cart'],
    [/team|workforce|people|staff|member|user/, 'users'],
    [/history|pending|time/, 'clock']
  ];
  function pick(label) {
    var t = String(label || '').toLowerCase().replace(/\s+/g, ' ').trim();
    for (var i = 0; i < MAP.length; i++) if (MAP[i][0].test(t)) return MAP[i][1];
    return 'dot';
  }
  function svg(name) {
    return '<svg class="vtg-ni" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (P[name] || P.dot) + '</svg>';
  }
  function labelOf(item, iconEl) {
    var clone = item.cloneNode(true);
    clone.querySelectorAll('.count,.chev,svg,.vtg-ni').forEach(function (n) { n.remove(); });
    var ic = clone.querySelector('.ico,.nav-icon,.nav-ico'); if (ic) ic.remove();
    return clone.textContent;
  }
  function css() {
    if (document.getElementById('vtg-icons-css')) return;
    var s = document.createElement('style'); s.id = 'vtg-icons-css';
    s.textContent = '.vtg-ni{flex:none;display:inline-block;vertical-align:-3px}.sidebar .ico:has(.vtg-ni),.sidebar .nav-icon:has(.vtg-ni),.sidebar .nav-ico:has(.vtg-ni){display:inline-flex;align-items:center;justify-content:center;font-size:0}.sidebar a>.vtg-ni,.sidebar button>.vtg-ni{margin-right:9px}';
    document.head.appendChild(s);
  }
  var busy = false;
  function run() {
    if (busy) return; busy = true;
    try {
      css();
      document.querySelectorAll('.sidebar .ico,.sidebar .nav-icon,.sidebar .nav-ico').forEach(function (el) {
        if (el.querySelector('.vtg-ni')) return;
        var item = el.closest('a,button') || el.parentElement; if (!item) return;
        el.innerHTML = svg(pick(labelOf(item, el)));
      });
      document.querySelectorAll('.sidebar a[data-view],.sidebar a[href^="#"]').forEach(function (a) {
        if (a.querySelector('.vtg-ni') || a.querySelector('.ico,.nav-icon,.nav-ico')) return;
        var n = a.firstChild;
        if (n && n.nodeType === 3 && /^[^\w\s]{1,2}\s*$/.test(n.nodeValue.trim() ? n.nodeValue : '') ) {
          var holder = document.createElement('span'); holder.innerHTML = svg(pick(labelOf(a)));
          a.replaceChild(holder.firstChild, n);
        }
      });
      document.querySelectorAll('.sidebar .chev').forEach(function (c) {
        if (c.querySelector('svg')) return;
        c.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
      });
    } catch (e) { /* icons are cosmetic; never break the dashboard */ }
    busy = false;
  }
  function start() {
    run();
    var sb = document.querySelector('.sidebar'); if (!sb || !window.MutationObserver) return;
    var t; new MutationObserver(function () { clearTimeout(t); t = setTimeout(run, 60); }).observe(sb, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
