import { filterEntries, provinceLabel, stableId, parseHash, summarize, pesos } from './model.js';

const panel = document.querySelector('#panel');
const stage = document.querySelector('#content');
const frame = document.querySelector('#map-frame');
const notice = document.querySelector('#notice');
const label = document.querySelector('#map-label');
const overview = document.querySelector('#overview');
const region = document.querySelector('#regional-context');
const fullMap = document.querySelector('#full-map');
const mapHome = document.querySelector('#map-home');
const lens = './editorial/';
const evidence = document.querySelector('#evidence');
const dataPath = './data/Eastern_Visayas_Farm_Roads_FY2026';
const publishedPdf = './data/DBM-FMR-source.pdf';
const row = f => Number(f.properties.region_row);
const placeholders = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => placeholders[c]);
const fmt = new Intl.NumberFormat('en-PH');
const short = n => n >= 1e6 ? '₱' + new Intl.NumberFormat('en-PH', {maximumFractionDigits:3}).format(n/1e6) + 'M' : pesos(n);
let all = [], byId = new Map(), map, state, totals, design, pin = null, searchFocus=false;
let evidenceTrigger, mapTrigger, mapLoad;
const globalQuery = document.querySelector('#global-query');
let filters = { query:'', province:'', work:'' };
let noticeTimeout;
function hint(text) {
  clearTimeout(noticeTimeout); notice.textContent=text;
  noticeTimeout=setTimeout(()=>{ notice.textContent=''; },3200);
}
async function copy(value) {
  try { await navigator.clipboard.writeText(value); hint('Link copied'); }
  catch {
    const field=document.createElement('input'); field.className='copy-value'; field.readOnly=true;
    field.value=value; field.setAttribute('aria-label','Link to copy');
    panel.querySelector('.panel-inner').append(field); field.focus(); field.select();
    hint('Select and copy the link');
  }
}
const canonical = p => new URL(p, location.href).href;
const btn = (name, href) => '<a class="btn" href="'+href+'">'+name+'</a>';
const source = entries => {
  if(!entries.length) return '';
  const p=entries[0].properties;
  const rows=entries.map(f=>f.properties.project_row_on_page);
  return '<div class="source-card"><a href="'+esc(p.source_url)+'" target="_blank" rel="noopener">Check the original budget</a>'+
    '<p>DBM PDF page '+p.pdf_page+' · '+(rows.length===1?'Project row ':'Project rows ')+rows.join(' and ')+'</p>'+
    '<div class="buttons"><button class="btn" type="button" data-copy="'+esc(p.source_url)+'">Copy budget link</button><a class="btn" href="'+publishedPdf+'#page='+p.pdf_page+'" target="_blank" rel="noopener">Open saved PDF</a></div></div>';
};
function card(f) {
  const p=f.properties;
  return '<a class="entry" href="#'+stableId(f)+'" id="entry-link-'+row(f)+'"><span class="badge" aria-label="Region row '+row(f)+'">'+row(f)+'</span><span><strong>'+esc(p.locality_label)+'</strong><small>'+esc(p.location_short)+'</small>'+(state?.view==='explore' && totals?.matchingGroups.some(group=>group.includes(f))?'<span class="match-badge">Shared coordinates</span>':'')+'</span><span class="money" aria-label="'+esc(pesos(p.appropriation_php))+'">'+esc(short(p.appropriation_php))+'</span></a>';
}
function ensureMap() {
  if (mapLoad) return mapLoad;
  const host = document.querySelector('#map');
  host.innerHTML = '<p class="map-feedback" role="status">Loading the interactive map…</p>';
  mapLoad = import('./map.js').then(({initMap}) => {
    host.replaceChildren();
    map = initMap(host, {onPin: info => { pin=info; renderPin(info); }});
    updateMap();
  }).catch(() => {
    host.innerHTML = '<p class="map-feedback" role="status">Interactive map unavailable. You can still search the entries and check the budget records.</p>';
    frame.querySelector('.map-actions').replaceChildren();
  });
  return mapLoad;
}
function updateMap(fit=true) {
  if(!map || !state || state.view==='methods' || (state.view==='compare' && !fullMap.open)) return;
  const filtered=state.view==='explore' ? filterEntries(all,filters) : all.filter(f=>state.ids.includes(row(f)));
  label.innerHTML='<span aria-hidden="true">●</span> '+esc(state.view==='explore' ? (filters.province || 'Eastern Visayas') : (filtered[0] ? provinceLabel(filtered[0]) : 'Eastern Visayas'));
  map.resize(); map.render({all,filtered,selectedIds:state.ids,fit});
}
const searchIcon='<svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6"/></svg>';
const expandIcon='<svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/></svg>';
const information='<span class="info-symbol" aria-hidden="true">ⓘ</span>';
function comparison() {
  const group=state.ids.map(id=>byId.get(id)).filter(Boolean);
  const entry=f=>{
    const p=f.properties;
    return '<a class="compare-entry" href="#'+stableId(f)+'"><strong>'+esc(p.locality_label)+'</strong><span class="compare-money" aria-label="'+esc(pesos(p.appropriation_php))+'">'+esc(short(p.appropriation_php))+'</span><b>'+esc(p.work)+'</b><span class="road">'+esc(p.location_short.replace('Kadaohan-San Jose Sitio Hubas','Kadaohan–San Jose, Sitio Hubas'))+'</span></a>';
  };
  return '<p class="eyebrow lead-eyebrow">Leyte <span>/</span> FY 2026 <span>/</span> Farm-to-market roads</p><h1 id="view-title" tabindex="-1">Two road entries list the same coordinates</h1>'+
    '<div class="ledger">'+group.map(entry).join('')+'</div>'+
    '<div class="proof-actions"><button class="btn primary" id="read-evidence" type="button">'+searchIcon+'<span>Read both entries</span></button><a class="official" href="'+esc(group[0]?.properties.source_url)+'" target="_blank" rel="noopener"><strong>Open DBM PDF ↗</strong><small>Page 79, rows 3–4</small></a></div>'+
    '<p class="plain-caveat">'+information+'<span>These are budget allocations, not proof of what was built or paid for.</span></p>'+
    '<p class="mobile-finding"><strong>Only '+group.length+' of '+totals.entries+'</strong> Eastern Visayas entries share both points.</p>';
}
function renderOverview() {
  const group=totals.matchingGroups.find(g=>state.ids.every(id=>g.some(f=>row(f)===id)));
  const matches=new Set(group?.map(row)??[]);
  const mapView=(v,klass)=>{
    const [,,w,h]=v.viewBox;
    const marker=(type,xy)=>{
      const [x,y]=xy;return '<div class="overview-pin pin-'+type+'" style="--pin-x:'+x/w*100+'%;--pin-y:'+y/h*100+'%"><button class="pin-point" type="button" data-overview-pin="'+type+'" aria-label="Shared '+type+'" aria-expanded="false" aria-controls="overview-coordinate-'+type+'"></button><div class="pin-caption" aria-hidden="true"><strong>Shared '+type+'</strong></div></div>';
    };
    return '<div class="overview-map '+klass+'" style="--ratio:'+w+'/'+h+'"><img width="'+w+'" height="'+h+'" src="'+lens+esc(v.file)+'" alt="Terrain and existing streets around the two budget points in Leyte"><span class="map-place">⌖ &nbsp; Leyte, PH</span><span class="map-north" aria-label="North">N<br>▲</span>'+marker('end',v.endXY)+marker('start',v.startXY)+'<span class="overview-scale" aria-label="Scale: 200 metres" style="--bar:'+v.bar200mPixels/w*100+'%"><span aria-hidden="true">200 m</span></span><button class="full-map-button icon-button" type="button" data-full-map aria-label="Full map">'+expandIcon+'<span>Full map</span></button></div>';
  };
  overview.innerHTML='<figure class="editorial-map">'+design.views.map((v,i)=>mapView(v,i?'overview-mobile':'overview-desktop')).join('')+
    '<figcaption><span>Listed endpoints only. No route shown.</span><span><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> <span aria-hidden="true">·</span> USGS terrain</span></figcaption></figure>'+
    '<dl class="overview-coordinates" id="overview-coordinates" aria-label="Shared budget coordinates" hidden>'+
    [['start',design.startLatLon],['end',design.endLatLon]].map(([type,ll])=>'<div id="overview-coordinate-'+type+'" hidden><dt>Shared '+type+'</dt><dd>'+esc(ll.join(', '))+'</dd></div>').join('')+'</dl>'+
    '<p id="overview-coordinate-status" class="visually-hidden" role="status"></p>';
  const dots=[...all].sort((a,b)=>row(a)-row(b)).map(f=>'<i'+(matches.has(row(f))?' class="dot-match"':'')+'></i>').join('');
  region.innerHTML='<div><h2>Only '+matches.size+' of '+totals.entries+'</h2><p>Eastern Visayas entries share both points.</p></div><div class="dot-grid" aria-hidden="true">'+dots+'</div><a href="#explore">Explore all '+totals.entries+' entries <span aria-hidden="true">→</span></a><button id="copy-comparison" type="button">Copy comparison link</button>';
}
region.addEventListener('click',e=>{if(e.target.closest('#copy-comparison'))copy(canonical('#compare'));});
function openEvidence(trigger) {
  evidenceTrigger=trigger;
  const group=state.ids.map(id=>byId.get(id)).filter(Boolean);
  document.querySelector('#evidence-body').innerHTML=group.map(f=>{
    const p=f.properties;
    const note=design.transcriptions.find(n=>n.regionRow===row(f));
    return '<article class="evidence-record"><div class="evidence-row-title"><h3>Row '+p.project_row_on_page+' <a href="#'+stableId(f)+'">'+esc(p.locality_label)+'</a></h3><strong>'+esc(pesos(p.appropriation_php))+'</strong></div><p>'+esc(note?.projectNameAsPrinted??p.location_short)+'</p>'+
    '<dl class="evidence-coords"><div><dt>Start</dt><dd>'+esc(p.start_lat)+', '+esc(p.start_lon)+'</dd></div><div><dt>End</dt><dd>'+esc(p.end_lat)+', '+esc(p.end_lon)+'</dd></div></dl>'+
    '<details><summary>See the original printed row</summary><a href="./data/DBM-page79-row'+p.project_row_on_page+'.png" target="_blank" rel="noopener"><img loading="lazy" alt="Original DBM project entry '+p.project_row_on_page+' (transcribed above)" src="./data/DBM-page79-row'+p.project_row_on_page+'.png"></a></details></article>';
  }).join('')+'<p class="plain-caveat">'+information+'<span>Both entries list the same points. The budget alone can’t explain the match.</span></p><div class="evidence-footer"><a class="btn primary" href="'+esc(group[0]?.properties.source_url)+'" target="_blank" rel="noopener">Open the original PDF ↗</a><p>Find “Kadaohan” if the PDF opens on page 1.</p><a href="'+publishedPdf+'#page=79" target="_blank" rel="noopener">Open saved copy</a><form method="dialog"><button class="btn" type="submit">Back to comparison</button></form></div>';
  evidence.showModal();evidence.scrollTop=0;
}
evidence.addEventListener('close',()=>evidenceTrigger?.focus({preventScroll:true}));
evidence.addEventListener('click',e=>{if(e.target.closest('a[href^="#"]'))evidence.close();});
function openFullMap(trigger){
  mapTrigger=trigger;document.querySelector('#map-dialog-body').append(frame);
  frame.hidden=false;fullMap.showModal();
  void ensureMap();
  requestAnimationFrame(()=>{map?.resize();updateMap();});
}
fullMap.addEventListener('close',()=>{
  mapHome.append(frame);frame.hidden=false;mapHome.hidden=state?.view==='compare'||state?.view==='methods';
  document.querySelector('#map-dialog-pin').replaceChildren();
  if(mapTrigger?.isConnected)mapTrigger.focus({preventScroll:true});
});
function details() {
  const f=byId.get(state.ids[0]),p=f.properties;
  const match=totals.matchingGroups.some(g=>g.includes(f));
  return '<div class="subnav">'+btn('Comparison','#compare')+btn('All entries','#explore')+'</div>'+
    '<p class="kicker">FY '+esc(p.fiscal_year)+' · Region '+esc(p.region)+' · Row '+row(f)+'</p>'+
    '<h1 id="view-title" tabindex="-1">'+esc(p.locality_label)+'</h1><p class="lede">'+esc(p.location_short)+'</p>'+
    '<span class="full-money">'+esc(pesos(p.appropriation_php))+'</span><p class="fine">Budget appropriation, not a payment.</p>'+
    '<dl class="facts"><div><dt>Location as listed</dt><dd>'+esc(p.locality_label)+' · '+esc(provinceLabel(f))+'</dd></div><div><dt>Kind of work</dt><dd>'+esc(p.work)+'</dd></div>'+
    '<div><dt>Start · latitude, longitude</dt><dd class="coords"><span class="dot" aria-hidden="true"></span>'+esc(p.start_lat)+', '+esc(p.start_lon)+'</dd></div>'+
    '<div><dt>End · latitude, longitude</dt><dd class="coords"><span class="dot" aria-hidden="true"></span>'+esc(p.end_lat)+', '+esc(p.end_lon)+'</dd></div></dl>'+
    (match?'<p class="fine">Both endpoints match another budget entry. <a href="#compare">See the comparison</a>.</p>':'')+
    source([f])+'<div class="buttons"><button class="btn" data-copy="'+esc(canonical('#'+stableId(f)))+'">Copy entry link</button>'+btn('Methods','#methods')+'</div>';
}
const options=(names,selected,empty)=>'<option value="">'+empty+'</option>'+names.map(x=>'<option '+(x===selected?'selected ':'')+'value="'+esc(x)+'">'+esc(x)+'</option>').join('');
function explorer() {
  const provinces=[...new Set(all.map(provinceLabel))].sort((a,b)=>a.localeCompare(b));
  const work=[...new Set(all.map(f=>f.properties.work))].sort();
  return '<p class="kicker">Eastern Visayas · FY 2026</p><h1 id="view-title" tabindex="-1">Find a town</h1>'+
    '<p class="lede">Search the location labels as they appear in the budget extract.</p>'+
    '<form class="filters" role="search" id="filters"><label>Town, barangay or road name<input type="search" id="query" value="'+esc(filters.query)+'" placeholder="Try Hilongos or Tacloban" autocomplete="off"></label>'+
    '<div class="filter-pair"><label>Province<select id="province">'+options(provinces,filters.province,'All provinces')+'</select></label><label>Work<select id="work">'+options(work,filters.work,'All work types')+'</select></label></div></form>'+
    '<div class="filter-actions"><p id="count" role="status"></p><button class="btn" id="show-all" type="button">Show all</button></div>'+
    '<div class="buttons">'+btn('Comparison','#compare')+btn('Methods','#methods')+'</div>'+
    '<div class="entry-list" id="entries"></div>';
}
function renderList() {
  const found=filterEntries(all,filters);
  document.querySelector('#count').textContent=fmt.format(found.length)+' of '+fmt.format(all.length)+' entries';
  document.querySelector('#entries').innerHTML=found.length ? found.map(card).join('') : '<div class="empty"><strong>No matching entries</strong><p>Try a nearby town, another spelling, or clear the filters.</p></div>';
  updateMap();
}
function methods() {
  const p=all[0].properties;
  return '<div class="subnav">'+btn('Comparison','#compare')+btn('Find a town','#explore')+'</div><p class="kicker">Evidence &amp; downloads</p><h1 id="view-title" tabindex="-1">How we checked</h1>'+
  '<p class="lede">This snapshot comes from DBM’s FY 2026 General Appropriations Act, Volume I-B, Farm-to-Market Roads. Extract date: <time datetime="'+esc(p.extract_date)+'">'+esc(p.extract_date)+'</time>.</p>'+
  '<div class="totals"><span>'+fmt.format(totals.entries)+' entries</span><span>'+pesos(totals.total)+' appropriated</span><span>'+fmt.format(totals.distinctPositions)+' distinct pin positions</span></div>'+
  '<h2>Reproduce the Leyte example</h2><p>Open PDF page 79 (printed page 818) and find the third and fourth project rows. Compare the two coordinate pairs in that order. The Region VIII extract runs from PDF pages 75 through 87. The first and last pages also include entries from neighboring regions.</p>'+
  source(state.ids.length?state.ids.map(id=>byId.get(id)):totals.matchingGroups[0])+
  '<h2>Map sources</h2><p>Overview streets: <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>. SRTM data courtesy of the U.S. Geological Survey, via <a href="https://registry.opendata.aws/terrain-tiles/">AWS Terrain Tiles</a>. Terrain is smoothed for context and is not suitable for surveying or inferring project alignments.</p>'+
  '<h2>What a pin means</h2><p>Start and end are the coordinates listed for a budget entry. In the GeoJSON they are stored as longitude, latitude. We display latitude, longitude in entry details. No pin was moved to match a label, and no road shape is inferred. The map background is only geographic context.</p>'+
  '<h2>How matches are counted</h2><p>We compare all four numbers in order with no rounding. There are '+fmt.format(totals.endpointInstances)+' endpoint instances and '+fmt.format(totals.distinctPairs)+' different ordered pairs. Rows 57 and 58 are the only full match. Rows 20 and 21 share one point only, not both. The two Tacloban City rows without a listed province remain under “Unspecified province.”</p>'+
  '<h2>What the budget cannot tell us</h2><p>These are appropriations. They do not establish payments, completion, construction quality, fraud, or duplicate spending. Identical coordinates need checking, not an accusation. This is an independent project, not a government service.</p>'+
  '<h2>Download the unchanged snapshot</h2><p>CSV and GeoJSON represent the same entries. Do not add their totals together.</p>'+
  '<div class="buttons"><a class="btn" href="'+dataPath+'.csv" download>Download CSV</a><a class="btn" href="'+dataPath+'.geojson" download>Download GeoJSON</a><a class="btn" href="'+publishedPdf+'" download>Download original PDF</a><a class="btn" href="./data/verify.py" download>Download verifier</a></div>'+
  '<p class="fine">Source PDF SHA-256: <code style="overflow-wrap:anywhere">'+esc(p.source_pdf_sha256)+'</code></p>';
}
function restorePinFocus(fallback) {
  const trigger=pin?.trigger;
  pin=null;
  (trigger?.isConnected && trigger.tabIndex>=0 ? trigger : fallback)?.focus();
}
function renderPin(info) {
  document.querySelector('#pin-evidence')?.remove();
  const div=document.createElement('div'); div.id='pin-evidence'; div.className='source-card pin-evidence';
  const cards=info.links.map(link=>{const f=byId.get(link.id);return f?'<li><a href="#'+stableId(f)+'">'+esc(f.properties.locality_label)+' · row '+link.id+'</a> <span>('+esc(link.role)+')</span></li>':''}).join('');
  div.innerHTML='<strong id="pin-heading" tabindex="-1">'+(info.links.length===1?'Budget entry at this pin':'Budget entries at this shared pin')+'</strong>'+
    '<p>'+esc(info.lat)+', '+esc(info.lon)+'</p><ul>'+cards+'</ul><button class="btn" type="button" id="close-pin">Close pin details</button>';
  const inner=panel.querySelector('.panel-inner');
  if(fullMap.open)document.querySelector('#map-dialog-pin').replaceChildren(div);
  else (inner.querySelector('h1,h2')||inner.firstElementChild).after(div);
  div.querySelector('#pin-heading').focus();
}
function render() {
  state=parseHash(location.hash,all); pin=null;
  panel.scrollTop=0;
  const isMethods=state.view==='methods';
  const compare=state.view==='compare';
  mapHome.hidden=isMethods||compare;stage.classList.toggle('methods-mode',isMethods);stage.classList.toggle('compare-mode',compare);
  overview.hidden=region.hidden=!compare;
  if(compare)renderOverview();else {overview.replaceChildren();region.replaceChildren();}
  document.querySelectorAll('[data-nav]').forEach(link=>{if(link.dataset.nav===state.view)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');});
  const html={compare:comparison,entry:details,explore:explorer,methods}[state.view]();
  panel.innerHTML='<div class="panel-inner">'+html+'</div>';
  if(state.view==='explore'){
    const q=panel.querySelector('#query'),p=panel.querySelector('#province'),w=panel.querySelector('#work');
    const filter=()=>{filters={query:q.value,province:p.value,work:w.value};globalQuery.value=filters.query;renderList();};
    panel.querySelector('#filters').addEventListener('submit',e=>{e.preventDefault();filter();});
    q.addEventListener('input',filter); p.addEventListener('change',filter); w.addEventListener('change',filter);
    panel.querySelector('#show-all').addEventListener('click',()=>{q.value=p.value=w.value='';filter();});
    renderList();
  } else if(!compare)updateMap();
  if (!compare && !isMethods) void ensureMap();
  document.title=state.view==='compare'?'BudgetLens PH':panel.querySelector('h1').textContent+' | BudgetLens PH';
}
panel.addEventListener('click',e=>{
  const evidenceBtn=e.target.closest('#read-evidence');if(evidenceBtn){openEvidence(evidenceBtn);return;}
  const copyBtn=e.target.closest('[data-copy]');
  if(copyBtn){copy(copyBtn.dataset.copy);return;}
  if(e.target.closest('#close-pin')){document.querySelector('#pin-evidence')?.remove();restorePinFocus(panel.querySelector('h1,h2'));return;}
});
document.querySelector('.skip').addEventListener('click',e=>{e.preventDefault();panel.querySelector('h1,h2')?.focus();});
overview.addEventListener('click',e=>{
  const mapButton=e.target.closest('[data-full-map]');if(mapButton){openFullMap(mapButton);return;}
  const marker=e.target.closest('[data-overview-pin]');
  if(!marker)return;
  const type=marker.dataset.overviewPin;
  const target=document.getElementById(marker.getAttribute('aria-controls'));
  target.hidden=!target.hidden;
  overview.querySelectorAll('[data-overview-pin="'+type+'"]').forEach(btn=>btn.setAttribute('aria-expanded',String(!target.hidden)));
  const output=overview.querySelector('#overview-coordinates');
  output.hidden=!output.querySelector('div:not([hidden])');
  overview.querySelector('#overview-coordinate-status').textContent=target.hidden?'Shared '+type+' coordinates hidden.':'Shared '+type+': '+target.querySelector('dd').textContent;
});
fullMap.addEventListener('click',e=>{
  if(e.target.closest('#close-pin')){e.target.closest('#pin-evidence').remove();restorePinFocus(fullMap.querySelector('.close-x'));}
  if(e.target.closest('a[href^="#"]'))fullMap.close();
});
document.querySelector('#global-search').addEventListener('submit',e=>{
  e.preventDefault();
  if (!all.length) return;
  filters={query:globalQuery.value,province:'',work:''};searchFocus=true;
  if(state?.view==='explore'){render();panel.querySelector('#query')?.focus();searchFocus=false;}else location.hash='explore';
});
document.querySelector('.mast-menu').addEventListener('click',e=>{if(e.target.closest('a'))document.querySelector('.mast-menu').open=false;});
window.addEventListener('hashchange',()=>{
  if(!all.length)return;
  render();window.scrollTo(0,0);
  const title=document.querySelector('#view-title');
  if(searchFocus){panel.querySelector('#query')?.focus({preventScroll:true});searchFocus=false;}else title?.focus({preventScroll:true});
});
(async function boot(){
  try {
    const response=await fetch(dataPath+'.geojson');
    if(!response.ok)throw new Error('Snapshot not available');
    const [data,noteResponse]=await Promise.all([response.json(),fetch(lens+'Map-and-source-notes.json')]);
    if(!noteResponse.ok)throw Error('Design notes unavailable');
    design=await noteResponse.json();
    const unique=new Map();
    for(const f of data.features){if(!unique.has(stableId(f)))unique.set(stableId(f),f);}
    all=Array.from(unique.values());byId=new Map(all.map(f=>[row(f),f]));totals=summarize(all);
    if(!all.length)throw new Error('Snapshot is empty');
    render();
  } catch(err){
    console.error(err);
    panel.innerHTML='<div class="panel-inner"><h1>Couldn’t load the budget data</h1><p>Try refreshing this page or open the original budget.</p><a href="https://www.dbm.gov.ph/wp-content/uploads/GAA/GAA2026/VolumeIB/FMR.pdf#page=79">Open the DBM PDF</a></div>';
  }
})();
