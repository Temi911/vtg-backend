/* VTG user IDs remain available to authenticated services, but are intentionally not rendered in dashboard UI. */
(function(){
 'use strict';
 function removeVisibleIds(){document.querySelectorAll('.vtg-uid,[data-vtg-uid-chip]').forEach(node=>node.remove());}
 removeVisibleIds();
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',removeVisibleIds,{once:true});
 const observer=new MutationObserver(removeVisibleIds);observer.observe(document.documentElement,{childList:true,subtree:true});
})();
(function(){if(window.__vtgImgFbL)return;window.__vtgImgFbL=1;var s=document.createElement('script');s.src='/vtg-img-fallback.js?v=20261128-1';s.defer=true;(document.head||document.documentElement).appendChild(s);})();
