export const UNSPECIFIED = 'Unspecified province';
const props = f => f.properties;
const row = f => Number(props(f).region_row);
export const provinceLabel = f => String(props(f).province_as_listed ?? '').trim() || UNSPECIFIED;
export const stableId = f => ['fy' + props(f).fiscal_year, String(props(f).region).toLowerCase(), 'row', row(f)].join('-');
const pesoFormatter = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0, minimumFractionDigits: 0 });
export const pesos = amount => pesoFormatter.format(amount);
const normalize = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function filterEntries(features, {query = '', province = '', work = ''} = {}) {
  const tokens = normalize(query).split(' ').filter(Boolean);
  return features.filter(feature => {
    const p = props(feature);
    if (province && provinceLabel(feature) !== province) return false;
    if (work && p.work !== work) return false;
    const label = normalize([p.location_short, p.locality_label, provinceLabel(feature), p.work].join(' '));
    const aliases = [p.location_short, p.locality_label].map(value => normalize(String(value ?? '').replace(/(?<=[\p{L}\p{N}])[\p{Pd}\u00ad]+(?=[\p{L}\p{N}])/gu, '')));
    return tokens.every(token => label.includes(token) || aliases.some(alias => alias.includes(token)));
  });
}
const points = f => f.geometry.coordinates;
export const pairKey = f => JSON.stringify(points(f).flat());
export function pairGroups(features) {
  const groups = new Map();
  const seen = new Set();
  for (const f of features) {
    const id = stableId(f);
    if (seen.has(id)) continue;
    seen.add(id);
    const key = pairKey(f);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  return groups;
}
export function summarize(features) {
  const groups = pairGroups(features);
  const entries = [...groups.values()].flat();
  const endpoints = entries.flatMap(points);
  return {
    entries: entries.length,
    total: entries.reduce((sum, f) => sum + props(f).appropriation_php, 0),
    endpointInstances: endpoints.length,
    distinctPositions: new Set(endpoints.map(p => JSON.stringify(p))).size,
    distinctPairs: groups.size,
    matchingGroups: [...groups.values()].filter(group => group.length > 1)
  };
}
export function parseHash(hash, features) {
  let fragment;
  try { fragment = decodeURIComponent(String(hash ?? '').replace(/^#/, '')).toLowerCase(); }
  catch { fragment = ''; }
  if (fragment === 'methods' || fragment === 'explore') return {view: fragment, ids: []};
  const matches = features.find(f => stableId(f) === fragment);
  if (matches) return {view: 'entry', ids: [row(matches)]};
  return {view: 'compare', ids: (summarize(features).matchingGroups[0] ?? []).map(row)};
}
