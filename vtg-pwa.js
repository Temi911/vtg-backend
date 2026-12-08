/* VTG install support: the installed app uses the standalone patterned V mark. */
(function(){
  if(!('serviceWorker' in navigator)) return;
  window.addEventListener('load',function(){
    navigator.serviceWorker.register('/vtg-sw.js',{scope:'/'}).catch(function(error){
      console.warn('VTG app install support could not register its service worker.',error);
    });
  });
})();