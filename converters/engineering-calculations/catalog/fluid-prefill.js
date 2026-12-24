// R9.2: fluid and temperature picker. The user picks a fluid and a temperature; the sourced table
// (catalog/fluid-properties.js) fills the fluid properties each calc asks for. Pressures, flows and
// the calc's own temperature fields stay the user's.
import { UNIVERSAL_GAS_CONSTANT, listGases, listLiquids, lookupGas, lookupLiquid } from './fluid-properties.js';

export const FLUID_PICKER_ID = 'FLUID_TABLE';

const LIQUID_NOTE = 'Liquid values are at atmospheric or saturation pressure; line pressure raises density and bulk modulus, a little for water and more for light hydrocarbons.';

// Per calc and phase: input key -> property of the lookup, with the unit it is written in.
const DENSITY = Object.freeze({ prop: 'densityKgM3', unit: 'kg/m3' });
const VISCOSITY = Object.freeze({ prop: 'viscosityPaS', unit: 'Pa*s' });
const FIELD_MAPS = Object.freeze({
  'VIB.FIV.FLOW_TURBULENCE': {
    LIQUID: { density: DENSITY },
    GAS: { gasDynamicViscosity: { prop: 'viscosityPaS', unit: 'Pa*s' } },
    gasNote: 'Gas density is not filled: it needs your line pressure.',
  },
  'VIB.SURGE.MOMENTUM': {
    LIQUID: { densityKgM3: DENSITY, bulkModulusPa: { prop: 'bulkModulusPa', unit: 'MPa', scale: 1e-6 } },
    GAS: { gamma: { prop: 'k' }, molecularWeightKgPerKmol: { prop: 'molecularWeight' }, gasConstantJPerKmolK: { constant: UNIVERSAL_GAS_CONSTANT } },
    gasNote: 'cp/cv is at atmospheric pressure; it changes at high line pressure.',
  },
  'VIB.SLUG.TIME_HISTORY': {
    LIQUID: { slugDensityKgM3: DENSITY, densityKgM3: DENSITY },
    liquidNote: 'Slug density is the gas-free liquid; an aerated slug is lighter.',
  },
  'RELIEF.GAS.REACTION_FORCE': {
    GAS: { specificHeatRatio: { prop: 'k' }, molecularWeight: { prop: 'molecularWeight' } },
    gasNote: 'cp/cv is at atmospheric pressure; enter the relieving temperature yourself.',
  },
  'RELIEF.LIQUID.REACTION_FORCE': { LIQUID: { density: DENSITY } },
  // R10.5: deadleg takes only the gas viscosity from the table; its molecular weight comes from the
  // form's own EI B.4 gas list, and gas density needs the line pressure.
  'VIB.DEADLEG.PULSATION': {
    GAS: { dynamicViscosityPaS: VISCOSITY },
    gasNote: 'Only the viscosity is filled. Gas density needs your line pressure; the molecular weight comes from the Gas list on the form (EI B.4).',
    label: 'Gas and temperature (fills the gas viscosity)',
  },
  'PIPE.THERMOWELL.STRESS': {
    LIQUID: { fluidDensityKgM3: DENSITY, fluidViscosityPaS: VISCOSITY },
    GAS: { fluidViscosityPaS: VISCOSITY },
    gasNote: 'Gas density is not filled: it needs your line pressure.',
  },
});
export const FLUID_CALC_IDS = Object.freeze(Object.keys(FIELD_MAPS));

function pickerLabel(map) {
  if (map.label) return map.label;
  if (map.LIQUID && map.GAS) return 'Fluid and temperature (liquid or gas; fills the fluid properties)';
  return map.GAS ? 'Gas and temperature (fills k and molecular weight)' : 'Liquid and temperature (fills density)';
}

export function fluidSelector(calculationId) {
  const map = FIELD_MAPS[calculationId];
  return {
    key: 'fluid', label: pickerLabel(map),
    fluids: { LIQUID: map.LIQUID ? listLiquids() : [], GAS: map.GAS ? listGases() : [] },
  };
}

const fillableKeys = (map) => [...new Set(['LIQUID', 'GAS'].flatMap((phase) => Object.keys(map[phase] ?? {})))];

const roundTo = (value, digits) => Number(value.toPrecision(digits));

function sourceFor(field, found) {
  if (field.constant) return field.constant.source;
  if (field.prop === 'bulkModulusPa') return `Isentropic bulk modulus K = density x speed of sound squared; ${found.source}`;
  if (field.prop === 'viscosityPaS') return found.viscositySource;
  return found.source;
}

function fillFields(fields, found) {
  const out = { values: {}, inputUnits: {}, fieldSources: {}, missing: [] };
  for (const [key, field] of Object.entries(fields)) {
    const raw = field.constant ? field.constant.valueJPerKmolK : found[field.prop];
    if (raw === null || raw === undefined) { out.missing.push(key); continue; }
    const exact = field.constant || field.prop === 'molecularWeight';
    out.values[key] = exact ? raw : roundTo(raw * (field.scale ?? 1), 5);
    out.fieldSources[key] = sourceFor(field, found);
    if (field.unit) out.inputUnits[key] = field.unit;
  }
  return out;
}

export function resolveFluidPrefill(calculationId, { fluidKey, phase, temperatureC } = {}) {
  const map = FIELD_MAPS[calculationId];
  if (!map) return { ok: false, message: `No fluid prefill for ${calculationId}.` };
  const picked = phase === 'GAS' ? 'GAS' : 'LIQUID';
  if (!String(fluidKey ?? '').trim()) return { ok: false, message: 'Pick a fluid first.' };
  const fields = map[picked];
  if (!fields) return { ok: false, message: `This calc takes a ${picked === 'GAS' ? 'liquid' : 'gas'}, not a ${picked.toLowerCase()}.` };
  const found = picked === 'GAS' ? lookupGas(fluidKey, temperatureC) : lookupLiquid(fluidKey, temperatureC);
  if (!found.ok) return { ok: false, message: found.message };
  const { missing, ...filled } = fillFields(fields, found);
  if (!Object.keys(filled.values).length) return { ok: false, message: `${found.label} has no viscosity correlation in the table. Type the viscosity from your process data.` };
  const notes = [picked === 'GAS' ? map.gasNote : LIQUID_NOTE, picked === 'LIQUID' ? map.liquidNote : null].filter(Boolean);
  return {
    ok: true, ...filled, clearKeys: [], pickerId: FLUID_PICKER_ID,
    pickerKeys: fillableKeys(map),
    metadata: { source: `${found.label} (${picked.toLowerCase()}) at ${found.temperatureC} °C, ${found.basis}`, disclaimer: notes.join(' ') },
  };
}
