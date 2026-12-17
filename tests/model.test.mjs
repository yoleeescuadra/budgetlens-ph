import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const { filterEntries, parseHash, summarize, stableId, pairKey, pesos, UNSPECIFIED } = await import('data:text/javascript;base64,' + readFileSync(new URL('../docs/model.js', import.meta.url)).toString('base64'));
const datasetName = 'Eastern_Visayas_Farm_Roads_FY2026.geojson';
const snapshot = new URL('../docs/data/' + datasetName, import.meta.url);
const original = new URL('../../input/' + datasetName, import.meta.url);
const features = JSON.parse((() => { try { return readFileSync(snapshot); } catch { return readFileSync(original); } })()).features;
const f = row => features.find(entry => entry.id === row);
const ids = fs => fs.map(e => e.id);
test('unique rows, appropriations, endpoint counts and one exact comparison', () => {
  const s = summarize([...features, features[0]]);
  assert.deepEqual([s.entries, s.total, s.endpointInstances, s.distinctPositions, s.distinctPairs], [170, 4397265000, 340, 337, 169]);
  assert.deepEqual(s.matchingGroups.map(ids), [[57,58]]);
  assert.notEqual(pairKey(f(20)), pairKey(f(21)));
  const reversed = structuredClone(f(57));
  reversed.geometry.coordinates.reverse();
  assert.notEqual(pairKey(reversed), pairKey(f(57)));
  const nearby = structuredClone(f(57));
  nearby.geometry.coordinates[0][0] += 0.0000001;
  assert.notEqual(pairKey(nearby), pairKey(f(57)));
});
test('search, absent province, work filter, no results and show all', () => {
  assert.ok(ids(filterEntries(features, {query:'Órmoc, kadaohan'})).includes(57));
  assert.ok(ids(filterEntries(features, {query:'Hílongos Kang–iras'})).includes(58));
  assert.deepEqual(ids(filterEntries(features, {query:'tacloban', province:UNSPECIFIED})), [97,152]);
  assert.ok(filterEntries(features, {work:'Concreting'}).every(e => e.properties.work === 'Concreting'));
  assert.deepEqual(filterEntries(features, {query:'zzzeroresults'}), []);
  assert.equal(filterEntries(features).length, 170);
});
test('stable links resolve known rows, and invalid routes fail to comparison', () => {
  assert.equal(stableId(f(57)), 'fy2026-viii-row-57');
  assert.deepEqual(parseHash('#' + stableId(f(152)), features), {view:'entry', ids:[152]});
  for (const hash of ['', '#compare', '#fy2025-viii-row-57', '#%Q', '#fy2026-viii-row-171']) {
    assert.deepEqual(parseHash(hash, features), {view:'compare', ids:[57,58]});
  }
  assert.deepEqual(parseHash('#explore', features), {view:'explore', ids:[]});
  assert.deepEqual(parseHash('#methods', features), {view:'methods', ids:[]});
  assert.match(pesos(15000000), /15,000,000/);
});
