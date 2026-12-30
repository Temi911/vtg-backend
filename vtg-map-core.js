/* VTG shared map core — used by the Trade Atlas, the dashboard shipment maps and the workspace Atlas drawer.
 *
 * No API keys are ever needed, and no outside map service is contacted by default:
 *  - Leaflet is served from this site (/vendor/leaflet), with the public CDNs only as a backup.
 *  - The base map is VTG's own vector world map (Natural Earth, public domain, served from /vendor):
 *    countries, borders, ocean and country names, in light and dark, always available.
 *  - Optional street detail (opts.tiles / the "Street detail" switch) loads key-free public tiles:
 *      OpenStreetMap  ->  CARTO (OpenStreetMap data)  ->  OpenStreetMap DE
 */
(function(){
  'use strict';
  if(window.VTGMap)return;
  var BASE='/vendor/leaflet/';
  var GEO='/vendor/world-50m.geojson?v=1';
  var GEO_LITE='/vendor/world-110m.geojson?v=1';
  var PROVIDERS=[
    {name:'OpenStreetMap',url:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',opt:{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'}},
    {name:'CARTO',url:'https://{s}.basemaps.cartocdn.com/{style}/{z}/{x}/{y}{r}.png',opt:{subdomains:'abcd',maxZoom:20,attribution:'&copy; OpenStreetMap contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>'}},
    {name:'OpenStreetMap DE',url:'https://tile.openstreetmap.de/{z}/{x}/{y}.png',opt:{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'}}
  ];
  var COLORS={
    light:{ocean:'#cfe5f1',land:'#f4f0e4',line:'#b7c3cb'},
    dark:{ocean:'#0c2030',land:'#1b3446',line:'#38566b'}
  };
  function theme(){return document.documentElement.getAttribute('data-theme')==='light'?'light':'dark'}

  function loadCss(url){
    return new Promise(function(res,rej){
      var cur=document.querySelector('link[data-vtg-leaflet-css]');
      if(cur){res();return}
      var l=document.createElement('link');l.rel='stylesheet';l.href=url;l.setAttribute('data-vtg-leaflet-css','1');
      l.onload=function(){res()};l.onerror=function(){l.remove();rej(Error('css'))};document.head.appendChild(l);
    });
  }
  function loadJs(url){
    return new Promise(function(res,rej){
      var s=document.createElement('script');s.src=url;
      s.onload=function(){window.L?res():rej(Error('Leaflet missing'))};s.onerror=function(){s.remove();rej(Error('js'))};
      document.head.appendChild(s);
    });
  }
  var leafletPromise=null;
  function ensureLeaflet(){
    if(window.L&&window.L.map)return Promise.resolve(window.L);
    if(leafletPromise)return leafletPromise;
    leafletPromise=loadCss(BASE+'leaflet.css').catch(function(){return loadCss('https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css')})
      .then(function(){return loadJs(BASE+'leaflet.js')})
      .catch(function(){return loadJs('https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js')})
      .then(function(){return window.L})
      .catch(function(e){leafletPromise=null;throw e});
    return leafletPromise;
  }

  var geoPromise=null;
  function loadWorld(){
    function get(u){return fetch(u).then(function(r){if(!r.ok)throw Error('world');return r.json()})}
    if(!geoPromise)geoPromise=get(GEO).catch(function(){return get(GEO_LITE)}).then(function(g){prep(g);return g}).catch(function(){geoPromise=null;return null});
    return geoPromise;
  }
  /* ---- country lookup (point in polygon) + label points, computed once ---- */
  var WORLD=null;
  function ringHas(ring,x,y){var inside=false;for(var i=0,j=ring.length-1;i<ring.length;j=i++){var xi=ring[i][0],yi=ring[i][1],xj=ring[j][0],yj=ring[j][1];if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))inside=!inside}return inside}
  function polyHas(poly,x,y){if(!ringHas(poly[0],x,y))return false;for(var k=1;k<poly.length;k++)if(ringHas(poly[k],x,y))return false;return true}
  function prep(g){
    if(!g||g._prep)return;g._prep=true;
    g.features.forEach(function(f){
      var polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
      var best=null,bestA=-1;
      polys.forEach(function(p){
        var minx=1e9,miny=1e9,maxx=-1e9,maxy=-1e9;
        p[0].forEach(function(c){if(c[0]<minx)minx=c[0];if(c[0]>maxx)maxx=c[0];if(c[1]<miny)miny=c[1];if(c[1]>maxy)maxy=c[1]});
        var a=(maxx-minx)*(maxy-miny);
        p._b=[minx,miny,maxx,maxy];
        if(a>bestA){bestA=a;best=p}
      });
      f._polys=polys;f._area=bestA;
      var b=best._b;f._label=[(b[1]+b[3])/2,(b[0]+b[2])/2];f._bounds=b;
    });
    WORLD=g;
  }
  function countryAt(lat,lng){
    if(!WORLD)return null;
    var x=((lng+180)%360+360)%360-180,y=lat;
    for(var i=0;i<WORLD.features.length;i++){
      var f=WORLD.features[i];
      for(var k=0;k<f._polys.length;k++){
        var p=f._polys[k],b=p._b;
        if(x<b[0]||x>b[2]||y<b[1]||y>b[3])continue;
        if(polyHas(p,x,y))return {name:f.properties.n,bounds:b,area:f._area};
      }
    }
    return null;
  }

  /* Adds the vector world + tile chain to a Leaflet map. Returns {setTheme,status}. */
  function basemap(L,map,opts){
    opts=opts||{};
    var node=map.getContainer();
    var state={tilesOk:false,idx:0,failed:0,layer:null,land:null,timer:null,streets:!!opts.tiles,labels:null};
    function paint(){
      var c=COLORS[theme()];
      node.style.background=c.ocean;
      if(state.land)state.land.setStyle({fillColor:c.land,color:c.line,weight:.7,fillOpacity:1});
    }
    // vector world, always present
    if(!map.getPane('vtgLand')){map.createPane('vtgLand');map.getPane('vtgLand').style.zIndex=190;map.getPane('vtgLand').style.pointerEvents='none';}
    loadWorld().then(function(g){
      if(!g)return;
      state.land=L.geoJSON(g,{pane:'vtgLand',interactive:false,style:{fillColor:COLORS[theme()].land,color:COLORS[theme()].line,weight:.7,fillOpacity:1}}).addTo(map);
      paint();
      addLabels(g);
    });
    function labelCss(){var d=theme()==='light';return d?'color:#34505f;text-shadow:0 0 3px #f4f0e4,0 0 3px #f4f0e4':'color:#a9c4d3;text-shadow:0 0 3px #0c2030,0 0 3px #0c2030'}
    function addLabels(g){
      if(!map.getPane('vtgLabels')){map.createPane('vtgLabels');var lp=map.getPane('vtgLabels');lp.style.zIndex=195;lp.style.pointerEvents='none'}
      var layer=L.layerGroup().addTo(map);state.labels=layer;
      var items=g.features.filter(function(f){return f._area>1.2}).map(function(f){
        var big=f._area>180?0:f._area>40?1:f._area>10?2:3;
        var m=L.marker(f._label,{pane:'vtgLabels',interactive:false,keyboard:false,icon:L.divIcon({className:'vtg-country-label',html:'<span>'+String(f.properties.n).replace(/[<>&]/g,'')+'</span>',iconSize:[0,0]})});
        return {m:m,tier:big};
      });
      function refresh(){
        var z=map.getZoom(),show=z>=6?3:z>=5?3:z>=4?2:z>=3?1:0;
        items.forEach(function(it){var on=it.tier<=show&&(z>=3||it.tier===0);if(on&&!layer.hasLayer(it.m))layer.addLayer(it.m);if(!on&&layer.hasLayer(it.m))layer.removeLayer(it.m)});
      }
      if(!document.getElementById('vtgCountryLabelCss')){var st=document.createElement('style');st.id='vtgCountryLabelCss';st.textContent='.vtg-country-label span{position:absolute;transform:translate(-50%,-50%);white-space:nowrap;font:700 10.5px Manrope,Arial,sans-serif;letter-spacing:.04em;text-transform:uppercase;opacity:.9;pointer-events:none}';document.head.appendChild(st)}
      map.on('zoomend',refresh);refresh();state.labelCss=labelCss;
      node.style.setProperty('--vtg-label','1');
      var sty=document.getElementById('vtgCountryLabelTheme');if(!sty){sty=document.createElement('style');sty.id='vtgCountryLabelTheme';document.head.appendChild(sty)}
      function theming(){sty.textContent='.vtg-country-label span{'+labelCss()+'}'}
      theming();document.addEventListener('vtg:themechange',theming);new MutationObserver(theming).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    }
    // friendly status line (never mentions keys)
    var note=document.createElement('div');
    note.setAttribute('role','status');
    note.style.cssText='position:absolute;z-index:1000;top:10px;left:50%;transform:translateX(-50%);max-width:calc(100% - 100px);padding:6px 10px;border-radius:9px;background:rgba(12,32,48,.82);color:#fff;font:600 11px Manrope,Arial,sans-serif;display:none;pointer-events:none';
    if(getComputedStyle(node).position==='static')node.style.position='relative';
    node.appendChild(note);
    function say(t){if(t){note.textContent=t;note.style.display='block'}else note.style.display='none'}

    function useProvider(i){
      if(state.timer){clearTimeout(state.timer);state.timer=null}
      if(state.layer){map.removeLayer(state.layer);state.layer=null}
      if(i>=PROVIDERS.length){
        say('Street detail is not reachable on this network. Showing the VTG world map.');
        setTimeout(function(){say('')},4000);
        return;
      }
      state.idx=i;state.failed=0;state.tilesOk=false;
      var p=PROVIDERS[i];
      var o=Object.assign({},p.opt);
      var url=p.url;
      if(p.name==='CARTO'){url=url.replace('{style}',theme()==='light'?'light_all':'dark_all')}
      var layer=L.tileLayer(url,o).addTo(map);
      layer.on('tileload',function(){state.tilesOk=true;state.failed=0;if(state.timer){clearTimeout(state.timer);state.timer=null}say('')});
      layer.on('tileerror',function(){
        state.failed++;
        if(!state.tilesOk&&state.failed>=2&&state.layer===layer)useProvider(i+1);
      });
      state.layer=layer;
      /* Some providers return branded error tiles instead of a network error.
         Move on quickly if no genuine tile arrives; the local vector world remains underneath. */
      state.timer=setTimeout(function(){if(!state.tilesOk&&state.layer===layer)useProvider(i+1)},4500);
    }
    function setStreets(on){
      state.streets=!!on;
      if(state.timer){clearTimeout(state.timer);state.timer=null}
      if(on){useProvider(0)}else{if(state.layer){map.removeLayer(state.layer);state.layer=null}say('')}
    }
    if(state.streets)useProvider(0);
    // a provider that worked once but stops (rate limit): try the next one
    var recovery=0;
    map.on('zoomend moveend',function(){recovery=0});
    function setTheme(){
      paint();
      if(state.layer&&PROVIDERS[state.idx].name==='CARTO'){useProvider(state.idx)}
    }
    document.addEventListener('vtg:themechange',setTheme);
    new MutationObserver(setTheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    paint();
    return {setTheme:setTheme,status:say,state:state,setStreets:setStreets};
  }

  window.VTGMap={ensureLeaflet:ensureLeaflet,basemap:basemap,loadWorld:loadWorld,providers:PROVIDERS,countryAt:countryAt};
})();
