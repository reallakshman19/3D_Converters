import assert from 'node:assert/strict';
import { test } from 'node:test';
const { evaluateThermowellScope, THERMOWELL_SCOPE_LIMITS, THERMOWELL_SCOPE_SOURCE } = await import('../converters/vibration/thermowell/scope-ptc193.js');
const { calculateEngineering } = await import('../converters/engineering-calculations/index.js');

const base = { shankType: 'TAPERED', insertionLengthMm: 200, rootDiameterMm: 26, tipDiameterMm: 19, boreDiameterMm: 6.6 };
const status = (input, id) => evaluateThermowellScope(input).checks.find((c) => c.id === id).status;

test('limits match WIKA IN 00.15 p. 8 (PTC 19.3 TW-2016 Tables 4-1-1, 4-2-1)', () => {
  assert.deepEqual(THERMOWELL_SCOPE_LIMITS.TAPERED, { length: [63.5, 609.6], bore: [3.175, 20.9], tip: [9.2, 46.5], taper: [0.58, 1], boreRatio: [0.16, 0.71], aspectMin: 2, wallMin: 3 });
  assert.deepEqual(THERMOWELL_SCOPE_LIMITS.STEPPED.stepRatio, { 12.7: [0.5, 0.8], 22.2: [0.583, 0.875] });
  assert.deepEqual(THERMOWELL_SCOPE_LIMITS.STEPPED.bore, [6.1, 6.7]);
  assert.match(THERMOWELL_SCOPE_SOURCE.url, /^https:\/\/www\.wika\.com\/.*ds_in0015_en_co\.pdf$/);
});

test('each tapered limit fails just outside its published value', () => {
  assert.equal(status({ ...base, insertionLengthMm: 63.4 }, 'LENGTH'), 'FAIL');
  assert.equal(status({ ...base, boreDiameterMm: 3.1 }, 'BORE'), 'FAIL');
  assert.equal(status({ ...base, tipDiameterMm: 9.1, boreDiameterMm: 3.175, rootDiameterMm: 9.1 }, 'TIP'), 'FAIL');
  assert.equal(status({ ...base, rootDiameterMm: 19 / 0.579 }, 'TAPER'), 'FAIL');
  assert.equal(status({ ...base, boreDiameterMm: 0.711 * 19 }, 'BORE_RATIO'), 'FAIL');
  assert.equal(status({ ...base, insertionLengthMm: 1.99 * 19 }, 'ASPECT'), 'FAIL');
  assert.equal(status({ ...base, tipDiameterMm: 12.5, boreDiameterMm: 6.6 }, 'WALL'), 'FAIL');
});

test('stepped wells need a step diameter of 12.7 or 22.2 mm and Ls / L up to 0.6', () => {
  const stepped = { shankType: 'STEPPED', insertionLengthMm: 250, rootDiameterMm: 22.2, tipDiameterMm: 12.7, boreDiameterMm: 6.6, stepLengthMm: 100 };
  assert.equal(evaluateThermowellScope(stepped).inScope, true);
  assert.equal(status({ ...stepped, tipDiameterMm: 15, rootDiameterMm: 25 }, 'STEP_RATIO'), 'FAIL');
  assert.equal(status({ ...stepped, stepLengthMm: 151 }, 'STEP_LENGTH'), 'FAIL');
});

test('above 609.6 mm the length passes only for a one-piece design, and is open when not stated', () => {
  const long = { ...base, insertionLengthMm: 700, rootDiameterMm: 30, tipDiameterMm: 22 };
  assert.equal(status({ ...long, onePieceDesign: 'YES' }, 'LENGTH'), 'PASS');
  assert.equal(status({ ...long, onePieceDesign: 'NO' }, 'LENGTH'), 'FAIL');
  const open = evaluateThermowellScope(long);
  assert.equal(open.inScope, false);
  assert.deepEqual(open.open, ['LENGTH']);
});

test('the engine runs the scope only: the PTC 19.3 TW checks stay not evaluated', () => {
  const r = calculateEngineering({ calculationId: 'PIPE.THERMOWELL.SCOPE', inputs: base, inputUnits: {}, options: { qualificationMode: 'screening' } });
  assert.equal(r.ok, true);
  const ptc = r.checks.filter((c) => c.id.startsWith('PTC_'));
  assert.equal(ptc.length, 4);
  assert.ok(ptc.every((c) => c.status === 'NOT_EVALUATED'));
  assert.equal(r.assessment.designAuthority, false);
  const blank = calculateEngineering({ calculationId: 'PIPE.THERMOWELL.SCOPE', inputs: { shankType: 'TAPERED' }, inputUnits: {}, options: { qualificationMode: 'screening' } });
  assert.equal(blank.ok, false);
  assert.ok(blank.errors.every((e) => e.code === 'INPUT_REQUIRED'));
});
