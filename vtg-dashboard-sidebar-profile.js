/* VTG member dashboard sidebar identity layout. */
(function(){
 'use strict';
 if(window.__vtgSidebarMemberCard)return;window.__vtgSidebarMemberCard=true;
 const css=`/* Keep profile and navigation styling aligned with the shared VTG dashboard stylesheet. */
 @media(min-width:791px){html body .sidebar,html body aside.side,html body .side{position:fixed!important;top:0!important;left:0!important;width:var(--vtg-sidebar-width,254px)!important;min-width:var(--vtg-sidebar-width,254px)!important;max-width:var(--vtg-sidebar-width,254px)!important;height:100vh!important;height:100dvh!important;min-height:0!important;max-height:100vh!important;max-height:100dvh!important;box-sizing:border-box!important;overflow:hidden!important;display:flex!important;flex-direction:column!important;overscroll-behavior:contain!important}}
 html body .sidebar,html body aside.side,html body .side{background:#fff!important;color:#202124!important;border-right:1px solid #d9dce1!important;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif!important}
 html body .sidebar :is(.brand strong,.profile strong,.sidebarBottom strong,.sidebar-bottom strong,.vtg-smc-name){color:#17191b!important;font-size:16px!important;font-weight:750!important}
 html body .sidebar :is(.brand small,.workspace-tag,.label,.navLabel,.navlabel,.nav-label,.sidebar-bottom p,.sidebar-bottom a,.profile small,.sidebarBottom p){color:#202124!important;font-size:14px!important;font-weight:650!important}
 html body .sidebar :is(.groupBtn,.navgroup-toggle,.nav button,.nav a,.nav-btn,.navbtn){color:#202124!important;font-size:16px!important;font-weight:700!important;line-height:1.4!important;padding:10px 11px!important}
 html body .sidebar :is(.items a,.navgroup a,.navitem,.nav-link){color:#202124!important;font-size:15px!important;font-weight:600!important;line-height:1.4!important;padding:9px 9px!important}
 html body .sidebar :is(.groupBtn[aria-expanded="true"],.items a.active,.nav-btn.active,.navbtn.active,.navgroup a.active,.nav-link.active){color:#fff!important;background:#1558d6!important;border-radius:6px!important;font-weight:750!important}
 html body .sidebar svg{color:currentColor!important;stroke:currentColor!important;stroke-width:2.1!important}
 /* Pin the member identity at the top; scroll only the navigation/functions beneath it. */
 @media(min-width:791px){
  html body .sidebar,html body aside.side,html body .side{position:fixed!important;top:0!important;left:0!important;width:var(--vtg-sidebar-width,254px)!important;min-width:var(--vtg-sidebar-width,254px)!important;max-width:var(--vtg-sidebar-width,254px)!important;height:100vh!important;height:100dvh!important;max-height:100vh!important;max-height:100dvh!important;overflow:hidden!important;display:flex!important;flex-direction:column!important;min-height:0!important}
  html body .sidebar>.vtg-sidebar-member-card{flex:0 0 auto!important}
  html body .sidebar>.vtg-sidebar-functions{display:block!important;flex:1 1 auto!important;min-height:0!important;max-height:none!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain!important;scrollbar-width:thin;scrollbar-gutter:stable}
 }
 @media(max-width:790px){
  html body .sidebar>.vtg-sidebar-functions{display:block!important;overflow:visible!important;min-height:0!important}
 }
 html body .sidebar{display:flex!important;flex-direction:column!important;min-width:0!important;box-sizing:border-box!important}
 html body .sidebar>.vtg-sidebar-member-card{position:relative!important;z-index:3!important;flex:0 0 auto!important;background:#fff!important}
 html body .sidebar>nav,html body .sidebar>.nav,html body .sidebar>div:has(>nav),html body .sidebar>div:has(>.nav){flex:1 1 auto!important;min-height:0!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain!important;scrollbar-gutter:stable}
 html body .sidebar>div:has(>nav),html body .sidebar>div:has(>.nav){display:flex!important;flex-direction:column!important}
 html body .sidebar>div:has(>nav)>nav,html body .sidebar>div:has(>.nav)>.nav{flex:0 0 auto!important}
 html[data-theme="dark"] body .sidebar>.vtg-sidebar-member-card{background:#091725!important}
 .vtg-account-nav-group{display:block!important;visibility:visible!important}
 .vtg-account-nav-group .vtg-account-action{min-height:38px}
 .vtg-sidebar-member-card{display:flex;flex-direction:column;align-items:center;text-align:center;gap:9px;padding:14px 8px 13px;margin:0 0 9px;border-bottom:1px solid #d9dce1;color:#17191b;min-width:0}
 .vtg-sidebar-member-card .vtg-smc-photo,.vtg-sidebar-member-card .vtg-smc-fallback{width:85px;height:85px;flex:0 0 85px;border-radius:50%;object-fit:cover;display:grid;place-items:center;background:#f1f3f5;color:#17191b;font-size:26px;font-weight:800;border:3px solid #d9dce1;box-shadow:0 4px 16px #0002}
 .vtg-sidebar-member-card .vtg-smc-user-id{font-size:15px;font-weight:800;letter-spacing:.02em;color:#17191b;line-height:1.35;overflow-wrap:anywhere;max-width:100%}
 .vtg-sidebar-member-card .vtg-smc-name{font-size:16px;font-weight:800;color:#17191b;line-height:1.4;overflow-wrap:anywhere;max-width:100%}
 .vtg-sidebar-member-card .vtg-smc-meta{font-size:14px;font-weight:650;color:#202124;line-height:1.45;overflow-wrap:anywhere;max-width:100%}
 .vtg-sidebar-member-card .vtg-smc-status{font-size:14px;font-weight:650;color:#202124;line-height:1.45}
 .vtg-sidebar-member-card .vtg-smc-photo.is-editable,.vtg-sidebar-member-card .vtg-smc-fallback.is-editable{cursor:pointer}
 .vtg-sidebar-member-card .vtg-smc-photo.is-editable:hover{outline:3px solid #0003;outline-offset:3px}
 .sidebar>.brand,.side>.brand{display:none!important}
 .sidebar>.profile{display:none!important}
 @media(max-width:680px){.vtg-sidebar-member-card{padding:14px 8px 12px}.vtg-sidebar-member-card .vtg-smc-photo,.vtg-sidebar-member-card .vtg-smc-fallback{width:75px;height:75px;flex-basis:75px}}

 /* Appearance-aware member identity: never hide the name/email when profile-row lookup is unavailable. */
 html[data-theme="dark"] body .sidebar,html[data-theme="dark"] body aside.side,html[data-theme="dark"] body .side{background:#091725!important;color:#f4f7fb!important;border-right-color:#20384b!important}
 html[data-theme="dark"] body .sidebar :is(.brand strong,.profile strong,.sidebarBottom strong,.sidebar-bottom strong,.vtg-smc-name){color:#fff!important}
 html[data-theme="dark"] body .sidebar :is(.brand small,.workspace-tag,.label,.navLabel,.navlabel,.nav-label,.sidebar-bottom p,.sidebar-bottom a,.profile small,.sidebarBottom p){color:#c5d1dc!important}
 html[data-theme="dark"] body .sidebar :is(.groupBtn,.navgroup-toggle,.nav button,.nav a,.nav-btn,.navbtn){color:#dce6ef!important}
 html[data-theme="dark"] body .sidebar :is(.items a,.navgroup a,.navitem,.nav-link){color:#c5d1dc!important}
 html[data-theme="dark"] .vtg-sidebar-member-card{color:#f4f7fb!important;border-bottom-color:#294052!important}
 html[data-theme="dark"] .vtg-sidebar-member-card .vtg-smc-user-id,
 html[data-theme="dark"] .vtg-sidebar-member-card .vtg-smc-name,
 html[data-theme="dark"] .vtg-sidebar-member-card .vtg-smc-meta,
 html[data-theme="dark"] .vtg-sidebar-member-card .vtg-smc-status{color:#f4f7fb!important}
 /* Keep the two account identifiers unmistakable in dark mode. */
 html[data-theme="dark"] body .sidebar .vtg-sidebar-member-card .vtg-smc-email{display:block!important;color:#fff!important;font-size:15px!important;font-weight:850!important;letter-spacing:.01em!important;line-height:1.5!important;opacity:1!important;text-shadow:0 1px 1px #0008!important}
 html[data-theme="dark"] body .sidebar .vtg-sidebar-member-card .vtg-smc-role{display:inline-flex!important;align-self:center!important;align-items:center!important;justify-content:center!important;margin-top:2px!important;padding:5px 13px!important;border:1px solid #4778a8!important;border-radius:5px!important;background:#183b5d!important;color:#fff!important;font-size:13px!important;font-weight:900!important;letter-spacing:.12em!important;text-transform:uppercase!important;line-height:1.4!important;opacity:1!important}
 html[data-theme="light"] body .sidebar .vtg-sidebar-member-card .vtg-smc-email{color:#111827!important;font-size:14px!important;font-weight:800!important}
 html[data-theme="light"] body .sidebar .vtg-sidebar-member-card .vtg-smc-role{display:inline-flex!important;align-self:center!important;padding:5px 13px!important;border:1px solid #b8c9df!important;border-radius:5px!important;background:#eaf2fc!important;color:#123e70!important;font-size:12px!important;font-weight:900!important;letter-spacing:.1em!important;text-transform:uppercase!important}
 html[data-theme="dark"] .vtg-sidebar-member-card .vtg-smc-photo,
 html[data-theme="dark"] .vtg-sidebar-member-card .vtg-smc-fallback{background:#172b3b!important;color:#fff!important;border-color:#38536a!important}
 html[data-theme="light"] .vtg-sidebar-member-card .vtg-smc-name{color:#17191b!important}
 html[data-theme="light"] .vtg-sidebar-member-card .vtg-smc-meta,
 html[data-theme="light"] .vtg-sidebar-member-card .vtg-smc-user-id{color:#202124!important}

 .vtg-account-delete-trigger{width:100%;max-width:250px;min-height:38px;border:1px solid #b42318;border-radius:7px;background:transparent;color:#b42318;font:700 13px Inter,system-ui,sans-serif;padding:8px 12px;cursor:pointer}
 .vtg-account-delete-trigger:hover{background:#fff1f0}
 html[data-theme="dark"] .vtg-account-delete-trigger{color:#ffb4aa;border-color:#a33b36}
 .vtg-account-delete-dialog{width:min(520px,calc(100vw - 28px));border:1px solid #d9dce1;border-radius:14px;padding:22px;background:#fff;color:#17191b;box-shadow:0 24px 70px #0005}
 html[data-theme="dark"] .vtg-account-delete-dialog{background:#101d2a;color:#f4f7fb;border-color:#38536a}
 .vtg-account-delete-dialog::backdrop{background:#05080dbb}
 .vtg-account-delete-dialog h2{font:800 20px Inter,system-ui,sans-serif;margin:0 0 10px}
 .vtg-account-delete-dialog p{font:14px/1.7 Inter,system-ui,sans-serif;color:inherit}
 .vtg-account-delete-dialog label{display:grid;gap:6px;margin:12px 0;font:700 13px Inter,system-ui,sans-serif}
 .vtg-account-delete-dialog input,.vtg-account-delete-dialog textarea{width:100%;box-sizing:border-box;border:1px solid #9aa6b2;border-radius:8px;padding:10px;font:14px Inter,system-ui,sans-serif}
 .vtg-account-delete-dialog .vtg-delete-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:16px}
 .vtg-account-delete-dialog button{min-height:40px;border-radius:8px;padding:8px 13px;font:700 13px Inter,system-ui,sans-serif;cursor:pointer}
 .vtg-account-delete-dialog .vtg-delete-confirm{background:#a4231b;color:#fff;border:1px solid #a4231b}
 .vtg-account-delete-dialog .vtg-delete-cancel{background:transparent;color:inherit;border:1px solid #9aa6b2}
 .vtg-account-delete-status{font:13px/1.6 Inter,system-ui,sans-serif;color:inherit;margin-top:8px;min-height:20px}
 .vtg-account-nav-group{margin-top:4px}
 .vtg-account-nav-group .vtg-account-action{display:flex;width:100%;align-items:center;text-align:left;border:0;border-radius:8px;background:transparent;color:inherit;padding:9px 10px 9px 28px;font:650 14px Inter,system-ui,sans-serif;cursor:pointer}
 .vtg-account-nav-group .vtg-account-action:hover{background:#eef2f7;color:#1558d6}
 .vtg-account-nav-group .vtg-delete-action{color:#a4231b}
 html[data-theme="dark"] .vtg-account-nav-group .vtg-account-action:hover{background:#203448;color:#9dc7ff}
 html[data-theme="dark"] .vtg-account-nav-group .vtg-delete-action{color:#ffb4aa}
 .vtg-account-nav-group .vtg-account-group-toggle{width:100%}


 `;

 const addStyle=()=>{if(document.getElementById('vtg-sidebar-member-card-style'))return;const s=document.createElement('style');s.id='vtg-sidebar-member-card-style';s.textContent=css;document.head.append(s)};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const initials=s=>String(s||'VTG').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'V';
 async function start(){
  try{
   const ready=window.VTG_AUTH_READY;const auth=ready?await ready:window.VTGAuth;if(!auth?.getCurrent)return;
   const current=await auth.getCurrent();if(!current?.user)return;
   const user=current.user;let p={};
   try{if(auth.client){const result=await auth.client.from('profiles').select('full_name,email,role,avatar_url,avatar_review_status,vtg_user_id').eq('id',user.id).maybeSingle();if(!result.error&&result.data)p=result.data;}}catch(e){console.warn('VTG profile details unavailable; using signed-in account details:',e)}
   const name=p.full_name||user.fullName||user.email||'VTG member',email=p.email||user.email||'',role=(p.role||user.role||'member').replaceAll('_',' ');
   const side=document.querySelector('.sidebar,.side');if(!side)return;
   if(side.querySelector('.vtg-sidebar-member-card'))return;
   /* Preserve the dashboard's original grid rail width when the rail is fixed. */
   const gridColumns=side.parentElement?getComputedStyle(side.parentElement).gridTemplateColumns:'';const gridRail=parseFloat(String(gridColumns||'').split(' ')[0]);side.style.setProperty('--vtg-sidebar-width',Math.max(220,gridRail||side.offsetWidth||254)+'px');
   const card=document.createElement('section');card.className='vtg-sidebar-member-card';card.setAttribute('aria-label','Your profile');
   const photo=p.avatar_url?'<img class="vtg-smc-photo" src="'+esc(p.avatar_url)+'" alt="'+esc(name)+' profile picture">':'<div class="vtg-smc-fallback" aria-label="'+esc(name)+'">'+esc(initials(name))+'</div>';
   const userId=p.vtg_user_id||user.vtgUserId||'VTG ID pending';
   card.innerHTML=photo+'<div class="vtg-smc-user-id">'+esc(userId)+'</div><div class="vtg-smc-name">'+esc(name)+'</div><div class="vtg-smc-meta vtg-smc-email">'+esc(email)+'</div><div class="vtg-smc-meta vtg-smc-role">'+esc(role)+'</div>'+(p.avatar_review_status==='pending'?'<div class="vtg-smc-status">Photo awaiting admin approval</div>':p.avatar_review_status==='rejected'?'<div class="vtg-smc-status">Last photo was not approved</div>':'');
   const existingAvatar=document.getElementById('avatar');
   const picture=card.querySelector('.vtg-smc-photo,.vtg-smc-fallback');
   if(existingAvatar){picture?.classList.add('is-editable');picture?.addEventListener('click',()=>existingAvatar.click());existingAvatar.setAttribute('aria-hidden','true');}
   const brand=side.querySelector(':scope > .brand');
   if(brand){brand.insertAdjacentElement('afterend',card);brand.hidden=true;}
   else side.insertBefore(card,side.firstChild);
   // Remove the former bottom identity block; keep its original avatar node alive
   // (its click handler opens the approved photo upload flow).
   const oldProfile=side.querySelector(':scope > .profile');if(oldProfile){oldProfile.style.display='none';oldProfile.setAttribute('aria-hidden','true');}
   // Give the sidebar a true fixed identity area and one independently scrollable
   // navigation/functions area. Dashboard sidebars render their groups as direct
   // children rather than inside a nav element, so normalize that structure here.
   let functions=side.querySelector(':scope > .vtg-sidebar-functions');
   if(!functions){
    functions=document.createElement('nav');functions.className='vtg-sidebar-functions';functions.setAttribute('aria-label','Dashboard functions');
    const movable=Array.from(side.children).filter(node=>node!==card&&node!==brand&&node!==oldProfile&&!node.classList.contains('vtg-sidebar-functions'));
    movable.forEach(node=>functions.appendChild(node));
    side.appendChild(functions);
   }
   if(String(role).toLowerCase()==='admin'){
    const nav=side.querySelector(':scope > nav,:scope > .nav,.sidebar nav,.side nav');
    if(nav){
     let group=nav.querySelector('[data-group="account"]')?.parentElement;
     if(!group){group=document.createElement('div');group.className='vtg-account-nav-group';nav.appendChild(group);}
     const toggle=group.querySelector('[data-group="account"]');
     if(toggle){const label=toggle.querySelector('span:not([aria-hidden="true"]):not(.chev)')||toggle.querySelector('span:nth-child(2)');if(label)label.textContent='Account Management';}
     else group.innerHTML='<button type="button" class="groupBtn vtg-account-group-toggle" data-group="account" aria-expanded="false"><span aria-hidden="true">⚙</span><span>Account Management</span><span class="chev" aria-hidden="true">⌄</span></button><div class="items closed" data-items="account"></div>';
     let items=group.querySelector('[data-items="account"]');
     if(!items){items=document.createElement('div');items.className='items closed';items.dataset.items='account';group.appendChild(items);}
     if(toggle&&!toggle.dataset.vtgAccountToggleReady){toggle.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));items.classList.toggle('closed',!open);});toggle.dataset.vtgAccountToggleReady='true';}
     if(!items.querySelector('.vtg-admin-account-action')){
      const deactivate=document.createElement('button');deactivate.type='button';deactivate.className='vtg-account-action vtg-admin-account-action';deactivate.textContent='Deactivate account';
      const remove=document.createElement('button');remove.type='button';remove.className='vtg-account-action vtg-delete-action vtg-admin-account-action';remove.textContent='Delete account';
      items.append(deactivate,remove);
      const explain=()=>{const d=document.createElement('dialog');d.className='vtg-account-delete-dialog';d.innerHTML='<h2>Administrator account protection</h2><p>Administrator accounts cannot be deactivated or deleted from their own session. This protects platform ownership and prevents the administrator workspace from being left without an authorised owner. Arrange an ownership and access handover with VTG management first.</p><div class="vtg-delete-actions"><button type="button" class="vtg-delete-cancel">Close</button></div>';document.body.appendChild(d);d.querySelector('button').addEventListener('click',()=>d.close());d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();};
      deactivate.addEventListener('click',explain);remove.addEventListener('click',explain);
     }
    }
   }
   if(String(role).toLowerCase()!=='admin'){
    const dialog=document.createElement('dialog');dialog.className='vtg-account-delete-dialog';dialog.setAttribute('aria-labelledby','vtg-delete-title');
    dialog.innerHTML='<h2 id="vtg-delete-title">Request account deletion</h2><p>Submitting this request asks VTG to close your account. The team must first review outstanding orders, quotations, payments, shipments, compliance documents and records that may legally need to be retained. <strong>Your account will not be deleted immediately.</strong></p><label>Reason (optional)<textarea rows="3" maxlength="1000" name="reason" placeholder="Tell us why you would like to close your account"></textarea></label><label>Type DELETE to confirm<input name="confirmation" autocomplete="off" spellcheck="false" placeholder="DELETE"></label><div class="vtg-account-delete-status" role="status" aria-live="polite"></div><div class="vtg-delete-actions"><button type="button" class="vtg-delete-cancel">Cancel</button><button type="button" class="vtg-delete-confirm">Submit deletion request</button></div>';
    document.body.appendChild(dialog);
    const cancel=dialog.querySelector('.vtg-delete-cancel'),confirm=dialog.querySelector('.vtg-delete-confirm'),status=dialog.querySelector('.vtg-account-delete-status'),confirmation=dialog.querySelector('[name="confirmation"]'),reason=dialog.querySelector('[name="reason"]');
    cancel.addEventListener('click',()=>dialog.close());
    confirm.addEventListener('click',async()=>{
     if(confirmation.value.trim()!=='DELETE'){status.textContent='Please type DELETE exactly to confirm.';confirmation.focus();return;}
     if(!auth.client?.functions?.invoke){status.textContent='Account services are unavailable. Please contact VTG support.';return;}
     confirm.disabled=true;status.textContent='Submitting your request securely…';
     try{
      const result=await auth.client.functions.invoke('vtg-account-deletion',{body:{confirmation:'DELETE',reason:reason.value}});
      if(result.error)throw new Error(result.error.message||'Request could not be submitted.');
      const data=result.data||{};if(!data.ok)throw new Error(data.error||'Request could not be submitted.');
      status.textContent=data.message||'Your request has been received.';
      confirm.textContent='Request submitted';
      setTimeout(()=>dialog.close(),2600);
     }catch(error){status.textContent=error.message||'Unable to submit your request. Please try again.';confirm.disabled=false;}
    });
   }
   // Place account controls in the expandable left navigation, not inside the profile card.
   if(String(role).toLowerCase()!=='admin'){
    const nav=side.querySelector(':scope > nav,:scope > .nav,.sidebar nav,.side nav');
    if(nav){
     const group=document.createElement('div');group.className='vtg-account-nav-group';
     group.innerHTML='<button type="button" class="groupBtn vtg-account-group-toggle" data-group="account-management" aria-expanded="false"><span aria-hidden="true">⚙</span><span>Account Management</span><span class="chev" aria-hidden="true">⌄</span></button><div class="items closed" data-items="account-management"><button type="button" class="vtg-account-action vtg-deactivate-action">Deactivate account</button><button type="button" class="vtg-account-action vtg-delete-action">Delete account</button></div>';
     nav.appendChild(group);
     const accountToggle=group.querySelector('[data-group="account-management"]'),accountItems=group.querySelector('[data-items="account-management"]');
     accountToggle.addEventListener('click',()=>{const open=accountToggle.getAttribute('aria-expanded')!=='true';accountToggle.setAttribute('aria-expanded',String(open));accountItems.classList.toggle('closed',!open);});
     const deleteAction=group.querySelector('.vtg-delete-action');
     deleteAction.addEventListener('click',()=>{status.textContent='';confirmation.value='';reason.value='';dialog.showModal();});
     const deactivateDialog=document.createElement('dialog');deactivateDialog.className='vtg-account-delete-dialog';deactivateDialog.setAttribute('aria-labelledby','vtg-deactivate-title');
     deactivateDialog.innerHTML='<h2 id="vtg-deactivate-title">Deactivate your VTG account?</h2><p>Deactivation will immediately suspend sign-in and access to this account. Your trade history and records will be retained. You will need VTG support to restore access.</p><label>Type DEACTIVATE to confirm<input name="deactivate-confirmation" autocomplete="off" spellcheck="false" placeholder="DEACTIVATE"></label><p class="vtg-account-delete-status" role="status" aria-live="polite"></p><div class="vtg-delete-actions"><button type="button" class="vtg-delete-cancel">Cancel</button><button type="button" class="vtg-delete-confirm">Deactivate account</button></div>';
     document.body.appendChild(deactivateDialog);
     const deactivateInput=deactivateDialog.querySelector('[name="deactivate-confirmation"]'),deactivateStatus=deactivateDialog.querySelector('.vtg-account-delete-status'),deactivateConfirm=deactivateDialog.querySelector('.vtg-delete-confirm');
     group.querySelector('.vtg-deactivate-action').addEventListener('click',()=>{deactivateInput.value='';deactivateStatus.textContent='';deactivateDialog.showModal();});
     deactivateDialog.querySelector('.vtg-delete-cancel').addEventListener('click',()=>deactivateDialog.close());
     deactivateConfirm.addEventListener('click',async()=>{
      if(deactivateInput.value.trim()!=='DEACTIVATE'){deactivateStatus.textContent='Please type DEACTIVATE exactly to confirm.';deactivateInput.focus();return;}
      if(!auth.client?.functions?.invoke){deactivateStatus.textContent='Account services are unavailable. Please contact VTG support.';return;}
      deactivateConfirm.disabled=true;deactivateStatus.textContent='Deactivating your account securely…';
      try{
       const result=await auth.client.functions.invoke('vtg-account-deactivation',{body:{confirmation:'DEACTIVATE'}});
       if(result.error)throw new Error(result.error.message||'Your account could not be deactivated.');
       const data=result.data||{};if(!data.ok)throw new Error(data.error||'Your account could not be deactivated.');
       deactivateStatus.textContent=data.message||'Your account has been deactivated.';
       await auth.client.auth.signOut({scope:'local'}).catch(()=>{});
       setTimeout(()=>location.replace('/frontend-v3.html'),900);
      }catch(error){deactivateStatus.textContent=error.message||'Unable to deactivate your account. Please try again.';deactivateConfirm.disabled=false;}
     });
    }
   }
   // The header is reserved for navigation and controls, not personal identifiers.
   document.querySelectorAll('.topbar .vtg-profile-identity,.topbar .vtg-buyer-header-profile,.topbar .vtg-uid,.vf-controls .vtg-uid').forEach(n=>n.remove());
  }catch(e){console.warn('VTG sidebar profile layout unavailable:',e)}
 }
 addStyle();if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
 setTimeout(()=>document.querySelectorAll('.topbar .vtg-profile-identity,.topbar .vtg-buyer-header-profile,.topbar .vtg-uid,.vf-controls .vtg-uid').forEach(n=>n.remove()),1200);
})();
