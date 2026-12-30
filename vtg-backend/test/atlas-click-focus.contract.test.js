const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,'..','..',f),'utf8');
test('base map is self-hosted: street tiles load only when switched on',()=>{
  const c=read('vtg-map-core.js');
  assert.ok(c.includes('/vendor/world-50m.geojson'));
  assert.ok(/streets:!!opts\.tiles/.test(c));
  assert.ok(/if\(state\.streets\)useProvider\(0\)/.test(c));
  const g=JSON.parse(read('vendor/world-50m.geojson'));assert.ok(g.features.length>200);
});
test('clicking the globe or the map zooms both and shows place information',()=>{
  const h=read('trade-atlas.html');
  assert.ok(h.includes('.onGlobeClick('));
  assert.ok(/map\.on\('click'/.test(h));
  assert.ok(h.includes('function focusPlace'));
  assert.ok(h.includes('id="placeCard"')&&h.includes('id="globeMode"'));
  const s=read('vtg-space.js');assert.ok(/setMode:setMode/.test(s));
});
