import assert from 'node:assert/strict';
import { test } from 'node:test';
const C = '../converters/engineering-calculations/catalog/';
const { API_526_ORIFICES, API_526_ORIFICE_SOURCE, resolveCatalogPrefill } = await import(C + 'index.js');

// Areas checked 23 Dec 2026: Crosby J-Series data sheet (Emerson VCTDS-00597-EN) D to P; Neutrium API RP 526 table D to T.
const PUBLISHED_IN2 = { D: 0.110, E: 0.196, F: 0.307, G: 0.503, H: 0.785, J: 1.287, K: 1.838, L: 2.853, M: 3.60, N: 4.34, P: 6.38, Q: 11.05, R: 16.00, T: 26.00 };

test('all 14 API 526 orifice areas match the published values', () => {
  assert.deepEqual(API_526_ORIFICES.map((o) => o.letter), Object.keys(PUBLISHED_IN2));
  for (const o of API_526_ORIFICES) assert.equal(o.areaIn2, PUBLISHED_IN2[o.letter], o.letter);
});

test('the orifice pick shows its source document and link next to the area', () => {
  assert.match(API_526_ORIFICE_SOURCE.url, /^https:\/\/www\.emerson\.com\//);
  for (const id of ['RELIEF.GAS.REACTION_FORCE', 'RELIEF.LIQUID.REACTION_FORCE']) {
    const r = resolveCatalogPrefill(id, { orificeLetter: 'L' });
    assert.equal(r.ok, true, r.message);
    const key = id.startsWith('RELIEF.GAS') ? 'closedSystemFlowArea' : 'selectedOrificeArea';
    assert.equal(r.values[key], 2.853);
    assert.match(r.fieldSources[key], /letter L \(API RP 526 .*Crosby J-Series.*VCTDS-00597-EN.*https:\/\/www\.emerson\.com\//);
  }
});
