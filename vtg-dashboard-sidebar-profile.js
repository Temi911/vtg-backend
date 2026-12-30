/* VTG member dashboard sidebar identity layout. */
(function(){
 'use strict';
 if(window.__vtgSidebarMemberCard)return;window.__vtgSidebarMemberCard=true;
 const css=`/* Keep the member identity and all sidebar navigation legible above dashboard theme styles. */
 @media(min-width:791px){html body .sidebar,html body aside.side,html body .side{position:sticky!important;top:0!important;align-self:start!important;height:100vh!important;height:100dvh!important;min-height:100vh!important;max-height:100vh!important;box-sizing:border-box!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain!important}}

 html body .sidebar,html body aside.side,html body .side{background:#fff!important;color:#000!important;border-right:1px solid #d9dce1!important}
 html[data-skin][data-theme] body .sidebar :is(*,.groupBtn[aria-expanded="true"],.items a.active,.nav-btn.active,.navbtn.active){color:#000!important;font-weight:700!important}
 html body .sidebar :is(.brand strong,.profile strong,.sidebarBottom strong,.sidebar-bottom strong,.vtg-smc-name){color:#000!important;font-size:14px!important;font-weight:800!important}
 html body .sidebar :is(.brand small,.workspace-tag,.label,.navLabel,.navlabel,.nav-label,.sidebar-bottom p,.sidebar-bottom a,.profile small,.sidebarBottom p){color:#000!important;font-size:12.5px!important;font-weight:750!important}
 html body .sidebar :is(.groupBtn,.navgroup-toggle,.nav button,.nav a,.nav-btn,.navbtn){color:#000!important;font-size:14px!important;font-weight:800!important;line-height:1.4!important;padding:10px 11px!important}
 html body .sidebar :is(.items a,.navgroup a,.navitem,.nav-link){color:#000!important;font-size:13.5px!important;font-weight:750!important;line-height:1.4!important;padding:9px 9px!important}
 html body .sidebar svg{color:#000!important;stroke:#000!important;stroke-width:2.25!important}
 .vtg-sidebar-member-card{display:flex;flex-direction:column;align-items:center;text-align:center;gap:9px;padding:14px 8px 13px;margin:0 0 9px;border-bottom:1px solid #d9dce1;color:#000;min-width:0}
 .vtg-sidebar-member-card .vtg-smc-photo,.vtg-sidebar-member-card .vtg-smc-fallback{width:100px;height:100px;flex:0 0 100px;border-radius:50%;object-fit:cover;display:grid;place-items:center;background:#f1f3f5;color:#000;font-size:26px;font-weight:850;border:3px solid #d9dce1;box-shadow:0 4px 16px #0002}
 .vtg-sidebar-member-card .vtg-smc-user-id{font-size:13px;font-weight:850;letter-spacing:.02em;color:#000;line-height:1.35;overflow-wrap:anywhere;max-width:100%}
 .vtg-sidebar-member-card .vtg-smc-name{font-size:14px;font-weight:850;color:#000;line-height:1.4;overflow-wrap:anywhere;max-width:100%}
 .vtg-sidebar-member-card .vtg-smc-meta{font-size:12.5px;font-weight:750;color:#000;line-height:1.45;overflow-wrap:anywhere;max-width:100%}
 .vtg-sidebar-member-card .vtg-smc-status{font-size:12.5px;font-weight:750;color:#000;line-height:1.45}
 .vtg-sidebar-member-card .vtg-smc-photo.is-editable,.vtg-sidebar-member-card .vtg-smc-fallback.is-editable{cursor:pointer}
 .vtg-sidebar-member-card .vtg-smc-photo.is-editable:hover{outline:3px solid #0003;outline-offset:3px}
 .sidebar>.brand,.side>.brand{display:none!important}
 .sidebar>.profile{display:none!important}
 @media(max-width:680px){.vtg-sidebar-member-card{padding:14px 8px 12px}.vtg-sidebar-member-card .vtg-smc-photo,.vtg-sidebar-member-card .vtg-smc-fallback{width:88px;height:88px;flex-basis:88px}}
 `;

 const addStyle=()=>{if(document.getElementById('vtg-sidebar-member-card-style'))return;const s=document.createElement('style');s.id='vtg-sidebar-member-card-style';s.textContent=css;document.head.append(s)};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const initials=s=>String(s||'VTG').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'V';
 async function start(){
  try{
   const ready=window.VTG_AUTH_READY;const auth=ready?await ready:window.VTGAuth;if(!auth?.getCurrent)return;
   // A dashboard must never retain a rendered identity after Supabase ends the session.
   if(auth.client?.auth?.onAuthStateChange){auth.client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||(event==='TOKEN_REFRESHED'&&!session)){document.querySelectorAll('.vtg-sidebar-member-card').forEach(node=>node.remove());document.querySelectorAll('.sidebar>.profile,.side>.profile').forEach(node=>node.remove());location.replace('/signin.html?reason=session-ended');}});}
   const current=await auth.getCurrent();if(!current?.user){document.querySelectorAll('.vtg-sidebar-member-card').forEach(node=>node.remove());location.replace('/signin.html?reason=session-expired');return;}
   const user=current.user;let p={};
   try{if(auth.client){const result=await auth.client.from('profiles').select('full_name,email,role,avatar_url,avatar_review_status,vtg_user_id').eq('id',user.id).maybeSingle();if(!result.error&&result.data)p=result.data;}}catch(e){console.warn('VTG profile details unavailable; using signed-in account details:',e)}
   const name=p.full_name||user.fullName||user.email||'VTG member',email=p.email||user.email||'',role=(p.role||user.role||'member').replaceAll('_',' ');
   const side=document.querySelector('.sidebar,.side');if(!side)return;
   if(side.querySelector('.vtg-sidebar-member-card'))return;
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
   if(String(role).toLowerCase()==='admin'){
    const nav=side.querySelector(':scope > nav,:scope > .nav,.sidebar nav,.side nav');
    if(nav){
     let group=nav.querySelector('[data-group="account"]')?.parentElement;
     if(!group){group=document.createElement('div');group.className='vtg-account-nav-group';nav.appendChild(group);}
     let toggle=group.querySelector('[data-group="account"]');
     if(toggle){const label=toggle.querySelector('span:not([aria-hidden="true"]):not(.chev)')||toggle.querySelector('span:nth-child(2)');if(label)label.textContent='Account Management';}
     else group.innerHTML='<button type="button" class="groupBtn vtg-account-group-toggle" data-group="account" aria-expanded="false"><span aria-hidden="true">⚙</span><span>Account Management</span><span class="chev" aria-hidden="true">⌄</span></button><div class="items closed" data-items="account"></div>';
     toggle=group.querySelector('[data-group="account"]');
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
