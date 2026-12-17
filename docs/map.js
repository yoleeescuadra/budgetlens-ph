import * as L from './map-vendor/dist/leaflet-src.esm.js';
const assets=new URL('./map-vendor/',import.meta.url);
const sheet=document.createElement('link');
sheet.rel='stylesheet';sheet.href=new URL('dist/leaflet.css',assets);
document.head.append(sheet);
const ms=document.createElement('link');
ms.rel='stylesheet';ms.href=new URL('map.css',assets);document.head.append(ms);

export function initMap(el,{onPin}={}) {
  el.classList.add('bl-map');
  const map=L.map(el,{scrollWheelZoom:false,attributionControl:false,zoomControl:false,maxZoom:17,minZoom:5}).setView([11.4,124.97],8);
  L.control.zoom({position:'topright'}).addTo(map);
  L.control.scale({imperial:false,position:'bottomleft'}).addTo(map);
  const attribution=L.control.attribution({prefix:false}).addTo(map);
  attribution.addAttribution('Land outline: <a href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth</a>');
  const markers=L.layerGroup().addTo(map);
  const local=L.geoJSON(null,{interactive:false,style:{color:'#789088',weight:1,fillColor:'#34564c',fillOpacity:0.95}}).addTo(map);
  const control=document.createElement('div');
  control.className='bl-map-control';
  const switcher=document.createElement('button');
  switcher.type='button';switcher.className='bl-map-mode';switcher.textContent='Street map';switcher.setAttribute('aria-pressed','false');
  const status=document.createElement('span');
  status.className='bl-map-status';status.setAttribute('role','status');status.textContent='Coastline map';
  control.append(switcher,status);el.append(control);L.DomEvent.disableClickPropagation(control);L.DomEvent.disableScrollPropagation(control);
  fetch(new URL('visayas-land.geojson',assets)).then(r=>{if(!r.ok)throw Error();return r.json()}).then(g=>local.addData(g)).catch(()=>{if(!tilesOn)status.textContent='Map background unavailable · pins still work'});
  const inset=document.createElement('div');
  inset.className='bl-inset'; inset.setAttribute('aria-hidden','true');
  inset.innerHTML='<svg viewBox="0 0 160 130" width="160" height="130"></svg><span>Eastern Visayas</span>';
  el.append(inset);
  const insetSvg=inset.querySelector('svg');
  const project=([lon,lat])=>[12+(lon-122.9)*37,9+(12.9-lat)*33];
  const svgNS='http://www.w3.org/2000/svg';
  fetch(new URL('visayas-land.geojson',assets)).then(r=>r.json()).then(g=>{
    const path=document.createElementNS(svgNS,'path');
    const parts=[];
    const draw=(poly)=>poly.forEach(r=>parts.push('M'+r.map(q=>project(q).map(v=>v.toFixed(1)).join(',')).join('L')+'Z'));
    g.features.forEach(f=>f.geometry.type==='Polygon'?draw(f.geometry.coordinates):f.geometry.coordinates.forEach(draw));
    path.setAttribute('d',parts.join(''));path.setAttribute('class','bl-inset-land');
    insetSvg.prepend(path);
  }).catch(()=>{inset.hidden=true});
  const insetDot=document.createElementNS(svgNS,'circle');
  insetDot.setAttribute('r','4');insetDot.setAttribute('class','bl-inset-dot');insetSvg.append(insetDot);
  let tilesOn=false, failures=0, loads=0;
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',maxZoom:17,keepBuffer:1});
  const setTiles=(next,message)=>{
    tilesOn=next;
    switcher.setAttribute('aria-pressed',String(next));switcher.textContent=next?'Coastline map':'Street map';
    if(next){failures=0;loads=0;status.textContent='Loading street map';tiles.addTo(map)}
    else{tiles.remove();if(!map.hasLayer(local))local.addTo(map);status.textContent=message||'Coastline map'}
  };
  switcher.addEventListener('click',()=>setTiles(!tilesOn));
  tiles.on('tileload',()=>{loads++;if(tilesOn){status.textContent='Street map';if(map.hasLayer(local))local.remove();}});
  tiles.on('tileerror',()=>{failures++;if(tilesOn&&loads===0&&failures>=1)setTiles(false,'Street map unavailable · pins still work')});
  setTiles(true);
  const fitOptions={padding:[42,44],maxZoom:15,animate:false};
  let bounds=null, prevAll=null, index=new Map();
  const key=(a,b)=>JSON.stringify([a,b]);
  const focusBounds=()=>{if(bounds?.isValid())map.fitBounds(bounds,fitOptions)};
  const render=({all,filtered,selectedIds=[],fit=true})=>{
    if(prevAll!==all) {
      index=new Map();
      for(const f of all) f.geometry.coordinates.forEach(([lon,lat],i)=>{
        const k=key(lat,lon), ln=index.get(k)||[];
        ln.push({id:f.properties.region_row,role:i?'End':'Start'});index.set(k,ln);
      });
      prevAll=all;
    }
    markers.clearLayers();
    const selected=new Set(selectedIds.map(Number));
    const filteredIds=new Set(filtered.map(f=>f.properties.region_row));
    const shown=new Map();
    for(const f of all) if(filteredIds.has(f.properties.region_row)||selected.has(f.properties.region_row)){
      for(const [lon,lat] of f.geometry.coordinates)shown.set(key(lat,lon),[lat,lon]);
    }
    let pts=[];
    for(const [k,[lat,lon]] of shown){
      const links=index.get(k), isSelected=links.some(x=>selected.has(x.id));
      if(!selected.size||isSelected)pts.push([lat,lon]);
      const roles=[...new Set((isSelected?links.filter(x=>selected.has(x.id)):links).map(x=>x.role))];
      const type=roles.length>1?'both':roles[0]==='Start'?'start':'end';
      const glyph=type==='both'?'↕':type==='start'?'S':'E';
      const label=roles.join(' and ') + ' pin, '+links.length+(links.length===1?' reference':' references')+'; '+links.map(link=>'row '+link.id).join(', ');
      const icon=L.divIcon({className:'bl-pin bl-pin-'+type+(isSelected?' bl-pin-selected':''),html:'<span>'+glyph+'</span>'+(isSelected&&type!=='both'?'<b class="bl-pin-label">'+(type==='start'?'Start':'End')+'</b>':''),iconSize:[32,36],iconAnchor:[16,35]});
      const marker=L.marker([lat,lon],{icon,title:label,alt:label,riseOnHover:true,zIndexOffset:isSelected?1000:0}).addTo(markers);
      marker.getElement().setAttribute('aria-label',label);
      marker.on('click',()=>onPin?.({lat,lon,links}));
      marker.getElement().addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();e.stopPropagation();onPin?.({lat,lon,links})}});
    }
    if(!pts.length&&shown.size)pts=[...shown.values()];
    inset.hidden=!selected.size||!pts.length;
    if(pts.length){const [x,y]=project([pts.reduce((s,p)=>s+p[1],0)/pts.length,pts.reduce((s,p)=>s+p[0],0)/pts.length]); insetDot.setAttribute('cx',x);insetDot.setAttribute('cy',y);}
    if(fit){bounds=L.latLngBounds(pts);map.invalidateSize({pan:false,animate:false});focusBounds()}
  };
  const resize=()=>map.invalidateSize({pan:false,animate:false});
  const observer=new ResizeObserver(()=>{resize();if(bounds?.isValid())focusBounds()});
  observer.observe(el);
  sheet.addEventListener('load',()=>{resize();focusBounds()},{once:true});
  return {render,resize,map};
}
