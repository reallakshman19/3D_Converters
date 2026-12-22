// R9.1: piping class picker. The user picks a piping class and a size from dropdowns;
// the project piping class master gives the schedule, wall, material, rating and corrosion
// allowance, and the pipe master gives the outside diameter. Every filled value names the
// class row it came from. The master is large (about 2.4 MB), so the page loads it on demand.
import { listPipeSizes, lookupPipeDimensions } from './pipe-catalog.js';
import { B313_MATERIAL_FACTOR_MASTER } from '../../b313-material-factors/index.js';
import { MILL_TOLERANCE_SOURCE, addFieldSources } from './basis-prefill.js';

export const PIPING_CLASS_MASTER_PATH = 'docs/Masters/Piping_class_master.json';
export const PIPING_CLASS_MASTER_URLS = Object.freeze(['../docs/Masters/Piping_class_master.json', 'docs/Masters/Piping_class_master.json']);

// Per calc: which inputs a class row fills. `p` is the header/branch prefix where a calc has one.
const FIELD_MAPS = Object.freeze({
  'PIPE.B313.THICKNESS': { od: 'outsideDiameter', wall: 'providedNominalThickness', ca: 'corrosionAllowance', mill: 'negativeMillTolerance' },
  'PIPE.B313.MATERIAL_DESIGN': { od: 'outsideDiameter', ca: 'corrosionAllowance', mill: 'negativeMillTolerance', nps: 'nps', material: 'materialId' },
  'PIPE.BRANCH.REINFORCEMENT': { od: '{p}OutsideDiameter', wall: '{p}NominalThickness', ca: '{p}CorrosionAllowance', millPercent: '{p}MillTolerancePercent' },
  'PIPE.EXTERNAL_PRESSURE.CHECK': { od: 'outsideDiameter', wall: 'nominalThickness', ca: 'corrosionAllowance', millPercent: 'millTolerancePercent' },
  'VIB.FIV.FLOW_TURBULENCE': { od: 'outsideDiameter', wall: 'wallThickness' },
  'VIB.SURGE.MOMENTUM': { od: 'outsideDiameterMm', wall: 'wallThicknessMm' },
  'VIB.SLUG.TIME_HISTORY': { od: 'baseOutsideDiameterMm', wall: 'baseWallThicknessMm', bore: 'insideDiameterMm' },
  'HAZARD.BLAST.SCREENING': { od: 'pipeOutsideDiameterMm' },
});
export const PIPING_CLASS_CALC_IDS = Object.freeze(Object.keys(FIELD_MAPS));

let classIndex = null;

// A class can list two pipes for one size (for example seamless A106 and ERW 5L), so each
// row gets its own size key: the NPS alone when it is unique, else NPS and material.
function keyRows(rows) {
  const counts = new Map();
  for (const r of rows) counts.set(r.nps, (counts.get(r.nps) ?? 0) + 1);
  return new Map(rows.map((r) => [counts.get(r.nps) > 1 ? `${r.nps}: ${r.row.Material_Name}` : r.nps, r.row]));
}

export function setPipingClassRows(rows) {
  const grouped = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const id = String(row?.['Piping Class'] ?? '').trim();
    const nps = Number(row?.Size);
    if (!id || !(nps > 0) || !Number.isFinite(Number(row?.['Wall thickness'])) || !row.Material_Name) continue;
    if (!grouped.has(id)) grouped.set(id, []);
    grouped.get(id).push({ nps: String(nps), row });
  }
  const index = new Map();
  for (const [id, list] of grouped) index.set(id, keyRows(list.sort((a, b) => Number(a.nps) - Number(b.nps))));
  classIndex = index.size ? index : null;
  return classIndex ? classIndex.size : 0;
}

export const pipingClassesLoaded = () => classIndex !== null;

export function listPipingClasses() {
  if (!classIndex) return null;
  return [...classIndex.entries()].map(([id, sizes]) => {
    const rows = [...sizes.values()];
    const materials = [...new Set(rows.map((r) => r.Material_Name))];
    return { id, material: materials.join(' / '), rating: rows[0].Rating, corrosionMm: Number(rows[0].Corrosion), sizes: [...sizes.keys()] };
  });
}

export function pipingClassSelector(calculationId) {
  return { key: 'pipingClass', label: 'Piping class and size (project piping class master)', pipingClasses: listPipingClasses(), roleSelect: calculationId === 'PIPE.BRANCH.REINFORCEMENT' };
}

function b313MaterialIdFor(materialName) {
  const name = String(materialName).trim().toUpperCase();
  const hit = (B313_MATERIAL_FACTOR_MASTER.materials ?? []).find((m) => (m.aliases ?? []).some((a) => String(a).toUpperCase() === name));
  return hit?.materialId ?? null;
}

// The 12.5 % under-tolerance source covers seamless A106, A53 and A333 only, so welded or clad pipe gets none.
const millToleranceApplies = (materialName) => /^ASTM A(106|53|333)-/u.test(materialName) && !/[/+]/u.test(materialName);

function outsideDiameterFor(nps, schedule) {
  const dim = lookupPipeDimensions(nps, schedule);
  if (dim) return { od: dim.outsideDiameterMm, source: `${dim.dimensionStandard} NPS ${dim.nps}, from the project pipe master ${dim.source}` };
  const size = listPipeSizes().find((s) => Number(s.nps) === Number(nps));
  return size ? { od: size.outsideDiameterMm, source: `NPS ${size.nps} outside diameter, from the project pipe master` } : null;
}

function addValue(out, key, value, source, unit) {
  out.values[key] = value;
  out.fieldSources[key] = source;
  if (unit) out.inputUnits[key] = unit;
}

export function resolvePipingClassPrefill(calculationId, { pipingClass, nps, role = 'header' } = {}) {
  const map = FIELD_MAPS[calculationId];
  if (!map) return { ok: false, message: `No piping class prefill for ${calculationId}.` };
  if (!classIndex) return { ok: false, message: 'Load the piping class master first.' };
  const sizes = classIndex.get(String(pipingClass ?? '').trim());
  const row = sizes?.get(String(nps ?? '').trim()) ?? sizes?.get(String(Number(nps)));
  if (!row) return { ok: false, message: `Piping class ${pipingClass} has no NPS ${nps} row.` };
  const odInfo = outsideDiameterFor(row.Size, row.SCH);
  if (!odInfo) return { ok: false, message: `NPS ${row.Size} is not in the pipe master.` };
  const p = role === 'branch' ? 'branch' : 'header';
  const key = (k) => (map[k] ? map[k].replace('{p}', p) : null);
  const classSource = `Piping class ${row['Piping Class']} (${row.Material_Name}, Class ${row.Rating}), NPS ${row.Size} Sch ${row.SCH}, from ${PIPING_CLASS_MASTER_PATH}`;
  const out = { values: {}, inputUnits: {}, fieldSources: {} };
  const notes = [`Class ${row['Piping Class']}: NPS ${row.Size} Sch ${row.SCH}, ${row.Material_Name}, Class ${row.Rating}`];
  addValue(out, key('od'), odInfo.od, odInfo.source, 'mm');
  const wall = Number(Number(row['Wall thickness']).toFixed(4));
  if (key('wall')) addValue(out, key('wall'), wall, classSource, 'mm');
  if (key('bore')) addValue(out, key('bore'), Number((odInfo.od - 2 * wall).toFixed(4)), `OD minus twice the wall; ${classSource}`, 'mm');
  if (key('ca') && Number.isFinite(Number(row.Corrosion))) addValue(out, key('ca'), Number(row.Corrosion), classSource, 'mm');
  if (key('nps')) addValue(out, key('nps'), Number(row.Size), classSource);
  if (key('material')) {
    const materialId = b313MaterialIdFor(row.Material_Name);
    if (materialId) addValue(out, key('material'), materialId, `${classSource}; matched to ${materialId} in the B31.3 material master`);
    else notes.push(`${row.Material_Name} is not in the B31.3 material master, so pick the material yourself`);
  }
  const millKey = key('mill') ?? key('millPercent');
  if (millKey && millToleranceApplies(row.Material_Name)) {
    addValue(out, millKey, key('mill') ? { basis: 'percent', value: 12.5 } : 12.5, MILL_TOLERANCE_SOURCE);
  } else if (millKey) notes.push('No under-tolerance filled: the 12.5 % source covers seamless A106, A53 and A333 only');
  addFieldSources(out.fieldSources, Object.keys(out.values), classSource);
  return { ok: true, ...out, clearKeys: [], metadata: { source: notes.join(' · '), disclaimer: 'From the project piping class master; check against your line list.' } };
}
