import { initMap } from './map.js';
import { filterEntries, provinceLabel, stableId, parseHash, summarize, pesos } from './model.js';

const panel = document.querySelector('#panel');
const stage = document.querySelector('#content');
const frame = document.querySelector('#map-frame');
const notice = document.querySelector('#notice');
const label = document.querySelector('#map-label');
const dataPath = './data/Eastern_Visayas_Farm_Roads_FY2026';
const publishedPdf = './data/DBM-FMR-source.pdf';
const row = f => Number(f.properties.region_row);
const placeholders = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => placeholders[c]);
const fmt = new Intl.NumberFormat('en-PH');
const short = n => n >= 1e6 ? '₱' + new Intl.NumberFormat('en-PH', {maximumFractionDigits:3}).format(n/1e6) + 'M' : pesos(n);
let all = [], byId = new Map(), map, state, totals, pin = null;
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
  return '<a class="entry" href="#'+stableId(f)+'" id="entry-link-'+row(f)+'"><span class="badge" aria-label="Region row '+row(f)+'">'+row(f)+'</span><span><strong>'+esc(p.locality_label)+'</strong><small>'+esc(p.location_short)+'</small></span><span class="money" aria-label="'+esc(pesos(p.appropriation_php))+'">'+esc(short(p.appropriation_php))+'</span></a>';
}
function updateMap(fit=true) {
  if(!map || !state || state.view==='methods') return;
  const filtered=state.view==='explore' ? filterEntries(all,filters) : all.filter(f=>state.ids.includes(row(f)));
  label.innerHTML='<span aria-hidden="true">●</span> '+esc(state.view==='explore' ? (filters.province || 'Eastern Visayas') : (filtered[0] ? provinceLabel(filtered[0]) : 'Eastern Visayas'));
  map.resize(); map.render({all,filtered,selectedIds:state.ids,fit});
}
function comparison() {
  const group = state.ids.map(id=>byId.get(id)).filter(Boolean);
  return '<p class="kicker">Leyte · FY 2026 budget</p><h1 id="view-title" tabindex="-1">Two roads. <em>Same map pins?</em></h1>'+
    '<p class="lede">The budget lists identical start and end coordinates for these two farm-to-market road entries. A data entry error is possible. The actual locations and cause are unconfirmed.</p>'+
    '<div class="cards">'+group.map(card).join('')+'</div>'+source(group)+
    '<div class="buttons">'+btn('Explore all '+totals.entries+' entries','#explore')+'<button class="btn" data-copy="'+esc(canonical('#compare'))+'">Copy comparison link</button></div>'+
    '<p class="fine">These are budget appropriations, not proof of spending or construction. <a href="#methods">How we checked</a></p>';
}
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
  '<h2>What a pin means</h2><p>Start and end are the coordinates listed for a budget entry. In the GeoJSON they are stored as longitude, latitude. We display latitude, longitude in entry details. No pin was moved to match a label, and no road shape is inferred. The map background is only geographic context.</p>'+
  '<h2>How matches are counted</h2><p>We compare all four numbers in order with no rounding. There are '+fmt.format(totals.endpointInstances)+' endpoint instances and '+fmt.format(totals.distinctPairs)+' different ordered pairs. Rows 57 and 58 are the only full match. Rows 20 and 21 share one point only, not both. The two Tacloban City rows without a listed province remain under “Unspecified province.”</p>'+
  '<h2>What the budget cannot tell us</h2><p>These are appropriations. They do not establish payments, completion, construction quality, fraud, or duplicate spending. Identical coordinates need checking, not an accusation. This is an independent project, not a government service.</p>'+
  '<h2>Download the unchanged snapshot</h2><p>CSV and GeoJSON represent the same entries. Do not add their totals together.</p>'+
  '<div class="buttons"><a class="btn" href="'+dataPath+'.csv" download>Download CSV</a><a class="btn" href="'+dataPath+'.geojson" download>Download GeoJSON</a><a class="btn" href="'+publishedPdf+'" download>Download original PDF</a><a class="btn" href="./data/verify.py" download>Download verifier</a></div>'+
  '<p class="fine">Source PDF SHA-256: <code style="overflow-wrap:anywhere">'+esc(p.source_pdf_sha256)+'</code></p>';
}
function renderPin(info) {
  document.querySelector('#pin-evidence')?.remove();
  const div=document.createElement('div'); div.id='pin-evidence'; div.className='source-card pin-evidence';
  const cards=info.links.map(link=>{const f=byId.get(link.id);return f?'<li><a href="#'+stableId(f)+'">'+esc(f.properties.locality_label)+' · row '+link.id+'</a> <span>('+esc(link.role)+')</span></li>':''}).join('');
  div.innerHTML='<strong id="pin-heading" tabindex="-1">'+(info.links.length===1?'Budget entry at this pin':'Budget entries at this shared pin')+'</strong>'+
    '<p>'+esc(info.lat)+', '+esc(info.lon)+'</p><ul>'+cards+'</ul><button class="btn" type="button" id="close-pin">Close pin details</button>';
  const inner=panel.querySelector('.panel-inner');
  inner.querySelector('h1').after(div);
  div.querySelector('#pin-heading').focus();
}
function render() {
  state=parseHash(location.hash,all); pin=null;
  panel.scrollTop=0;
  const isMethods=state.view==='methods';
  frame.hidden=isMethods; stage.classList.toggle('methods-mode',isMethods);
  const html={compare:comparison,entry:details,explore:explorer,methods}[state.view]();
  panel.innerHTML='<div class="panel-inner">'+html+'</div>';
  if(state.view==='explore'){
    const q=panel.querySelector('#query'),p=panel.querySelector('#province'),w=panel.querySelector('#work');
    const filter=()=>{filters={query:q.value,province:p.value,work:w.value};renderList();};
    panel.querySelector('#filters').addEventListener('submit',e=>{e.preventDefault();filter();});
    q.addEventListener('input',filter); p.addEventListener('change',filter); w.addEventListener('change',filter);
    panel.querySelector('#show-all').addEventListener('click',()=>{q.value=p.value=w.value='';filter();});
    renderList();
  } else updateMap();
  document.title=state.view==='compare'?'BudgetLens PH':panel.querySelector('h1').textContent+' | BudgetLens PH';
}
panel.addEventListener('click',e=>{
  const copyBtn=e.target.closest('[data-copy]');
  if(copyBtn){copy(copyBtn.dataset.copy);return;}
  if(e.target.closest('#close-pin')){document.querySelector('#pin-evidence')?.remove();pin=null;panel.querySelector('h1')?.focus({preventScroll:true});return;}
});
document.querySelector('.skip').addEventListener('click',e=>{e.preventDefault();panel.querySelector('h1')?.focus();});
document.querySelector('#find-link').addEventListener('click',()=>{if(state?.view==='explore')panel.querySelector('#query')?.focus();});
window.addEventListener('hashchange',()=>{
  if(!all.length)return;
  render();window.scrollTo(0,0);
  const title=panel.querySelector('#view-title');
  title?.focus({preventScroll:true});
});
(async function boot(){
  try {
    const response=await fetch(dataPath+'.geojson');
    if(!response.ok)throw new Error('Snapshot not available');
    const data=await response.json();
    const unique=new Map();
    for(const f of data.features){if(!unique.has(stableId(f)))unique.set(stableId(f),f);}
    all=Array.from(unique.values());byId=new Map(all.map(f=>[row(f),f]));totals=summarize(all);
    if(!all.length)throw new Error('Snapshot is empty');
    try{map=initMap(document.querySelector('#map'),{onPin: info=>{pin=info;renderPin(info);}});}
    catch(err){console.warn('Map unavailable',err);document.querySelector('#map').innerHTML='<p class="map-label">Map unavailable. The full list and source links still work.</p>';}
    render();
  } catch(err){
    console.error(err);
    panel.innerHTML='<div class="panel-inner"><h1>Couldn’t load the budget data</h1><p>Try refreshing this page or open the original budget.</p><a href="https://www.dbm.gov.ph/wp-content/uploads/GAA/GAA2026/VolumeIB/FMR.pdf#page=79">Open the DBM PDF</a></div>';
  }
})();
