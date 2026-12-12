/* VTG loader: the patterned V mark is the sole loading indicator. */
(function(){
'use strict';
if(window.VTGLoader)return;
let n=0;
const PATH='M7 10H31L51 76L72 10H96L65 101H39Z';
const PAT='<pattern id="ID" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="#a20d12"/><path d="M11 2L19 11L11 20L3 11Z" fill="none" stroke="#ef9a88" stroke-width="1.7"/><path d="M11 6L15 11L11 16L7 11Z" fill="none" stroke="#f5c0a9" stroke-width="1.1"/><circle cx="11" cy="11" r="1.5" fill="#f3b49f"/><path d="M1 1L5 5M17 17L21 21M21 1L17 5M5 17L1 21" stroke="#d95545" stroke-width="1"/></pattern>';
function vSvg(full){
 const id='vtgv'+(++n);
 return '<svg translate="no" class="notranslate vtg-loader-v '+(full?'vtg-loader-full':'vtg-loader-mark')+'" viewBox="-22 -18 147 147" aria-hidden="true" focusable="false"><defs>'+PAT.replace('ID',id+'p')+'<clipPath id="'+id+'c"><path d="'+PATH+'"/></clipPath></defs>'
  +'<g clip-path="url(#'+id+'c)"><rect x="0" y="0" width="105" height="110" fill="url(#'+id+'p)"/></g><path d="'+PATH+'" fill="none" stroke="#b51a18" stroke-width="1.5"/>'
  +'<g class="vtg-loader-orbit"><circle cx="51.5" cy="55.5" r="62" fill="none" stroke="#b51a18" stroke-width="1.5" opacity=".3"/><circle cx="51.5" cy="-6.5" r="4.5" fill="#b51a18" stroke="#f5c0a9" stroke-width="1.5"/></g></svg>';

}
function logoSvg(){return vSvg(true);}
function inline(){return '<span class="vtg-loader-inline" data-vtg-loader role="status" aria-label="Loading">'+vSvg(false)+'</span>';}
let overlay=null;
function show(){
 hide();
 overlay=document.createElement('div');overlay.className='vtg-loader';overlay.setAttribute('role','status');overlay.setAttribute('aria-label','Loading');overlay.setAttribute('aria-live','polite');
 overlay.innerHTML=logoSvg();
 (document.body||document.documentElement).append(overlay);return overlay;
}
function hide(){if(overlay){overlay.remove();overlay=null;}}
/* Replace textual loading placeholders with the animated V mark only. */
const LOADING=/^\s*(loading|please wait|confirming|uploading|sending|verifying|processing|submitting|saving|checking|retrieving|syncing|connecting|authorizing|authenticating|fetching|refreshing|deactivating|signing in|opening|creating|updating|deleting|publishing|downloading|preparing|generating|searching|validating|approving|completing|initializing|initialising)\b[^\n]{0,110}$/i;
const SKIP='button,input,select,option,textarea,script,style,title,label,a,[data-vtg-loader],.vtg-loader,.vtg-loader-inline,[contenteditable]';
function upgrade(el){
 if(!el||el.nodeType!==1||el.children.length||el.closest(SKIP))return;
 const t=el.textContent;if(!t||t.length>110||!LOADING.test(t))return;
 el.innerHTML=inline();
}
function scan(root){
 if(!root||root.nodeType!==1)return;
 if(!root.children.length)upgrade(root);
 root.querySelectorAll('p,div,span,td,li,small,h3,h4,em').forEach(upgrade);
 root.querySelectorAll('.spinner,.loading-spinner,.loading-indicator,.loading-dots,.loader-spinner,[data-loading-spinner],[aria-label="Loading"],[aria-label="Processing"]').forEach(el=>{
  if(el.closest('.vtg-loader,.vtg-loader-inline,[data-vtg-loader]'))return;
  el.outerHTML=inline();
 });
}
function start(){
 scan(document.body);
 new MutationObserver(list=>{for(const m of list){
  if(m.type==='characterData'){upgrade(m.target.parentElement);continue;}
  m.addedNodes.forEach(node=>{if(node.nodeType===1)scan(node);else if(node.nodeType===3)upgrade(node.parentElement);});
  if(m.type==='childList'&&m.target.nodeType===1&&!m.target.children.length)upgrade(m.target);
 }}).observe(document.body,{childList:true,subtree:true,characterData:true});
}
window.VTGLoader={show,hide,inline,markup:logoSvg};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else if(document.body)start();
})();
