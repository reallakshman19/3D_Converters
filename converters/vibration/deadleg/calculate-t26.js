// EI AVIFF 2nd Edition Module T2.6 Pulsation: Flow Induced Excitation (deadleg branch). Flowchart T2-4, printed
// p. 58 (PDF p. 66); inputs and limits printed p. 57; sound speed and Reynolds number Appendix B.8.1 and B.9,
// printed pp. 157 and 158; molecular weights Appendix B.4, printed p. 157. One sidebranch per run. Nothing has a
// default. The equations are the ones in method.js, so the repo keeps a single copy of the EI constants.
import { criticalBranchDiameterMm, deadlegStrouhalNumber } from './method.js';

export const T26_SOURCE = 'EI AVIFF 2nd Ed. Flowchart T2-4, printed p. 58';
export const T26_PHASES = Object.freeze(['GAS', 'LIQUID', 'MULTIPHASE']);
export const T26_GEOMETRIES = Object.freeze(['SINGLE_LINE_TO_CLOSED_END', 'BRANCHED_OR_COMPLEX']);
export const T26_FLOW_BASES = Object.freeze(['VELOCITY', 'MASS_FLOW']);
export const T26_SOUND_SPEED_BASES = Object.freeze(['ENTERED', 'FROM_GAS_DATA_EI_B8']);
const GAS_CONSTANT = 8314; // J/(kmol K), as printed in EI B.8.1
const HIGH_REYNOLDS = 1.6e7;
const GAS_MW = Object.freeze({ AIR: 29.0, CHLORINE: 70.9, METHANE: 16.0, NATURAL_GAS_TYPICAL: 19.5, STEAM: 18.0 });
export const T26_GASES = Object.freeze([...Object.keys(GAS_MW), 'OTHER']);

const blank = (v) => v === undefined || v === null || v === '';
const key = (v) => String(v ?? '').trim().toUpperCase();
const fail = (code, message, field) => Object.freeze({ ok: false, errors: [{ code, message, field }] });

// Reads the listed values as positive numbers and stops at the first that is blank or not positive.
function positives(input, specs) {
  const values = {};
  for (const [field, label] of specs) {
    if (blank(input[field])) return fail('T26_VALUE_REQUIRED', `${label} is required.`, field);
    values[field] = Number(input[field]);
    if (!Number.isFinite(values[field]) || values[field] <= 0) return fail('T26_VALUE_INVALID', `${label} must be more than 0.`, field);
  }
  return { ok: true, values };
}

function checkScope(input) {
  const phase = key(input.fluidPhase);
  const geometry = key(input.sidebranchGeometry);
  if (!T26_PHASES.includes(phase)) return fail('T26_PHASE_REQUIRED', `Choose the fluid phase: ${T26_PHASES.join(', ')}.`, 'fluidPhase');
  if (phase !== 'GAS') return fail('T26_NOT_GAS_OUTSIDE_APPLICABILITY', 'EI T2.6 is written for gas: it asks for the gas density and the sound speed in gas. No LOF is given for liquid or multiphase flow.', 'fluidPhase');
  if (!T26_GEOMETRIES.includes(geometry)) return fail('T26_GEOMETRY_REQUIRED', `Choose the sidebranch geometry: ${T26_GEOMETRIES.join(', ')}.`, 'sidebranchGeometry');
  if (geometry !== 'SINGLE_LINE_TO_CLOSED_END') return fail('T26_GEOMETRY_OUTSIDE_APPLICABILITY', 'EI T2.6.3: the screening does not strictly apply to a sidebranch that divides, such as a relief line feeding two valves. Its natural frequencies need a detailed acoustic analysis.', 'sidebranchGeometry');
  return { ok: true };
}

function readFlow(input) {
  const basis = key(input.flowBasis);
  if (!T26_FLOW_BASES.includes(basis)) return fail('T26_FLOW_BASIS_REQUIRED', `Choose how the flow is given: ${T26_FLOW_BASES.join(', ')}.`, 'flowBasis');
  const flow = basis === 'VELOCITY' ? ['meanVelocityMs', 'Mean velocity in the main line'] : ['massFlowKgS', 'Mass flow in the main line'];
  const read = positives(input, [['gasDensityKgM3', 'Gas density'], ['mainInsideDiameterMm', 'Main line bore'], ['branchInsideDiameterMm', 'Sidebranch bore'], flow]);
  if (!read.ok) return read;
  const v = read.values;
  const area = (Math.PI / 4) * (v.mainInsideDiameterMm / 1000) ** 2;
  return { ok: true, ...v, basis, velocity: basis === 'VELOCITY' ? v.meanVelocityMs : v.massFlowKgS / (v.gasDensityKgM3 * area) };
}

function molecularWeight(input) {
  const gas = key(input.gas);
  if (!T26_GASES.includes(gas)) return fail('T26_GAS_REQUIRED', `Choose the gas: ${T26_GASES.join(', ')}.`, 'gas');
  if (blank(input.molecularWeight) && gas !== 'OTHER') return { ok: true, value: GAS_MW[gas], source: `EI Appendix B.4, printed p. 157 (${gas})` };
  const read = positives(input, [['molecularWeight', 'Molecular weight']]);
  return read.ok ? { ok: true, value: read.values.molecularWeight, source: 'ENTERED' } : read;
}

function soundSpeed(input) {
  const basis = key(input.soundSpeedBasis);
  if (!T26_SOUND_SPEED_BASES.includes(basis)) return fail('T26_SOUND_SPEED_BASIS_REQUIRED', `Choose how the sound speed is given: ${T26_SOUND_SPEED_BASES.join(', ')}.`, 'soundSpeedBasis');
  if (basis === 'ENTERED') {
    const read = positives(input, [['speedOfSoundMs', 'Sound speed in the gas']]);
    return read.ok ? { ok: true, value: read.values.speedOfSoundMs, source: 'ENTERED', molecularWeight: null } : read;
  }
  const mw = molecularWeight(input);
  if (!mw.ok) return mw;
  const read = positives(input, [['specificHeatRatio', 'Specific heat ratio'], ['gasTemperatureK', 'Gas temperature']]);
  if (!read.ok) return read;
  const { specificHeatRatio: gamma, gasTemperatureK: temperature } = read.values;
  if (gamma <= 1) return fail('T26_GAMMA_INVALID', 'The specific heat ratio Cp/Cv of a gas is more than 1.', 'specificHeatRatio');
  return { ok: true, value: Math.sqrt((gamma * GAS_CONSTANT * temperature) / mw.value), source: `EI B.8.1: c = sqrt(gamma R Te / Mw), Mw ${mw.value} (${mw.source})`, molecularWeight: mw.value };
}

// EI doubles S when the bores are equal. Its example prints that ratio as 1.0, so a ratio that would print the same
// but is not exactly 1 is flagged when doubling S would change the LOF. The result itself stays as printed.
function equalBoreFlag(ratio, reynolds, frequencyRatio) {
  const nearlyEqual = Math.abs(ratio - 1) > 1e-12 && ratio >= 0.95 && ratio < 1.05;
  const equalAtHighReynolds = Math.abs(ratio - 1) <= 1e-12 && reynolds > HIGH_REYNOLDS;
  if (frequencyRatio >= 1 || 2 * frequencyRatio < 1) return null;
  if (nearlyEqual && reynolds <= HIGH_REYNOLDS) return 'BORES_NEARLY_EQUAL';
  return equalAtHighReynolds ? 'EQUAL_BORES_ABOVE_RE_LIMIT' : null;
}

function resonance(flow, sound, values) {
  const ratio = flow.branchInsideDiameterMm / flow.mainInsideDiameterMm;
  const reynolds = (flow.gasDensityKgM3 * flow.velocity * flow.mainInsideDiameterMm) / (1000 * values.dynamicViscosityPaS);
  const strouhal = deadlegStrouhalNumber({ ...flow, velocityMS: flow.velocity, speedOfSoundMS: sound.value }, reynolds);
  const excitationHz = (1000 * strouhal * flow.velocity) / flow.branchInsideDiameterMm;
  const naturalHz = (0.206 * sound.value) / values.branchLengthM;
  const frequencyRatio = excitationHz / naturalHz;
  const rule = reynolds > HIGH_REYNOLDS ? 'RE_ABOVE_1_6E7' : Math.abs(ratio - 1) <= 1e-12 ? 'EQUAL_BORES_2_S1' : 'S1';
  return { reynolds, strouhal, strouhalRule: rule, excitationHz, naturalHz, frequencyRatio, lof: frequencyRatio >= 1 ? 1 : 0.29, equalBoreFlag: equalBoreFlag(ratio, reynolds, frequencyRatio) };
}

export function calculateT26DeadlegPulsation(input = {}) {
  const scope = checkScope(input);
  if (!scope.ok) return scope;
  const flow = readFlow(input);
  if (!flow.ok) return flow;
  const rhoV2 = flow.gasDensityKgM3 * flow.velocity ** 2;
  const criticalMm = criticalBranchDiameterMm(rhoV2);
  const base = { ok: true, source: T26_SOURCE, velocityMs: flow.velocity, flowBasis: flow.basis, rhoV2Pa: rhoV2, criticalBranchDiameterMm: criticalMm, diameterRatio: flow.branchInsideDiameterMm / flow.mainInsideDiameterMm };
  if (flow.branchInsideDiameterMm < criticalMm) return Object.freeze({ ...base, diameterGatePassed: false, lof: 0.2 });
  const values = positives(input, [['branchLengthM', 'Sidebranch length'], ['dynamicViscosityPaS', 'Gas dynamic viscosity']]);
  if (!values.ok) return values;
  const sound = soundSpeed(input);
  if (!sound.ok) return sound;
  if (flow.velocity > sound.value) return fail('T26_VELOCITY_ABOVE_SOUND_SPEED', `The main line velocity ${flow.velocity.toFixed(1)} m/s is above the sound speed ${sound.value.toFixed(1)} m/s. Check the flow, density and gas data.`, flow.basis === 'VELOCITY' ? 'meanVelocityMs' : 'massFlowKgS');
  return Object.freeze({ ...base, diameterGatePassed: true, speedOfSoundMs: sound.value, soundSpeedSource: sound.source, molecularWeight: sound.molecularWeight, ...resonance(flow, sound, values.values) });
}
