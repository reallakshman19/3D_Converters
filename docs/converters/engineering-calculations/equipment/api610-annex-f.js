// API 610 Annex F nozzle load check (optional, used only when the user asks for it).
//
// F.1.2 (horizontal pumps): a) each component on each nozzle within 2 x Table 5; b) on each nozzle
// FR / (1.5 FR_T5) + MR / (1.5 MR_T5) <= 2 (Equations F.1, F.2); c) suction and discharge loads moved to the
// pump centre: FRC <= 1.5 (FR_S + FR_D), |MYC| <= 2.0 (MY_S + MY_D), MRC <= 1.5 (MR_S + MR_D) (F.3 to F.5).
// F.2 (vertical in-line pumps supported only by the attached piping): principal stress in each nozzle,
// taken as Schedule 40 pipe of the nozzle's size, at most 41 MPa (F.6 to F.8, SI form).
//
// Equations checked against API 610 12th edition (2021) Annex F, which the owner supplied on 26 Dec 2026;
// the text is not kept in this repository. Table 5 values come from api610.js (multiplier 1). Annex F loads
// above Table 5 need the purchaser's approval (clause 6.5); the calculation does not give that approval.

import { api610AxisFrame, api610Table5Allowables } from './api610.js';
import { lookupPipeDimensions } from '../catalog/pipe-catalog.js';

export const API610_ANNEX_F_MODES = Object.freeze(['NOT_CHECKED', 'F1_2_HORIZONTAL', 'F2_INLINE_PIPING_SUPPORTED']);
export const API610_ANNEX_F_PRINCIPAL_LIMIT_MPA = 41;
const INDEX = Object.freeze({ X: 0, Y: 1, Z: 2 });
const COMPONENTS = Object.freeze(['FX', 'FY', 'FZ', 'MX', 'MY', 'MZ']);

function fail(field, message, code = 'INPUT_INVALID') {
  const error = new RangeError(message);
  error.code = code;
  error.field = field;
  throw error;
}

function vector(value, field) {
  if (!Array.isArray(value) || value.length !== 3) fail(field, `${field} must have three components [x, y, z].`);
  const numbers = value.map(Number);
  if (numbers.some((item) => !Number.isFinite(item))) fail(field, `${field} components must be finite numbers.`);
  return numbers;
}

const cross = (r, f) => [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
const add = (a, b) => a.map((value, i) => value + b[i]);

function check(id, label, actual, allowable) {
  const utilization = actual / allowable;
  return Object.freeze({ id, label, actual, allowable, utilization, pass: utilization <= 1 });
}

function horizontalNozzle(nozzle, index, frameInput) {
  const field = `nozzles[${index}]`;
  const frame = api610AxisFrame({ ...frameInput, nozzleCenterlineAxis: nozzle?.centerlineAxis });
  const table = api610Table5Allowables(nozzle?.nominalSizeIn, frame.orientation);
  const force = vector(nozzle?.forceN, `${field}.forceN`);
  const moment = vector(nozzle?.momentNm, `${field}.momentNm`);
  const position = vector(nozzle?.positionMm, `${field}.positionMm`);
  const api = (values, axis) => Math.abs(values[INDEX[frame[axis]]]);
  const demand = { FX: api(force, 'X'), FY: api(force, 'Y'), FZ: api(force, 'Z'), MX: api(moment, 'X'), MY: api(moment, 'Y'), MZ: api(moment, 'Z') };
  return { id: String(nozzle?.id ?? `Nozzle ${index + 1}`), frame, table, force, moment, position, demand };
}

function pickRoles(nozzles) {
  const role = (name) => nozzles.map((nozzle, index) => ({ nozzle, index })).filter(({ nozzle }) => String(nozzle?.role ?? '').toUpperCase() === name);
  const suction = role('SUCTION');
  const discharge = role('DISCHARGE');
  if (suction.length !== 1 || discharge.length !== 1) {
    fail('nozzles', 'Annex F F.1.2 needs exactly one nozzle with role SUCTION and one with role DISCHARGE, each with positionMm from the pump centre.');
  }
  return { suction: suction[0], discharge: discharge[0] };
}

function nozzleChecks(n) {
  const a = COMPONENTS.map((component) => check(`ANNEXF_A_${n.id}_${component}`, `${n.id}: ${component} ≤ 2 × Table 5 (F.1.2 a)`, n.demand[component], 2 * n.table[component]));
  const interaction = Math.hypot(...n.force) / (1.5 * n.table.FR) + Math.hypot(...n.moment) / (1.5 * n.table.MR);
  const b = check(`ANNEXF_B_${n.id}`, `${n.id}: FR / (1.5 FR) + MR / (1.5 MR) ≤ 2 (F.1.2 b)`, interaction, 2);
  return [...a, b];
}

function centreChecks(s, d) {
  const force = add(s.force, d.force);
  const toCentre = (n) => add(n.moment, cross(n.position, n.force).map((value) => value / 1000));
  const moment = add(toCentre(s), toCentre(d));
  const myc = Math.abs(moment[INDEX[s.frame.Y]]);
  return {
    resultants: Object.freeze({ forceN: force, momentNm: moment }),
    checks: [
      check('ANNEXF_C_FR', 'Pump centre: FR ≤ 1.5 (FR suction + FR discharge) (F.3)', Math.hypot(...force), 1.5 * (s.table.FR + d.table.FR)),
      check('ANNEXF_C_MY', 'Pump centre: |MY| ≤ 2.0 (MY suction + MY discharge) (F.4)', myc, 2 * (s.table.MY + d.table.MY)),
      check('ANNEXF_C_MR', 'Pump centre: MR ≤ 1.5 (MR suction + MR discharge) (F.5)', Math.hypot(...moment), 1.5 * (s.table.MR + d.table.MR)),
    ],
  };
}

function summary(mode, checks, extra = {}) {
  const governing = checks.reduce((worst, item) => (item.utilization > worst.utilization ? item : worst));
  return Object.freeze({
    mode, checks: Object.freeze(checks), pass: checks.every((item) => item.pass),
    governingCheck: governing.id, governingUtilization: governing.utilization, ...extra,
  });
}

/** F.1.2 for a horizontal pump: positions in mm from the pump centre, right-handed model axes. */
export function api610AnnexFHorizontal({ modelVerticalAxis, shaftAxis, nozzles } = {}) {
  if (!Array.isArray(nozzles)) fail('nozzles', 'Enter the suction and discharge nozzles.');
  const { suction, discharge } = pickRoles(nozzles);
  const frameInput = { modelVerticalAxis, pumpArrangement: 'HORIZONTAL', shaftAxis };
  const s = horizontalNozzle(suction.nozzle, suction.index, frameInput);
  const d = horizontalNozzle(discharge.nozzle, discharge.index, frameInput);
  const centre = centreChecks(s, d);
  return summary('F1_2_HORIZONTAL', [...nozzleChecks(s), ...nozzleChecks(d), ...centre.checks], { pumpCentre: centre.resultants });
}

function outwardAxis(value, field) {
  const text = String(value ?? '').trim().toUpperCase();
  const match = /^([+-]?)([XYZ])$/u.exec(text);
  if (!match) fail(field, `${field} must be X, Y or Z with an optional sign giving the direction from the pump to the piping.`);
  return { axis: match[2], sign: match[1] === '-' ? -1 : 1 };
}

/** Principal stress in one nozzle (F.6 to F.8, SI): forces N, moments N·m, diameters mm, result MPa. */
export function api610AnnexFNozzleStress({ FX, FY, FZ, MX, MY, MZ, outsideDiameterMm, insideDiameterMm }) {
  const area = outsideDiameterMm ** 2 - insideDiameterMm ** 2;
  const quartic = outsideDiameterMm ** 4 - insideDiameterMm ** 4;
  const longitudinal = (1.27 * FY) / area + (10200 * outsideDiameterMm * Math.hypot(MX, MZ)) / quartic;
  const shear = (1.27 * Math.hypot(FX, FZ)) / area + (5100 * outsideDiameterMm * Math.abs(MY)) / quartic;
  const principal = longitudinal / 2 + Math.sqrt((longitudinal / 2) ** 2 + shear ** 2);
  return Object.freeze({ longitudinal, shear, principal });
}

function inlineNozzle(nozzle, index, modelVerticalAxis) {
  const field = `nozzles[${index}]`;
  const id = String(nozzle?.id ?? `Nozzle ${index + 1}`);
  const outward = outwardAxis(nozzle?.centerlineAxis, `${field}.centerlineAxis`);
  const frame = api610AxisFrame({ modelVerticalAxis, pumpArrangement: 'VERTICAL_INLINE', nozzleCenterlineAxis: outward.axis });
  const pipe = lookupPipeDimensions(Number(nozzle?.nominalSizeIn), '40');
  if (!pipe) fail(`${field}.nominalSizeIn`, `No Schedule 40 size for NPS ${nozzle?.nominalSizeIn} in the pipe table.`, 'OUTSIDE_METHOD_SCOPE');
  const force = vector(nozzle?.forceN, `${field}.forceN`);
  const moment = vector(nozzle?.momentNm, `${field}.momentNm`);
  const at = (values, axis) => values[INDEX[frame[axis]]];
  const stress = api610AnnexFNozzleStress({
    FX: at(force, 'X'), FY: outward.sign * at(force, 'Y'), FZ: at(force, 'Z'), MX: at(moment, 'X'), MY: at(moment, 'Y'), MZ: at(moment, 'Z'),
    outsideDiameterMm: pipe.outsideDiameterMm, insideDiameterMm: pipe.insideDiameterMm,
  });
  return { id, stress, check: check(`ANNEXF_F2_${id}`, `${id}: principal stress ≤ 41 MPa, Schedule 40 NPS ${pipe.nps} section (F.2)`, stress.principal, API610_ANNEX_F_PRINCIPAL_LIMIT_MPA) };
}

/** F.2 for a vertical in-line pump supported only by the attached piping. */
export function api610AnnexFVerticalInline({ modelVerticalAxis, nozzles } = {}) {
  if (!Array.isArray(nozzles) || nozzles.length === 0) fail('nozzles', 'Enter at least one nozzle.');
  const rows = nozzles.map((nozzle, index) => inlineNozzle(nozzle, index, modelVerticalAxis));
  return summary('F2_INLINE_PIPING_SUPPORTED', rows.map((row) => row.check), {
    nozzleStresses: Object.freeze(rows.map((row) => Object.freeze({ id: row.id, ...row.stress }))),
  });
}

/** Runs the Annex F check that matches the mode, or returns null when it is not asked for. */
export function calculateApi610AnnexF({ mode, pumpArrangement, modelVerticalAxis, shaftAxis, nozzles } = {}) {
  if (mode === undefined || mode === null || mode === '' || mode === 'NOT_CHECKED') return null;
  if (mode === 'F1_2_HORIZONTAL') {
    if (pumpArrangement !== 'HORIZONTAL') fail('annexFCheck', 'Annex F F.1.2 is for horizontal pumps.');
    return api610AnnexFHorizontal({ modelVerticalAxis, shaftAxis, nozzles });
  }
  if (mode === 'F2_INLINE_PIPING_SUPPORTED') {
    if (pumpArrangement !== 'VERTICAL_INLINE') fail('annexFCheck', 'Annex F F.2 is for vertical in-line pumps.');
    return api610AnnexFVerticalInline({ modelVerticalAxis, nozzles });
  }
  return fail('annexFCheck', `Annex F check must be one of ${API610_ANNEX_F_MODES.join(', ')}.`);
}
