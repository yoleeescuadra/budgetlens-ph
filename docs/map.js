import * as L from './map-vendor/dist/leaflet-src.esm.js';
const assets=new URL('./map-vendor/',import.meta.url);
const sheet=document.createElement('link');
sheet.rel='stylesheet';sheet.href=new URL('dist/leaflet.css',assets);
document.head.append(sheet);
const ms=document.createElement('link');
ms.rel='stylesheet';ms.href=new URL('map.css',assets);document.head.append(ms);

export function initMap(el,{onPin}={}) {
  el.classList.add('bl-map');
  const map=L.map(el,{scrollWheelZoom:false,attributionControl:false,zoomControl:false,maxZoom:16,minZoom:5}).setView([11.4,124.97],8);
  map.createPane('satelliteImagery').style.zIndex='425';
  L.control.scale({imperial:false,position:'bottomleft'}).addTo(map);
  const attribution=L.control.attribution({prefix:false}).addTo(map);
  attribution.addAttribution('Land outline: <a href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth</a>');
  const markers=L.layerGroup().addTo(map);
  const local=L.geoJSON(null,{interactive:false,style:{color:'#789088',weight:1,fillColor:'#34564c',fillOpacity:0.95}}).addTo(map);
  const control=document.createElement('div');
  control.className='bl-map-control';
  const mount=el.closest('#map-frame')?.querySelector('.map-actions');
  if(mount) mount.append(control); else el.after(control);
  const select=document.createElement('select');
  select.className='bl-map-mode';
  select.setAttribute('aria-label','Map background');
  select.innerHTML='<option value="coastline">Coastline</option><option value="street">Street map</option>';
  const zoomOut=document.createElement('button'), zoomIn=document.createElement('button'), reset=document.createElement('button');
  for(const [btn,label,content] of [[zoomOut,'Zoom out','−'],[zoomIn,'Zoom in','+'],[reset,'Recenter map on current results','Recenter']]){
    btn.type='button'; btn.className='bl-map-btn';btn.setAttribute('aria-label',label);btn.textContent=content;
  }
  zoomOut.onclick=()=>map.zoomOut();
  zoomIn.onclick=()=>{if(map.getZoom()<(el.clientWidth<500?15:16))map.zoomIn();};
  reset.onclick=()=>focusBounds();
  const status=document.createElement('span');
  status.className='bl-map-status';status.setAttribute('role','status');
  control.append(select,zoomOut,zoomIn,reset,status);
  let mode='coastline', loads=0, landReady=true, satellite=null, userMode=false;
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',maxZoom:16,keepBuffer:1});
  const setMode=(next,message='')=>{
    mode=next;select.value=next;
    tiles.remove();satellite?.remove();
    if(!map.hasLayer(local))local.addTo(map);
    if(next==='street'){loads=0;status.textContent='Loading streets';tiles.addTo(map)}
    else if(next==='satellite'&&satellite){status.textContent='Leyte imagery only';satellite.addTo(map)}
    else status.textContent=message||(!landReady?'Background unavailable; pins still work':'');
  };
  select.onchange=()=>{userMode=true;setMode(select.value)};
  tiles.on('tileload',()=>{loads++;if(mode==='street'){status.textContent='';if(map.hasLayer(local))local.remove()}});
  tiles.on('tileerror',()=>{if(mode==='street'&&loads===0)setMode('coastline','Street layer unavailable')});
  fetch(new URL('visayas-land.geojson',assets)).then(r=>{if(!r.ok)throw Error();return r.json()}).then(g=>local.addData(g)).catch(()=>{landReady=false;if(mode==='coastline')status.textContent='Background unavailable; pins still work'});
  fetch(new URL('leyte-satellite.json',assets)).then(r=>{if(!r.ok||!(r.headers.get('content-type')||'').includes('json'))return null;return r.json()}).then(g=>{
    if(!g||!Array.isArray(g.bounds))return;
    satellite=L.imageOverlay(new URL('leyte-satellite.webp',assets).href,g.bounds,{pane:'satelliteImagery',interactive:false,attribution:'<a href="https://dataspace.copernicus.eu/">Contains modified Copernicus Sentinel data (2025)</a>'});
    satellite.on('error',()=>{if(mode==='satellite')setMode('coastline','Satellite unavailable')});
    select.prepend(new Option('Satellite · Leyte','satellite'));
    autoMode();
  }).catch(()=>{});
  const fitOptions={padding:[34,45],maxZoom:16,animate:false};
  let bounds=null, prevAll=null, index=new Map();
  const autoMode=()=>{
    if(userMode||!satellite||!bounds?.isValid())return;
    const covered=satellite.getBounds().contains(bounds);
    if(covered&&mode!=='satellite')setMode('satellite');
    else if(!covered&&mode==='satellite')setMode('coastline');
  };
  const key=(a,b)=>JSON.stringify([a,b]);
  const focusBounds=()=>{if(bounds?.isValid())map.fitBounds(bounds,{...fitOptions,maxZoom:el.clientWidth<500?14:16})};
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
      const marker=L.marker([lat,lon],{icon,title:label,alt:label,keyboard:isSelected,riseOnHover:true,zIndexOffset:isSelected?1000:0}).addTo(markers);
      const trigger=marker.getElement();
      trigger.setAttribute('aria-label',label);
      const activate=()=>onPin?.({lat,lon,links,trigger});
      marker.on('click',activate);
      if(isSelected)trigger.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();e.stopPropagation();activate();}});
    }
    if(!pts.length&&shown.size)pts=[...shown.values()];
    if(fit){bounds=L.latLngBounds(pts);map.invalidateSize({pan:false,animate:false});focusBounds();autoMode()}
  };
  const resize=()=>map.invalidateSize({pan:false,animate:false});
  const observer=new ResizeObserver(()=>{resize();if(bounds?.isValid())focusBounds()});
  observer.observe(el);
  sheet.addEventListener('load',()=>{resize();focusBounds()},{once:true});
  return {render,resize,map};
}
