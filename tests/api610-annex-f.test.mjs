import assert from 'node:assert/strict';
import test from 'node:test';

import { calculateEngineering, EQUIP_API610_ENGINEERING_CALCULATION_ID as ID, getEngineeringCalculationDefinition } from '../converters/engineering-calculations/index.js';
import { buildCaseLedgerDetails } from '../converters/engineering-calculations/validation/analysis-formatter.js';
import { api610Table5Allowables } from '../converters/engineering-calculations/equipment/api610.js';
import { api610AnnexFHorizontal, api610AnnexFNozzleStress, api610AnnexFVerticalInline } from '../converters/engineering-calculations/equipment/api610-annex-f.js';

// R10.16: optional API 610 Annex F check. Equations from API 610 12th edition Annex F (owner's copy, not in the repo).
const close = (actual, expected, tol = 1e-9) => assert(Math.abs(actual - expected) <= tol * Math.max(1, Math.abs(expected)), `${actual} != ${expected}`);

// Z-up model with the shaft on X, so model axes are API axes. Suction: NPS 6 end nozzle 300 mm behind the centre;
// discharge: NPS 4 top nozzle 250 mm above it.
const S = { id: 'S', role: 'SUCTION', nominalSizeIn: 6, centerlineAxis: 'X', positionMm: [-300, 0, 0], forceN: [4000, -2500, 1800], momentNm: [2600, -1500, 1200] };
const D = { id: 'D', role: 'DISCHARGE', nominalSizeIn: 4, centerlineAxis: 'Z', positionMm: [0, 0, 250], forceN: [-1500, 1200, -2600], momentNm: [-900, 1100, 1300] };

test('F.1.2 hand case: components, nozzle interaction and pump-centre resultants, written out with the API equations', () => {
  const r = api610AnnexFHorizontal({ modelVerticalAxis: 'Z', shaftAxis: 'X', nozzles: [S, D] });
  const tS = api610Table5Allowables(6, 'END');
  const tD = api610Table5Allowables(4, 'TOP');
  const get = (id) => r.checks.find((item) => item.id === id);
  close(get('ANNEXF_A_S_FX').utilization, 4000 / (2 * tS.FX));
  close(get('ANNEXF_A_D_FZ').utilization, 2600 / (2 * tD.FZ));
  close(get('ANNEXF_B_S').actual, Math.hypot(...S.forceN) / (1.5 * tS.FR) + Math.hypot(...S.momentNm) / (1.5 * tS.MR));
  // F.5.1.1 to F.5.1.3 with the SI constant 1000, forces N, positions mm.
  const [FXS, FYS, FZS] = S.forceN; const [FXD, FYD, FZD] = D.forceN;
  const [xS, yS, zS] = S.positionMm; const [xD, yD, zD] = D.positionMm;
  const MXC = S.momentNm[0] + D.momentNm[0] - (FYS * zS + FYD * zD - FZS * yS - FZD * yD) / 1000;
  const MYC = S.momentNm[1] + D.momentNm[1] + (FXS * zS + FXD * zD - FZS * xS - FZD * xD) / 1000;
  const MZC = S.momentNm[2] + D.momentNm[2] - (FXS * yS + FXD * yD - FYS * xS - FYD * xD) / 1000;
  close(get('ANNEXF_C_FR').actual, Math.hypot(FXS + FXD, FYS + FYD, FZS + FZD));
  close(get('ANNEXF_C_FR').allowable, 1.5 * (tS.FR + tD.FR));
  close(get('ANNEXF_C_MY').actual, Math.abs(MYC));
  close(get('ANNEXF_C_MY').allowable, 2 * (tS.MY + tD.MY));
  close(get('ANNEXF_C_MR').actual, Math.hypot(MXC, MYC, MZC));
  close(get('ANNEXF_C_MR').allowable, 1.5 * (tS.MR + tD.MR));
  assert.equal(r.checks.length, 6 + 1 + 6 + 1 + 3);
});

test('F.1.2 gives the same pump-centre values in a Y-up model', () => {
  const zUp = api610AnnexFHorizontal({ modelVerticalAxis: 'Z', shaftAxis: 'X', nozzles: [S, D] });
  // Right-handed rotation Z-up -> Y-up about X: (x, y, z) -> (x, z, -y).
  const rot = ([x, y, z]) => [x, z, -y];
  const yUp = api610AnnexFHorizontal({ modelVerticalAxis: 'Y', shaftAxis: 'X', nozzles: [S, D].map((n) => ({ ...n, centerlineAxis: n.centerlineAxis === 'Z' ? 'Y' : n.centerlineAxis, positionMm: rot(n.positionMm), forceN: rot(n.forceN), momentNm: rot(n.momentNm) })) });
  for (const item of zUp.checks) close(yUp.checks.find((other) => other.id === item.id).actual, item.actual);
});

test('F.2 nozzle stress: the SI form agrees with the USC form of the same equations', () => {
  const load = { FX: 3000, FY: -5000, FZ: 2000, MX: 2500, MY: 1800, MZ: -1200 };
  const Do = 114.3; const Di = 102.2604; // NPS 4 Schedule 40
  const si = api610AnnexFNozzleStress({ ...load, outsideDiameterMm: Do, insideDiameterMm: Di });
  const lbf = 4.4482216152605; const ftlbf = 1.3558179483314; const inch = 25.4;
  const [fx, fy, fz] = [load.FX, load.FY, load.FZ].map((v) => v / lbf);
  const [mx, my, mz] = [load.MX, load.MY, load.MZ].map((v) => v / ftlbf);
  const [o, i] = [Do / inch, Di / inch];
  const sl = (1.27 * fy) / (o ** 2 - i ** 2) + (122 * o * Math.hypot(mx, mz)) / (o ** 4 - i ** 4);
  const tau = (1.27 * Math.hypot(fx, fz)) / (o ** 2 - i ** 2) + (61 * o * Math.abs(my)) / (o ** 4 - i ** 4);
  const psi = sl / 2 + Math.sqrt((sl / 2) ** 2 + tau ** 2);
  close(si.principal, psi * 0.00689475729, 0.005);
});

test('F.2 takes Schedule 40 sections, tension positive along the outward nozzle, and the 41 MPa limit', () => {
  const nozzle = { id: 'Out', nominalSizeIn: 4, centerlineAxis: '-X', forceN: [-5000, 2000, 3000], momentNm: [1800, 2500, -1200] };
  const r = api610AnnexFVerticalInline({ modelVerticalAxis: 'Z', nozzles: [nozzle] });
  // Outward direction -X: a force of -5000 N along X pulls the flange outward, so FY = +5000 N (tension).
  const expected = api610AnnexFNozzleStress({ FX: 2000, FY: 5000, FZ: 3000, MX: 2500, MY: 1800, MZ: -1200, outsideDiameterMm: 114.3, insideDiameterMm: 102.2604 });
  close(r.checks[0].actual, expected.principal, 1e-6);
  assert.equal(r.checks[0].allowable, 41);
});

test('registry: Annex F runs only when chosen, adds its checks, and leaves the Table 5 outputs as they were', () => {
  const base = { modelVerticalAxis: 'Z', pumpArrangement: 'HORIZONTAL', shaftAxis: 'X', allowableMultiplier: 1, nozzles: [S, D] };
  const plain = calculateEngineering({ calculationId: ID, inputs: base });
  const withF = calculateEngineering({ calculationId: ID, inputs: { ...base, annexFCheck: 'F1_2_HORIZONTAL' } });
  assert.equal(plain.ok, true, JSON.stringify(plain.errors));
  assert.equal(withF.ok, true, JSON.stringify(withF.errors));
  assert.equal(plain.outputs.annexFResult, 'NOT_CHECKED');
  assert.equal(plain.checks.some((item) => item.id.startsWith('ANNEXF')), false);
  for (const key of ['allChecksPass', 'governingUtilization', 'governingNozzle', 'governingComponent']) assert.equal(withF.outputs[key], plain.outputs[key]);
  assert.ok(['PASS', 'FAIL'].includes(withF.outputs.annexFResult));
  assert.equal(withF.checks.filter((item) => item.id.startsWith('ANNEXF')).length, 17);
  assert(withF.warnings.some((item) => item.code === 'ANNEX_F_NEEDS_PURCHASER_APPROVAL'));
  const wrong = calculateEngineering({ calculationId: ID, inputs: { ...base, annexFCheck: 'F2_INLINE_PIPING_SUPPORTED' } });
  assert.equal(wrong.ok, false);
  const noRoles = calculateEngineering({ calculationId: ID, inputs: { ...base, annexFCheck: 'F1_2_HORIZONTAL', nozzles: [{ ...S, role: undefined }, D] } });
  assert.equal(noRoles.ok, false);
});

test('registry text: edition checked, steel and alloy-steel casings, no in-line axis assumption', () => {
  const definition = getEngineeringCalculationDefinition(ID);
  const lines = definition.applicability.limitations.join(' ');
  assert.match(lines, /12th edition \(2021\); the 11th edition \(2010\) has the same SI values/);
  assert.match(lines, /steel and alloy-steel pump casings; for other casing materials/);
  assert.doesNotMatch(lines, /text and edition are not on file|confirm against the API 610 figure/);
  assert.match(definition.applicability.description, /Figure 21/);
  assert.ok(definition.authority.calculationState === 'BENCHMARK_ONLY', 'status not promoted');
});

// Coordinator review (Dec 26): above multiplier 1 a failed Annex F check fails the result; at 1.0 Table 5 stands.
test('multiplier 2 with F.1.2 chosen: a failed Annex F check makes the result FAIL and names Annex F', () => {
  const inputs = {
    modelVerticalAxis: 'Y', pumpArrangement: 'HORIZONTAL', shaftAxis: 'X', allowableMultiplier: 2, annexFCheck: 'F1_2_HORIZONTAL',
    nozzles: [
      { id: 'S', role: 'SUCTION', nominalSizeIn: 6, centerlineAxis: 'X', positionMm: [400, 0, 0], forceN: [6000, -4000, 4800], momentNm: [4400, -3300, 2200] },
      { id: 'D', role: 'DISCHARGE', nominalSizeIn: 4, centerlineAxis: 'Y', positionMm: [0, 300, -200], forceN: [2700, 3400, -2200], momentNm: [2500, 1900, -1300] },
    ],
  };
  const r = calculateEngineering({ calculationId: ID, inputs });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.intermediates.nozzles.every((n) => n.pass), true, 'Table 5 x 2 passes on its own');
  assert.equal(r.outputs.annexFResult, 'FAIL');
  close(r.outputs.annexFGoverningUtilization, 1.276, 0.001);
  assert.equal(r.outputs.allChecksPass, false);
  assert.equal(r.assessment.status, 'FAIL');
  assert.equal(r.assessment.disposition, 'API610_ANNEX_F_CHECK_FAILED');
  const passing = calculateEngineering({ calculationId: ID, inputs: { ...inputs, nozzles: inputs.nozzles.map((n) => ({ ...n, forceN: n.forceN.map((v) => v / 4), momentNm: n.momentNm.map((v) => v / 4) })) } });
  assert.equal(passing.outputs.annexFResult, 'PASS');
  assert.equal(passing.outputs.allChecksPass, true);
  assert.equal(passing.assessment.disposition, 'WITHIN_MULTIPLIED_TABLE5_AND_ANNEX_F');
});

test('multiplier 1: a Table 5 pass stands, with the Annex F result shown beside it', () => {
  // Small loads far from the pump centre: Table 5 passes, the pump-centre moment (F.5) does not.
  const inputs = {
    modelVerticalAxis: 'Z', pumpArrangement: 'HORIZONTAL', shaftAxis: 'X', allowableMultiplier: 1, annexFCheck: 'F1_2_HORIZONTAL',
    nozzles: [
      { id: 'S', role: 'SUCTION', nominalSizeIn: 6, centerlineAxis: 'X', positionMm: [-4000, 0, 0], forceN: [0, 2400, 2000], momentNm: [0, 0, 0] },
      { id: 'D', role: 'DISCHARGE', nominalSizeIn: 4, centerlineAxis: 'Z', positionMm: [4000, 0, 0], forceN: [0, -1100, -1400], momentNm: [0, 0, 0] },
    ],
  };
  const r = calculateEngineering({ calculationId: ID, inputs });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.outputs.annexFResult, 'FAIL');
  assert.equal(r.outputs.allChecksPass, true);
  assert.equal(r.assessment.status, 'PASS');
  assert.equal(r.assessment.disposition, 'WITHIN_API610_TABLE5_LIMITS');
});

test('multiplier 2 with F.2 chosen: a nozzle over 41 MPa fails the result', () => {
  const inputs = {
    modelVerticalAxis: 'Z', pumpArrangement: 'VERTICAL_INLINE', allowableMultiplier: 2, annexFCheck: 'F2_INLINE_PIPING_SUPPORTED',
    nozzles: [{ id: 'In', nominalSizeIn: 2, centerlineAxis: 'X', forceN: [0, 0, 0], momentNm: [0, 800, 0] }],
  };
  const r = calculateEngineering({ calculationId: ID, inputs });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.intermediates.nozzles[0].pass, true, '800 N·m is within 2 x Table 5 (920)');
  assert.equal(r.outputs.annexFResult, 'FAIL');
  assert.equal(r.outputs.allChecksPass, false);
  assert.equal(r.assessment.disposition, 'API610_ANNEX_F_CHECK_FAILED');
});

test('step-by-step view: when only Annex F fails, Table 5 reads within limits and Annex F reads as the failure', () => {
  const inputs = {
    modelVerticalAxis: 'Y', pumpArrangement: 'HORIZONTAL', shaftAxis: 'X', allowableMultiplier: 2, annexFCheck: 'F1_2_HORIZONTAL',
    nozzles: [
      { id: 'S', role: 'SUCTION', nominalSizeIn: 6, centerlineAxis: 'X', positionMm: [400, 0, 0], forceN: [6000, -4000, 4800], momentNm: [4400, -3300, 2200] },
      { id: 'D', role: 'DISCHARGE', nominalSizeIn: 4, centerlineAxis: 'Y', positionMm: [0, 300, -200], forceN: [2700, 3400, -2200], momentNm: [2500, 1900, -1300] },
    ],
  };
  const r = calculateEngineering({ calculationId: ID, inputs });
  const steps = buildCaseLedgerDetails(ID, { inputs }, r).analysisSteps;
  assert.equal(steps[1].value, 'All within Table 5 × mult');
  assert.equal(steps[2].label, 'Annex F check');
  assert.equal(steps[2].value, 'Annex F fails');
  const noF = calculateEngineering({ calculationId: ID, inputs: { ...inputs, annexFCheck: undefined } });
  assert.equal(buildCaseLedgerDetails(ID, { inputs }, noF).analysisSteps.length, 2);
});
