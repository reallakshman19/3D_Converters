import {engineeringConflicts} from './engineering-authority.js';
import {keepStationIdentity} from './station-identity.js';
import {loopVectors} from './loop-vectors.js';
/**
 * UXML (uxml-topology-v1, piping-adapter dialect) -> PSI116 XML (<PipeStressExport>).
 *
 * Parameters: a UXML document as returned by vendor/from-uxml-xml.js fromUxmlXml(),
 *   plus options { nodeStart, nodeStep, sourceName, allowUnwrittenSprings }.
 * Outputs: { xmlText, trace, diagnostics, summary, releaseBlocked } where xmlText is
 *   PSI116 XML in the layout of the RMS-BLOW-1 benchmark, ready for XML->CII(2019).
 * Layout rules (mirrors AVEVA PSI exports the XML->CII(2019) engine is tuned for):
 *   - one <Branch> per run; a tee/olet branch starts at the tee/olet centre and
 *     reuses the centre's node number;
 *   - pipes are implicit between listed points; components list Endpoint 1/2, and
 *     tees/olets/elbows add 0 (centre) and 3 (branch point);
 *   - unnumbered points carry NodeNumber -1.
 * Fallback: none is guessed. Anything that cannot be placed or would be written
 *   wrong is reported with a code; errors set releaseBlocked so no CII is written
 *   from this XML. Warnings name what is written but not carried in full.
 */
import { UxmlAxesError, readAxes } from '../../vendor/uxml-axes/uxml-axes.mjs';
import { readSourceClearances } from './source-clearances.js';
import { hasInlineSif, projectInlineSifs } from './source-inline-sif.js';

const XML_NS = 'http://aveva.com/pipeStress116.xsd';
const COINCIDENT_MM = 0.5;
const IN_LINE_COS = Math.cos(Math.PI / 180); // two directions within 1 degree are one
const CERTAIN_HOST = ['EXPLICIT_ENGINEERING', 'EXACT_SOURCE'];
const OLET_SURFACE_TOL_MM = 2;
const STATION_TOL_MM = 1;
const ELBOW_TOL_MM = 1;
const DEFAULT_STIFFNESS = '1751270031350';
const DEFAULT_FRICTION = '0.3';
// XML->CII(2019) contracts spans of 6 mm or less, so a gasket that short is merged.
const ENGINE_CONTRACT_MM = 6;
// XML->CII(2019) writes its own insulation density (patched script, insulationDensityDefault).
const ENGINE_INSULATION_DENSITY = 210;
const ENGINE_INSULATION_MIN_MM = 50;
// XML->CII(2019) as the app runs it writes a rigid's N as kg x 10. A rigid read from a CII holds
// true kg (N / 9.80665), so its PSI weight is scaled to give the CII's own N back.
const ENGINE_WEIGHT_SCALE = 10;
const G = 9.80665;
// SIF&TEES types XML->CII(2019) reads from a tee's description (TEEDESC), for a UXML read from a CII.
const SIF_DESCRIPTIONS = Object.freeze({ 1: 'REINFORCED FABRICATED TEE', 2: 'UNREINFORCED FABRICATED TEE', 3: 'WELDING TEE', 4: 'SWEEPOLET', 5: 'WELDOLET', 6: 'EXTRUDED WELDING TEE' });

export const UXML_TO_PSI_SCHEMA = 'uxml-to-psi-xml/v1';

const RUN_PORTS = Object.freeze({
  PIPE: ['PIPE_END_1', 'PIPE_END_2'],
  FLANGE: ['FLANGE_END_1', 'FLANGE_END_2'],
  GASKET: ['GASKET_END_1', 'GASKET_END_2'],
  VALVE: ['VALVE_END_1', 'VALVE_END_2'],
  REDUCER: ['REDUCER_END_1', 'REDUCER_END_2'],
  TEE: ['TEE_RUN_IN', 'TEE_RUN_OUT'],
  // A rigid read from a CII (cii-to-uxml.js): its type is not known, so it is UNKNOWN with RIGID ends.
  UNKNOWN: ['RIGID_END_1', 'RIGID_END_2'],
});
const TWO_END_TYPES = Object.freeze({ FLANGE: 'FLAN', GASKET: 'GASK', VALVE: 'VALV', REDUCER: 'REDU', UNKNOWN: 'RIGID' });
const BRANCH_OUT_ROLES = ['TEE_BRANCH_OUT', 'OLET_BRANCH_OUT'];
// CAESAR II material numbers this converter writes; any other material blocks.
const MATERIAL_NUMBERS = Object.freeze({ A106B: 1, A53B: 1, API5LB: 1 });

function t(value) { return String(value ?? '').trim(); }
function num(value) { if (value === null || value === undefined || String(value).trim() === '') return null; const n = Number(value); return Number.isFinite(n) ? n : null; }
function esc(value) { return t(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function fmt(n) { return String(Number(Number(n).toFixed(3))); }
function posText(p) { return `${fmt(p.x)} ${fmt(p.y)} ${fmt(p.z)}`; }
function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
function len(a) { return Math.hypot(a.x, a.y, a.z); }
function dist(a, b) { return len(sub(a, b)); }
function lerp(a, b, s) { return { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s, z: a.z + (b.z - a.z) * s }; }
function unit(a) { const l = len(a); return l > 0 ? { x: a.x / l, y: a.y / l, z: a.z / l } : null; }
/** Raw attribute first; an empty raw value does not hide the derived one. */
function attr(comp, key) {
  const raw = comp?.rawAttributes?.[key];
  if (t(raw) !== '') return raw;
  return comp?.derived?.engineeringAttributes?.[key] ?? '';
}
function catalogue(comp) {
  try { return JSON.parse(t(comp?.rawAttributes?.['CATALOGUE-FIELD-SOURCES']) || '{}'); } catch { return {}; }
}
function catValue(comp, key) { return num(catalogue(comp)?.[key]?.sourceValue); }
function weightOf(comp) { return num(attr(comp, 'WEIGHT')) ?? catValue(comp, 'weight'); }
function isOpenEnd(port) { return !t(port?.connectsTo) || port.connectsTo === 'ENDPOINT'; }
/** "ASTM A106 Grade B", "SA-106-B", "A106-B SMLS" and "A106-B" all read as A106B. */
function materialKey(name) {
  return t(name).toUpperCase()
    .replace(/\b(ASTM|ASME|SMLS|SEAMLESS|ERW|PIPE)\b/g, ' ')
    .replace(/\bSA[- ]?(?=\d)/g, 'A')
    .replace(/\bGR(ADE)?\b\.?/g, ' ')
    .replace(/[^A-Z0-9]/g, '');
}
function materialNumber(name) { return MATERIAL_NUMBERS[materialKey(name)] ?? null; }
/** A CAESAR II material number stated by a UXML read from a CII (CII-MATERIAL-NUMBER). */
function statedMaterialNumber(comp) { const n = num(attr(comp, 'CII-MATERIAL-NUMBER')); return Number.isInteger(n) && n > 0 ? n : null; }
const fromCii = (comp) => t(attr(comp, 'CII-ELEMENT-TYPE')) !== '';
/** The run ports of a component; an UNKNOWN has them only when it is a rigid read from a CII. */
const runPortsOf = (comp) => (comp && (comp.type !== 'UNKNOWN' || fromCii(comp)) ? RUN_PORTS[comp.type] : undefined);
/** Distance of point q from the line through a with unit direction u. */
function offLine(q, a, u) { const v = sub(q, a); const s = dot(v, u); return len({ x: v.x - u.x * s, y: v.y - u.y * s, z: v.z - u.z * s }); }

function indexDocument(doc) {
  const components = new Map();
  for (const c of doc.components || []) components.set(c.id, c);
  const anchors = new Map();
  const anchorsByComp = new Map();
  for (const a of doc.anchors || []) {
    anchors.set(a.id, a);
    if (!anchorsByComp.has(a.componentId)) anchorsByComp.set(a.componentId, {});
    anchorsByComp.get(a.componentId)[a.role] = a;
  }
  const ports = new Map();
  const portsByComp = new Map();
  for (const p of doc.ports || []) {
    ports.set(p.id, p);
    if (!portsByComp.has(p.componentId)) portsByComp.set(p.componentId, {});
    portsByComp.get(p.componentId)[p.role] = p;
  }
  return { components, anchors, anchorsByComp, ports, portsByComp };
}

/** A point only when all three coordinates are finite numbers; null and '' are missing. */
function pointOf(anchor) {
  const p = anchor?.point;
  return p && [p.x, p.y, p.z].every((v) => num(v) !== null) ? { x: +p.x, y: +p.y, z: +p.z } : null;
}
function portPoint(ix, port) { return pointOf(ix.anchors.get(port?.anchorId)); }
function anchorPoint(ix, compId, role) { return pointOf(ix.anchorsByComp.get(compId)?.[role]); }

/** A size the editor exports on the component (raw attribute, else derived engineering geometry). */
function geom(comp, key) { return num(comp?.rawAttributes?.[key]) ?? num(comp?.derived?.engineeringGeometry?.[key]); }
function known(sec) { return sec && sec.od !== null && sec.wall !== null ? sec : null; }
/** Reducer ends as exported: the large end (EP1, odMm) and the small end (EP2, reducerSmall*). */
function reducerEnds(comp) {
  return { large: { od: geom(comp, 'odMm'), wall: geom(comp, 'wallThicknessMm') }, small: { od: geom(comp, 'reducerSmallOdMm'), wall: geom(comp, 'reducerSmallWallThicknessMm') } };
}
function teeRun(comp) { return { od: geom(comp, 'odMm'), wall: geom(comp, 'wallThicknessMm') }; }
function teeBranch(comp) { return { od: geom(comp, 'branchOdMm'), wall: geom(comp, 'branchWallThicknessMm') }; }
const MAX_BEND_DEG = 170;

/** Pipe OD/wall from its catalogue; a pipe read from a CII has none and uses its engineering geometry. */
function pipeSection(comp) {
  if (!fromCii(comp)) return { od: catValue(comp, 'odMm'), wall: catValue(comp, 'wallThicknessMm') };
  return { od: catValue(comp, 'odMm') ?? geom(comp, 'odMm'), wall: catValue(comp, 'wallThicknessMm') ?? geom(comp, 'wallThicknessMm') };
}

const CASES = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9]);
function processFields(comp) {
  const temperatures = CASES.map((i) => num(attr(comp, `TEMPERATURE-${i}`)));
  const pressures = CASES.map((i) => num(attr(comp, `PRESSURE-${i}`)));
  return {
    temperatures, pressures, t1: temperatures[0], p1: pressures[0],
    ca: num(attr(comp, 'CORROSION-ALLOWANCE')),
    insul: num(attr(comp, 'INSULATION-THICKNESS')),
    fluidDensity: num(attr(comp, 'FLUID-DENSITY-KG-M3')),
    insulDensity: num(attr(comp, 'INSULATION-DENSITY-KG-M3')),
    material: t(attr(comp, 'MATERIAL')),
    pipingClass: t(attr(comp, 'PIPING-CLASS')),
    rating: t(attr(comp, 'RATING')),
  };
}
const sameCases = (a, b) => a.every((v, i) => v === b[i]);
const PROCESS_KEYS = ['ca', 'insul', 'insulDensity'];

// XML->CII(2019) copies Pressure1 into the CII unchanged and the CII states KPa,
// so pressures are written in kPa (and labelled kPa).
function pressureFactorToKpa(unit) {
  const u = t(unit).toLowerCase();
  if (u === 'kpa') return 1;
  if (u === 'pa' || u === 'pascal') return 0.001;
  if (u === 'mpa') return 1000;
  if (u === 'bar') return 100;
  return null;
}

/** XML->CII(2019)'s own rank of a point among points it joins (_node_priority, xml_to_cii2019_contracted_direction.py). */
function engineRank({ row, shared, restrained, named, end }) {
  const fitting = row.type === 'TEE' || row.type === 'OLET';
  if (shared) return 1000;
  if (row.type === 'ELBO' && row.bendRadius > 0) return 950;
  if (fitting && row.endpoint <= 1) return 900;
  if (row.type === 'REDU') return 850;
  if (fitting || row.type === 'BRAN') return 800;
  if (restrained) return 700;
  if (named) return 600;
  if (end) return 500;
  return row.type === 'RIGID' || row.rigid === '2' ? 400 : 0;
}
/** The numbered rows of one branch in groups: XML->CII(2019) joins each group into one node and keeps `kept.row`. */
export function joinedPoints(rows, shared, threshold = ENGINE_CONTRACT_MM) {
  const nodes = rows.filter((r) => r.numbered);
  const written = (p) => ({ x: +fmt(p.x), y: +fmt(p.y), z: +fmt(p.z) });
  const groups = [];
  nodes.forEach((row, i) => {
    const own = { row, shared: shared.has(row.number), restrained: !!row.restraints?.length, named: !!row.name, end: i === 0 || i === nodes.length - 1 };
    const group = groups[groups.length - 1];
    if (!group || dist(written(group.kept.row.pos), written(row.pos)) > threshold) { groups.push({ rows: [row], kept: own }); return; }
    group.rows.push(row);
    const both = { restrained: group.kept.restrained || own.restrained, named: group.kept.named || own.named };
    group.kept = { ...(engineRank(own) > engineRank(group.kept) ? own : group.kept), ...both };
  });
  return groups;
}

export function convertUxmlToPsiXml(doc, options = {}) {
  const retainShort = options.keepCiiStations === true && options.keepShortCiiSpans === true &&
    doc.components.some(fromCii);
  const threshold = retainShort ? 0 : ENGINE_CONTRACT_MM;
  const ix = indexDocument(doc);
  const diagnostics = [];
  const trace = [];
  const diag = (severity, code, message, context = {}) => diagnostics.push({ severity, code, message, ...context });
  // Geometry generation cannot satisfy a source-native analysis hold or a loss contract.
  const held = String(doc.header?.analysisRelease || '').toUpperCase() === 'BLOCKED'
    || doc.header?.purpose === 'geometry-review-only';
  if (held) diag('error', 'UXML_CII_SOURCE_REVIEW_HOLD', 'Source is geometry review only; resolve engineering/source authority before regeneration.');
  for (const entry of doc.diagnostics || []) {
    if (String(entry.severity).toLowerCase() === 'error' || String(entry.sourceSeverity).toLowerCase() === 'error')
      diag('error', 'UXML_CII_SOURCE_DIAGNOSTIC_HOLD', entry.message || entry.code || 'Unresolved source error', {sourceCode: entry.code});
  }
  for (const entry of doc.lossContract || []) {
    diag('error', 'UXML_CII_SOURCE_LOSS_HOLD', entry.message || entry.reason || entry.code || 'Unresolved source loss', {sourceCode: entry.code});
  }
  for(const c of doc.components || [])for(const conflict of engineeringConflicts(c))
    diag('error','UXML_CII_FIELD_AUTHORITY_CONFLICT',c.id+' '+conflict.key+': '+conflict.reason,{componentId:c.id,...conflict});
  const nodeStart = num(options.nodeStart) ?? 10;
  const nodeStep = num(options.nodeStep) ?? 10;
  if (!Number.isInteger(nodeStart) || nodeStart < 1 || !Number.isInteger(nodeStep) || nodeStep < 1) {
    diag('error', 'UXML_CII_NODE_NUMBERING_INVALID', `Node start ${options.nodeStart ?? ''} and step ${options.nodeStep ?? ''} must be whole numbers of 1 or more.`);
  }
  let nextNode = nodeStart;
  const takeNode = () => { const n = nextNode; nextNode += nodeStep; return n; };

  // Contract uxml-axes/1: the file is stored Z up, or it is refused. Older files do not say; they are read as Z up.
  try {
    if (!readAxes(doc).stated) diag('warning', 'UXML_CII_AXES_NOT_STATED', 'The UXML does not state its vertical axis (header.axes); it is read as Z up.');
  } catch (error) {
    if (!(error instanceof UxmlAxesError)) throw error;
    diag('error', `UXML_CII_${error.code}`, `The UXML's coordinates cannot be trusted: ${error.message}.`);
  }

  const units = doc.units || {};
  // The reader fills unit defaults; the units the file itself states decide the "assumed" warnings.
  const stated = options.statedUnits || units;
  if (t(units.coordinates).toUpperCase() !== 'MM') diag('error', 'UXML_CII_UNITS_NOT_MM', `Coordinates unit "${t(units.coordinates)}" is not MM; only MM is written.`);
  if (t(units.length) && t(units.length).toUpperCase() !== 'MM') diag('error', 'UXML_CII_UNITS_NOT_MM', `Length unit "${t(units.length)}" is not MM; gaps and lengths are written in mm.`);
  if (!t(stated.pressure)) diag('warning', 'UXML_CII_UNIT_ASSUMED', 'The UXML states no pressure unit; kPa is assumed.');
  const pressureFactor = pressureFactorToKpa(units.pressure || 'kPa');
  if (pressureFactor === null) diag('error', 'UXML_CII_PRESSURE_UNIT_UNKNOWN', `Pressure unit "${t(units.pressure)}" is not known.`);
  if (!t(stated.temperature)) diag('warning', 'UXML_CII_UNIT_ASSUMED', 'The UXML states no temperature unit; C is assumed.');
  else if (!['C', 'DEGC'].includes(t(units.temperature).toUpperCase())) diag('error', 'UXML_CII_TEMPERATURE_UNIT_NOT_C', `Temperature unit "${t(units.temperature)}" is not C.`);
  if (!t(stated.weight)) diag('warning', 'UXML_CII_UNIT_ASSUMED', 'The UXML states no weight unit; KG is assumed.');
  else if (t(units.weight).toUpperCase() !== 'KG') diag('error', 'UXML_CII_WEIGHT_UNIT_NOT_KG', `Weight unit "${t(units.weight)}" is not KG; only KG is written.`);

  const pipes = (doc.components || []).filter((c) => c.type === 'PIPE');
  const elbows = (doc.components || []).filter((c) => c.type === 'ELBOW');
  const olets = (doc.components || []).filter((c) => c.type === 'OLET');
  const supportsByPipe = new Map();
  const supportsAtFace = new Map();
  const placed = new Set();
  const pipeEnds = (pipe) => {
    const a = portPoint(ix, ix.portsByComp.get(pipe.id)?.PIPE_END_1);
    const b = portPoint(ix, ix.portsByComp.get(pipe.id)?.PIPE_END_2);
    return a && b && dist(a, b) > 0 ? { a, b, L: dist(a, b) } : null;
  };

  for (const c of doc.components || []) {
    for (const role of runPortsOf(c) || []) {
      const port = ix.portsByComp.get(c.id)?.[role];
      if (port && !t(port.connectsTo)) diag('warning', 'UXML_CII_PORT_NOT_CONNECTED', `${c.type} ${c.id} port ${role} has no connection; written as an open end.`, { uxmlId: c.id });
    }
  }

  // Supports: projected onto the host pipe's centreline. Stations count from PIPE_END_1.
  /** The direction of a straight component, end to end. */
  const hostEndsOf = (c) => (runPortsOf(c) || []).map((role) => portPoint(ix, ix.portsByComp.get(c.id)?.[role]));
  const axisOf = (c) => {
    const [a, b] = hostEndsOf(c);
    return a && b ? unit(sub(b, a)) : null;
  };
  for (const s of doc.supports || []) {
    const sure = (s.hostCandidates || []).filter((h) => CERTAIN_HOST.includes(h?.confidence));
    const sureAxis = sure.length === 1 ? axisOf(ix.components.get(sure[0].componentId)) : null;
    const comp = ix.components.get(s.componentId);
    const point = pointOf(ix.anchors.get(s.supportAnchorId));
    if (!point) { diag('error', 'UXML_CII_SUPPORT_NOT_HOSTED', `Support ${s.componentId} has no point (a coordinate is missing).`, { uxmlId: s.componentId }); continue; }
    let hit = null;
    for (const host of s.hostCandidates || []) {
      const pipe = ix.components.get(host?.componentId);
      // Read from a CII, a support on the end face of a flange, valve, rigid or reducer goes on that end's row.
      const face = fromCii(comp) && pipe && pipe.type !== 'PIPE' && pipe.type !== 'TEE' && runPortsOf(pipe)
        ? runPortsOf(pipe).find((role) => { const q = portPoint(ix, ix.portsByComp.get(pipe.id)?.[role]); return q && dist(q, point) <= COINCIDENT_MM; })
        : null;
      if (face) { hit = { face: true, comp: pipe, point: portPoint(ix, ix.portsByComp.get(pipe.id)[face]) }; break; }
      const ends = pipe?.type === 'PIPE' ? pipeEnds(pipe) : null;
      if (!ends) continue;
      const station = dot(sub(point, ends.a), sub(ends.b, ends.a)) / ends.L;
      if (station < -COINCIDENT_MM || station > ends.L + COINCIDENT_MM) continue;
      const along = Math.min(Math.max(station, 0), ends.L);
      const centre = lerp(ends.a, ends.b, along / ends.L);
      const off = dist(point, centre);
      const { od } = pipeSection(pipe);
      if (off > COINCIDENT_MM && (od === null || off > od / 2 + OLET_SURFACE_TOL_MM)) continue;
      hit = { pipe, station: along, centre, off, stated: num(host.stationMm) };
      break;
    }
    if (!hit) { diag('error', 'UXML_CII_SUPPORT_NOT_HOSTED', `Support ${s.componentId}: no host pipe passes within its radius of the support point${fromCii(comp) ? ', and no host component ends there' : ''}.`, { uxmlId: s.componentId }); continue; }
    if (hit.face) {
      if (!supportsAtFace.has(hit.comp.id)) supportsAtFace.set(hit.comp.id, []);
      supportsAtFace.get(hit.comp.id).push({ kind: 'SUPPORT', support: s, comp, host: hit.comp, point: hit.point, axis: sureAxis || axisOf(hit.comp) });
      continue;
    }
    if (hit.stated !== null && Math.abs(hit.stated - hit.station) > STATION_TOL_MM) {
      diag('error', 'UXML_CII_SUPPORT_STATION_MISMATCH', `Support ${s.componentId}: station ${fmt(hit.stated)} mm does not match its point (${fmt(hit.station)} mm along ${hit.pipe.id}).`, { uxmlId: s.componentId });
      continue;
    }
    if (hit.off > COINCIDENT_MM) diag('warning', 'UXML_CII_SUPPORT_POINT_OFF_AXIS', `Support ${s.componentId}: its point is ${fmt(hit.off)} mm off the centreline of ${hit.pipe.id}; written on the centreline.`, { uxmlId: s.componentId });
    if (!supportsByPipe.has(hit.pipe.id)) supportsByPipe.set(hit.pipe.id, []);
    supportsByPipe.get(hit.pipe.id).push({ kind: 'SUPPORT', support: s, comp, host: hit.pipe, station: hit.station, point: hit.centre, axis: sureAxis || axisOf(hit.pipe) });
  }

  // Olets: the header tap is not port-linked in the editor's export; place it by
  // projecting its header-side anchor onto the pipe whose surface it touches.
  const oletsByPipe = new Map();
  for (const o of olets) {
    const tapPort = ix.portsByComp.get(o.id)?.OLET_HEADER_TAP;
    const outPort = ix.portsByComp.get(o.id)?.OLET_BRANCH_OUT;
    const tap = portPoint(ix, tapPort) || anchorPoint(ix, o.id, 'EP1');
    const out = portPoint(ix, outPort) || anchorPoint(ix, o.id, 'EP2');
    if (!tap || !out) { diag('error', 'UXML_CII_OLET_ANCHORS_MISSING', `Olet ${o.id} has no header or branch point.`, { uxmlId: o.id }); continue; }
    let best = null;
    for (const p of pipes) {
      const ends = pipeEnds(p);
      const { od } = pipeSection(p);
      if (!ends || od === null) continue;
      const s = dot(sub(tap, ends.a), sub(ends.b, ends.a)) / (ends.L * ends.L);
      if (s < 0 || s > 1) continue;
      const centre = lerp(ends.a, ends.b, s);
      const off = Math.abs(dist(tap, centre) - od / 2);
      if (off <= OLET_SURFACE_TOL_MM && (!best || off < best.off)) best = { pipe: p, station: s * ends.L, centre, off };
    }
    if (!best) { diag('error', 'UXML_CII_OLET_HEADER_NOT_FOUND', `Olet ${o.id}: no pipe surface within ${OLET_SURFACE_TOL_MM} mm of its header tap.`, { uxmlId: o.id }); continue; }
    if (!t(o.branchBore) && !tapPort?.connectsTo?.includes(':')) {
      diag('warning', 'UXML_CII_OLET_READ_FROM_EP1_EP2', `Olet ${o.id}: written from EP1 (header tap) and EP2 (branch out); the export has no CP/BP or branch bore.`, { uxmlId: o.id });
    }
    const w = weightOf(o);
    if (w) diag('warning', 'UXML_CII_WEIGHT_NOT_CARRIED', `Olet ${o.id}: weight ${fmt(w)} kg is not carried (XML->CII(2019) weighs rigid elements only).`, { uxmlId: o.id });
    if (!oletsByPipe.has(best.pipe.id)) oletsByPipe.set(best.pipe.id, []);
    oletsByPipe.get(best.pipe.id).push({ kind: 'OLET', comp: o, station: best.station, centre: best.centre, branchPoint: out, outPort });
  }

  // Elbows sit on pipe corners (CP) without ports.
  const elbowAtCorner = (point) => elbows.find((e) => { const cp = anchorPoint(ix, e.id, 'CP'); return cp && dist(cp, point) <= COINCIDENT_MM; });

  // Walk the run from a port without writing anything: the exit port of a component.
  const runExit = (comp, role) => {
    const pair = runPortsOf(comp);
    if (!pair || !pair.includes(role)) return null;
    return ix.portsByComp.get(comp.id)?.[pair[1 - pair.indexOf(role)]] || null;
  };
  /** Pipes on the run from a port (through flanges, valves, reducers and tee runs). */
  const runPipes = (portId) => {
    const out = [];
    const seen = new Set();
    let current = portId;
    while (current && current !== 'ENDPOINT' && out.length < 10000) {
      const port = ix.ports.get(current);
      const comp = ix.components.get(port?.componentId);
      if (!comp || seen.has(comp.id)) break;
      seen.add(comp.id);
      out.push(comp);
      const exit = runExit(comp, port.role);
      current = exit && !isOpenEnd(exit) ? exit.connectsTo : null;
    }
    return out;
  };
  /** The section met first along the run from a port: a pipe, the facing end of a reducer, or a tee run (as exported). */
  const sectionFrom = (portId) => {
    const seen = new Set();
    let current = portId;
    while (current && current !== 'ENDPOINT') {
      const port = ix.ports.get(current);
      const comp = ix.components.get(port?.componentId);
      if (!comp || seen.has(comp.id)) return null;
      seen.add(comp.id);
      if (comp.type === 'PIPE') return known(pipeSection(comp));
      if (comp.type === 'REDUCER') { const e = reducerEnds(comp); return known(port.role === 'REDUCER_END_1' ? e.large : e.small); }
      if (comp.type === 'TEE' && known(teeRun(comp))) return teeRun(comp);
      const exit = runExit(comp, port.role);
      current = exit && !isOpenEnd(exit) ? exit.connectsTo : null;
    }
    return null;
  };
  // Pipes on a tee/olet branch line (never a main-route start).
  const branchSide = new Set();
  for (const p of doc.ports || []) {
    if (BRANCH_OUT_ROLES.includes(p.role) && !isOpenEnd(p)) for (const c of runPipes(p.connectsTo)) branchSide.add(c.id);
  }

  const branches = [];
  const teeCentre = new Map(); // tee id -> its centre row (or the number kept for it)
  const branchWalked = new Set(); // tees whose branch was walked from its far end
  const loopsClosed = new Set();
  /** The numbered node a CII loop closes on, or null. */
  function loopTarget(comp, port, byBranch, current) {
    if (byBranch) {
      const cp = anchorPoint(ix, comp.id, 'CP');
      if (!cp) return null;
      if (!teeCentre.has(comp.id)) teeCentre.set(comp.id, { number: takeNode(), pos: cp, reserved: true });
      branchWalked.add(comp.id);
      return teeCentre.get(comp.id);
    }
    const p = portPoint(ix, port);
    if (!p) return null;
    const row = [...branches.flatMap((b) => b.rows), ...current.rows].find((r) => r.numbered && dist(r.pos, p) <= COINCIDENT_MM);
    // A row already at the closing point would make a zero-length element: not written.
    if (!row || (current.lastNumbered && dist(current.lastNumbered, row.pos) <= COINCIDENT_MM)) return null;
    return row;
  }
  /** Groups of run components joined by ports (and olets on their header pipe). */
  function countPieces() {
    const up = new Map();
    const find = (x) => { while (up.get(x) !== x) x = up.get(x); return x; };
    const isRun = (c) => c && (c.type === 'OLET' || runPortsOf(c));
    for (const c of doc.components || []) if (isRun(c)) up.set(c.id, c.id);
    const join = (a, b) => { if (up.has(a) && up.has(b)) up.set(find(a), find(b)); };
    for (const p of doc.ports || []) if (!isOpenEnd(p)) join(p.componentId, ix.ports.get(p.connectsTo)?.componentId);
    for (const [pipeId, list] of oletsByPipe) for (const e of list) join(pipeId, e.comp.id);
    return [...up.keys()].filter((x) => find(x) === x).length;
  }
  const readFromCii = (doc.components || []).some(fromCii);
  const queue = [], outletCentres = new Map();
  const visited = new Set();
  const unmappedMaterials = new Set();
  const zeroStated = new Set();
  const sharpCorners = new Set();

  /** The tee description that gives the engine the CII's own SIF type back ('' for editor UXML and type 0). */
  const sifLost = [];
  function sifText(comp) {
    const type = fromCii(comp) ? num(attr(comp, 'CII-SIF-TYPE')) : null;
    if (type && !SIF_DESCRIPTIONS[type]) sifLost.push(`${comp.id} (${type})`);
    return SIF_DESCRIPTIONS[type] || '';
  }
  const typesLost = [];
  const noMaterial = [];
  const aimed = []; // guides and limit stops with the direction the UXML gives them
  const joinedNode = new Map(); // node number -> the number XML->CII(2019) joins it into
  const nodeInCii = (number) => { let n = number; while (joinedNode.has(n)) n = joinedNode.get(n); return n; };

  function rowBase(comp, od, wall, proc) {
    return { od, wall, ca: proc.ca, insul: proc.insul, refNo: comp?.id || '', ownValues: comp?.type !== 'PIPE' && comp?.type !== 'SUPPORT' };
  }

  function placeSupport(branch, e, host, base) {
    const restraints = supportRestraints(e.support, diag, options, e.comp, hostEndsOf(e.host));
    placed.add(e.support.componentId);
    const row = host
      ? Object.assign(host, { restraints: [...(host.restraints || []), ...restraints], name: host.name || e.support.componentId })
      : branch.push({ type: 'ATTA', endpoint: 0, numbered: true, pos: e.point, name: e.support.componentId, restraints, ...base, refNo: e.support.componentId });
    if (e.axis && restraints.some((r) => r.type === 'GUI' || r.type === 'LIM')) aimed.push({ id: e.support.componentId, axis: e.axis, row });
    trace.push({ uxmlId: e.support.componentId, uxmlType: 'SUPPORT', psiType: row.type, node: row.number, position: posText(e.point), note: restraints.map((r) => r.type).join('+') || 'no restraint written' });
  }

  /**
   * XML->CII(2019) joins numbered points ENGINE_CONTRACT_MM or less apart and keeps one row of them. An element takes
   * its Rigid flag, weight, CA, insulation and material from its end row and its OD and wall from its first row. So the
   * row kept must hold the end values of the first point (the element before the short pieces) and the size of the last
   * one (the element after them), or a short piece gives its values to a whole pipe and a flange loses its weight.
   * Read from a CII every such group is written as one point; editor UXML is changed only where the result was wrong.
   * Returns the ids of the short elements that have no element of their own in the CII.
   */
  function settleShortSpans() {
    const count = new Map();
    for (const r of branches.flatMap((b) => b.rows)) if (r.numbered) count.set(r.number, (count.get(r.number) || 0) + 1);
    const shared = new Set([...count].filter(([, n]) => n > 1).map(([number]) => number));
    const kept = new Set(); const lost = new Set();
    const labelOf = (id) => { const type = ix.components.get(id)?.type || ''; return `${type === 'UNKNOWN' ? 'Rigid' : type.slice(0, 1) + type.slice(1).toLowerCase()} ${id}`.trim(); };
    const ends = (r) => [r.rigid === '2', r.rigid === '2' ? r.weight : 0, r.ca ?? null, r.insul ?? null, r.materialCode ?? null, r.fluidDensity ?? null];
    const same = (a, b) => a.every((v, i) => v === b[i]);
    for (const b of branches) {
      let before = null; // the row kept for the group before this one
      const groups = joinedPoints(b.rows, shared, threshold);
      groups.forEach((group, g) => {
        const first = group.rows[0]; const last = group.rows[group.rows.length - 1]; const engineRow = group.kept.row;
        const endsHere = g > 0; // an element ends on the first point (a line's first point has none)
        const startsHere = g < groups.length - 1;
        group.rows.forEach((r, i) => { if (endsHere || i) (i ? lost : kept).add(r.endOf ?? r.span?.id); });
        const previous = before; before = engineRow;
        // The engine takes a line's last OD from its end row: that is the OD the last element starts with.
        const lineEnd = endsHere && engineRow.type === 'BRAN' && engineRow.endpoint === 2;
        if (readFromCii && lineEnd) engineRow.od = previous.od;
        if (group.rows.length === 1) return;
        const adjacentDensity = endsHere ? first.fluidDensity : groups[g+1]?.rows[0].fluidDensity;
        const losesDensity = group.rows.slice(1).some((r, i) => r.fluidDensity != null && adjacentDensity != null
          && r.fluidDensity !== adjacentDensity && dist(r.pos, group.rows[i].pos) > COINCIDENT_MM);
        if (losesDensity) diag('error', 'UXML_CII_SHORT_SPAN_FLUID_DENSITY',
          `Different fluid densities near ${first.refNo || first.number} require a span longer than ${ENGINE_CONTRACT_MM} mm to survive CII short-span contraction.`);
        if (!readFromCii && (!endsHere || same(ends(engineRow), ends(first))) && (!startsHere || (engineRow.od === last.od && engineRow.wall === last.wall)) && (!lineEnd || engineRow.od === previous.od)) return;
        // A fitting's centre and a node other branches use must stay; else the first point does, which has the end values.
        const fixed = group.rows.filter((r) => shared.has(r.number) || ['TEE', 'OLET', 'ELBO'].includes(r.type));
        const row = fixed.length ? engineRow : first;
        before = row;
        const size = startsHere ? { od: last.od, wall: last.wall } : (lineEnd ? { od: previous.od } : {});
        if (row !== first) {
          const rigid = endsHere && first.rigid === '2';
          if (rigid && row.type === 'ELBO') {
            diag('warning', 'UXML_CII_WEIGHT_NOT_CARRIED', `${labelOf(first.endOf ?? first.refNo)} ends ${fmt(dist(first.pos, row.pos))} mm before the corner of ${row.refNo}: XML->CII(2019) joins the two points, so it is written as pipe and its weight is not in the CII.`, { uxmlId: first.endOf ?? first.refNo });
          } else {
            Object.assign(row, { rigid: rigid ? '2' : (row.rigid === '2' ? undefined : row.rigid), weight: rigid ? first.weight : 0 });
            if (rigid && row.type === 'TEE') row.type = 'OLET'; // XML->CII(2019) sets the weight of a TEE row to 0
          }
          if (endsHere) Object.assign(row, { ca: first.ca, insul: first.insul, materialCode: first.materialCode, fluidDensity: first.fluidDensity });
        }
        Object.assign(row, size, { pos: engineRow.pos, name: engineRow.name || group.rows.find((r) => r.name)?.name || '' });
        for (const r of group.rows) {
          if (r === row) continue;
          renumberTrace(r.number, row.number);
          if (nodeInCii(row.number) !== r.number) joinedNode.set(r.number, row.number);
          if (fixed.includes(r)) {
            if (dist(r.pos, row.pos) > COINCIDENT_MM) diag('warning', 'UXML_CII_FITTINGS_JOINED', `${r.refNo} is ${fmt(dist(r.pos, row.pos))} mm from ${row.refNo}: XML->CII(2019) joins points ${ENGINE_CONTRACT_MM} mm or less apart, so both are one node and only one SIF type is written.`, { uxmlId: r.refNo });
            continue;
          }
          if (r.restraints?.length) row.restraints = [...(row.restraints || []), ...r.restraints];
          if (r.type === 'ATTA') b.rows.splice(b.rows.indexOf(r), 1);
          else Object.assign(r, { numbered: false, rigid: undefined, weight: 0, restraints: undefined, name: '' });
        }
      });
    }
    const gone = [...lost].filter((id) => id && !kept.has(id));
    for (const id of gone) {
      const comp = ix.components.get(id);
      const w = comp.type === 'PIPE' ? null : weightOf(comp);
      if (w > 0) diag('warning', 'UXML_CII_WEIGHT_NOT_CARRIED', `${labelOf(id)}: XML->CII(2019) merges spans of ${ENGINE_CONTRACT_MM} mm or less, so its ${fmt(w)} kg is not in the CII.`, { uxmlId: id });
    }
    if (readFromCii && gone.length) diag('warning', 'UXML_CII_SHORT_ELEMENT_JOINED', `${gone.length} element(s) of ${ENGINE_CONTRACT_MM} mm or less are joined to the element next to them by XML->CII(2019), so their own size, material, corrosion allowance, insulation and rigid record are not in the CII: ${gone.slice(0, 5).join(', ')}${gone.length > 5 ? ', ...' : ''}.`);
    return gone;
  }
  /** A node number that is no longer written: its trace rows name the node that stands for it. */
  function renumberTrace(from, to) {
    if (from === to) return;
    for (const row of trace) row.node = typeof row.node === 'number' ? (row.node === from ? to : row.node) : String(row.node).split('/').map((n) => (n === String(from) ? String(to) : n)).join('/');
  }

  function walk(startPort, startRow, startPoint) {
    const branch = { name: '', rows: [], proc: null, lastNumbered: null, uxmlIds: [], components: [] };
    let current = startPort;
    let firstPipe = null;
    let prevOut = startPoint || null;
    let pendingElbow = null;
    let previousSection = null;
    branch.push = (row) => {
      row.fluidDensity ??= branch.fluidDensity;
      // Read from a CII, a row states the material, CA and insulation of the element that ends there.
      if (branch.span) {
        row.span ??= branch.span;
        if (row.numbered && row.materialCode === undefined && row.span.material) row.materialCode = row.span.material;
      }
      if (row.numbered) {
        if (row.number === undefined) row.number = takeNode();
        branch.lastNumbered = row.pos;
        branch.lastNumberedRow = row;
      }
      branch.rows.push(row);
      return row;
    };
    const push = branch.push;
    const spanOf = (comp, material, proc) => ({ id: comp.id, material, ca: proc.ca, insul: proc.insul });
    /**
     * Read from a CII, a rigid or a supported pipe can end on the very node of a tee, an olet or a closed
     * loop. The engine keeps one row per point, so the row that stays takes over that end: its number,
     * Rigid flag, weight, restraints and name. Returns those fields (empty when none ends at pos).
     */
    const takeEnd = (pos, number) => {
      const end = branch.lastNumberedRow;
      if (!readFromCii || !(end?.rigidFromCii || end?.type === 'ATTA') || dist(end.pos, pos) > COINCIDENT_MM) return number === undefined ? {} : { number };
      const { rigid, weight, restraints, name, fluidDensity } = end;
      const kept = number ?? end.number;
      renumberTrace(end.number, kept);
      end.number = kept; // the row goes; a guide on it is still looked up by this number
      if (end.type === 'ATTA') branch.rows.splice(branch.rows.indexOf(end), 1);
      else Object.assign(end, { numbered: false, rigid: undefined, weight: 0, restraints: undefined, name: '' });
      return { number: kept, rigid, weight, fluidDensity, ...(restraints ? { restraints } : {}), ...(name ? { name } : {}) };
    };
    let lastSection = { od: startRow?.od ?? null, wall: startRow?.wall ?? null };
    let runStart = null; // where the current straight run began (line start or an elbow corner)
    let lineProc = startRow?.parentProc || null;
    // The section at the start: a tee's exported branch size, else the first section along the
    // run (a pipe through flanges, gaskets and valves, or a reducer's facing end). Never guessed.
    const down = sectionFrom(startPort);
    // Read from a CII, a line of rigids only starts with its first rigid's own size.
    const firstComp = ix.components.get(ix.ports.get(startPort)?.componentId);
    const ownStart = !down && fromCii(firstComp) && geom(firstComp, 'odMm') !== null ? { od: geom(firstComp, 'odMm'), wall: geom(firstComp, 'wallThicknessMm') } : null;
    const startSection = startRow?.inheritSection || down || ownStart || { od: null, wall: null };
    const startLabel = startRow?.refNo || ix.ports.get(startPort)?.componentId || startPort;
    if (startRow?.inheritSection && down && Math.abs(down.od - startRow.inheritSection.od) > COINCIDENT_MM) {
      diag('error', 'UXML_CII_BRANCH_SECTION_MISMATCH', `Branch out of ${startLabel}: the tee states branch OD ${fmt(startRow.inheritSection.od)} mm but the branch line starts at ${fmt(down.od)} mm.`, { uxmlId: startLabel });
    }
    if (startRow && lastSection.od === null) {
      lastSection = startSection;
      if (lastSection.od === null || lastSection.wall === null) diag('error', 'UXML_CII_BRANCH_SECTION_UNKNOWN', `Branch out of ${startLabel}: no section is stated (no pipe, no tee branch size, no reducer size); an olet's branch size is not in the export.`, { uxmlId: startLabel });
      startRow.od = lastSection.od; startRow.wall = lastSection.wall;
    }
    if (startRow) push(startRow);
    while (current && current !== 'ENDPOINT') {
      const port = ix.ports.get(current);
      if (!port) { diag('error', 'UXML_CII_PORT_MISSING', `Port ${current} is referenced but not defined.`); break; }
      const comp = ix.components.get(port.componentId);
      if (!comp) { diag('error', 'UXML_CII_PORT_MISSING', `Port ${current} names component ${port.componentId}, which is not defined.`); break; }
      const byBranch = comp.type === 'TEE' && port.role === 'TEE_BRANCH_OUT';
      if (visited.has(comp.id) || byBranch) {
        // Read from a CII, a closed loop or a tee met from its branch side is written: the branch ends
        // on the node already written there (or the tee centre's number, kept for when its run is walked).
        const target = fromCii(comp) ? loopTarget(comp, port, byBranch, branch) : null;
        if (target) {
          push({ type: 'BRAN', endpoint: 2, numbered: true, ...takeEnd(target.pos, target.number), pos: target.pos, conn: 'BRAN', ...rowBase(comp, lastSection.od, lastSection.wall, processFields(comp)) });
          loopsClosed.add(comp.id);
          break;
        }
        if (byBranch && !visited.has(comp.id)) diag('error', 'UXML_CII_TEE_ENTERED_BY_BRANCH', `Tee ${comp.id} is entered by its branch port; the route must reach a tee by its run.`, { uxmlId: comp.id });
        else diag('error', 'UXML_CII_LOOP_NOT_SUPPORTED', `The route reaches ${comp.type} ${comp.id} a second time (a closed loop); loops are not written.`, { uxmlId: comp.id });
        break;
      }
      const pair = runPortsOf(comp);
      if (readFromCii && port.role === 'OLET_BRANCH_OUT') {
        branchWalked.add(comp.id);
        const target = outletCentres.get(comp.id);
        if (target && target.number !== startRow?.number) {
          push({ type: 'BRAN', endpoint: 2, numbered: true, ...takeEnd(target.pos, target.number),
            pos: target.pos, conn: 'BRAN', ...rowBase(comp, lastSection.od, lastSection.wall, lineProc) });
          loopsClosed.add(comp.id);
        } else diag('error', 'UXML_CII_OLET_TO_OLET', `The line out of ${startLabel} ends on the branch side of olet ${comp.id}: a line between two olets (a bypass, for example) cannot be written yet.`, { uxmlId: comp.id });
        break;
      }
      if (!pair || !pair.includes(port.role)) { diag('error', 'UXML_CII_RUN_PORT_UNKNOWN', `${comp.type} ${comp.id} entered by unknown port ${port.role}.`, { uxmlId: comp.id }); break; }
      visited.add(comp.id); placed.add(comp.id); branch.uxmlIds.push(comp.id);
      const exitPort = runExit(comp, port.role);
      if (!exitPort) { diag('error', 'UXML_CII_PORT_MISSING', `${comp.type} ${comp.id} has no port opposite ${port.role}.`, { uxmlId: comp.id }); break; }
      const pIn = portPoint(ix, port); const pOut = portPoint(ix, exitPort);
      if (!pIn || !pOut) { diag('error', 'UXML_CII_ANCHOR_MISSING', `${comp.type} ${comp.id} has a port without a point.`, { uxmlId: comp.id }); break; }
      if (prevOut && dist(prevOut, pIn) > COINCIDENT_MM) diag('error', 'UXML_CII_PORTS_APART', `${comp.type} ${comp.id} starts ${fmt(dist(prevOut, pIn))} mm from the point it connects to.`, { uxmlId: comp.id });
      prevOut = pOut;
      // Pipes are implicit and components are straight: any turn needs an elbow. The direction
      // is taken over the whole straight run so far, so rounding in short pieces does not add up.
      const runDir = runStart && dist(pIn, runStart) > COINCIDENT_MM ? unit(sub(pIn, runStart)) : null;
      if (runDir && dist(pIn, pOut) > COINCIDENT_MM && (offLine(pOut, runStart, runDir) > COINCIDENT_MM || dot(sub(pOut, pIn), runDir) <= 0)) {
        // A CII may turn without a bend (a sharp corner, an eccentric offset): read from a CII it is kept.
        if (fromCii(comp)) {
          sharpCorners.add(comp.id); runStart = pIn;
          // Pipes are implicit: the corner needs its own node, else the two spans become one straight one.
          if (!branch.lastNumbered || dist(branch.lastNumbered, pIn) > COINCIDENT_MM) push({ type: 'ATTA', endpoint: 0, numbered: true, pos: pIn, ...rowBase(comp, lastSection.od, lastSection.wall, processFields(comp)), ownValues: false });
        }
        else diag('error', 'UXML_CII_CORNER_WITHOUT_ELBOW', `${comp.type} ${comp.id} turns at ${posText(pIn)} with no elbow.`, { uxmlId: comp.id });
      }
      if (!runStart) runStart = pIn;
      const proc = processFields(comp);
      const density = proc.fluidDensity ?? branch.fluidDensity ?? lineProc?.fluidDensity;
      if (density < 0) diag('error', 'UXML_CII_FLUID_DENSITY_INVALID', `Fluid density is negative on ${comp.id}.`, { uxmlId: comp.id });
      if (previousSection && density !== branch.fluidDensity && branch.lastNumbered && dist(branch.lastNumbered, pIn) > COINCIDENT_MM) {
        // A density change needs an element boundary even when the pipes have the same section.
        push({ ...previousSection, type: 'ATTA', endpoint: 0, numbered: true, pos: pIn, ownValues: false });
      }
      branch.fluidDensity = density;
      let spanBefore = null; // the values of the element before this pipe
      if (!branch.rows.length && comp.type !== 'PIPE') {
        // A line that starts at a flange, valve, reducer or tee face (a nozzle): BRAN row first.
        lastSection = startSection;
        if (lastSection.od === null || lastSection.wall === null) diag('error', 'UXML_CII_BRANCH_SECTION_UNKNOWN', `Line start at ${comp.id}: no section is stated before the end (no pipe or reducer size).`, { uxmlId: comp.id });
        push({ type: 'BRAN', endpoint: 1, numbered: true, pos: pIn, rigid: '1', conn: 'CLOS', ...rowBase(comp, lastSection.od, lastSection.wall, proc) });
      }
      if (comp.type === 'PIPE') {
        const mat = materialNumber(proc.material) ?? (t(proc.material) ? null : statedMaterialNumber(comp));
        if (mat === null) {
          if (!unmappedMaterials.has(proc.material)) { unmappedMaterials.add(proc.material); diag('error', 'UXML_CII_MATERIAL_NOT_MAPPED', `Pipe ${comp.id}: material "${proc.material}" has no CAESAR II material number here (known: A106-B, A53-B, API 5L-B${fromCii(comp) ? ', or a stated CII-MATERIAL-NUMBER' : ''}).`, { uxmlId: comp.id }); }
        } else {
          if (!readFromCii && branch.materialNumber !== undefined && branch.materialNumber !== mat && !branch.materialChanged) {
            branch.materialChanged = true;
            diag('error', 'UXML_CII_MATERIAL_CHANGES_IN_BRANCH', `Pipe ${comp.id}: material "${proc.material}" differs from the earlier pipes of its branch; one branch carries one material.`, { uxmlId: comp.id });
          }
          if (branch.materialNumber === undefined) branch.materialNumber = mat;
        }
        if (readFromCii) {
          spanBefore = branch.span;
          branch.span = spanOf(comp, mat, proc);
          // Pipes are implicit: where the values change at a plain joint, the pipe before it needs its own end row.
          const changed = spanBefore && ['material', 'ca', 'insul'].some((k) => spanBefore[k] !== branch.span[k]);
          if (changed && dist(branch.lastNumbered, pIn) > COINCIDENT_MM) push({ type: 'ATTA', endpoint: 0, numbered: true, pos: pIn, span: spanBefore, ...rowBase(comp, lastSection.od, lastSection.wall, proc), ownValues: false });
        }
        lineProc = proc;
        if (!branch.proc) branch.proc = proc;
        else if (!branch.procVaries && (PROCESS_KEYS.some((k) => !(readFromCii && (k === 'ca' || k === 'insul')) && branch.proc[k] !== proc[k]) || !sameCases(branch.proc.temperatures, proc.temperatures) || !sameCases(branch.proc.pressures, proc.pressures))) {
          branch.procVaries = true;
          diag('warning', 'UXML_CII_PROCESS_VARIES', `Pipe ${comp.id} has process data different from the first pipe of its branch; the branch is written with the first pipe's values.`, { uxmlId: comp.id });
        }
      }

      if (comp.type === 'PIPE') {
        const sec = pipeSection(comp);
        if (sec.od === null) diag('error', 'UXML_CII_PIPE_OD_MISSING', `Pipe ${comp.id} has no catalogue ${fromCii(comp) ? 'or engineering ' : ''}OD.`, { uxmlId: comp.id });
        if (sec.wall === null) diag('error', 'UXML_CII_PIPE_WALL_MISSING', `Pipe ${comp.id} has no catalogue ${fromCii(comp) ? 'or engineering ' : ''}wall thickness.`, { uxmlId: comp.id });
        lastSection = sec;
        if (!firstPipe) firstPipe = comp;
        if (!branch.rows.length) {
          push({ type: 'BRAN', endpoint: 1, numbered: true, pos: pIn, rigid: '1', conn: 'CLOS', ...rowBase(comp, sec.od, sec.wall, proc) });
        }
        const base = rowBase(comp, sec.od, sec.wall, proc);
        const reversed = port.role === 'PIPE_END_2';
        const L = dist(pIn, pOut);
        const events = [...(supportsByPipe.get(comp.id) || []), ...(oletsByPipe.get(comp.id) || [])]
          .map((e) => ({ ...e, along: reversed ? L - e.station : e.station }))
          .sort((a, b) => a.along - b.along);
        // Bend zones: a point between an elbow's tangent point and its corner cannot be
        // written in order; one on the corner goes on the elbow's centre node.
        const tangentIn = pendingElbow && dist(pendingElbow.cp, pIn) <= COINCIDENT_MM ? pendingElbow.tangent : 0;
        pendingElbow = null;
        const corner = elbowAtCorner(pOut);
        let elbow = null;
        if (corner) {
          const bendDensity = processFields(corner).fluidDensity;
          if (!fromCii(corner) && bendDensity != null && density != null && bendDensity !== density) {
            diag('error', 'UXML_CII_BEND_FLUID_DENSITY_CONFLICT',
              `Elbow ${corner.id} shares a CII element with pipe ${comp.id}. Use one fluid density for that element.`, { uxmlId: corner.id });
          }
          const ep1 = anchorPoint(ix, corner.id, 'EP1'); const ep2 = anchorPoint(ix, corner.id, 'EP2'); const cp = anchorPoint(ix, corner.id, 'CP');
          if (!ep1 || !ep2 || !cp) diag('error', 'UXML_CII_ANCHOR_MISSING', `Elbow ${corner.id} lacks a point (EP1, EP2 or CP).`, { uxmlId: corner.id });
          else {
            // Order the tangent points along the walk direction.
            const [first, second] = dist(ep1, pIn) <= dist(ep2, pIn) ? [ep1, ep2] : [ep2, ep1];
            elbow = { comp: corner, first, second, cp, tangentAlong: L - dist(first, cp) };
            // CAESAR builds the bend from the radius: the tangent points must sit at R*tan(angle/2)
            // from the corner, on the incoming pipe and on the outgoing leg.
            const uIn = unit(sub(pOut, pIn)); const uOut = unit(sub(second, cp));
            const radius = num(attr(corner, 'BEND-RADIUS-MM'));
            const a = dist(first, cp); const b = dist(second, cp);
            const angle = uIn && uOut ? Math.acos(Math.min(1, Math.max(-1, dot(uIn, uOut)))) : null;
            const expect = radius !== null && angle !== null ? radius * Math.tan(angle / 2) : null;
            const tol = Math.max(ELBOW_TOL_MM, (radius ?? 0) * 0.002);
            const deg = angle !== null ? angle * 180 / Math.PI : null;
            if (deg === null || deg > MAX_BEND_DEG || a > L - tangentIn + tol) {
              diag('error', 'UXML_CII_ELBOW_GEOMETRY', `Elbow ${corner.id}: its incoming tangent (${fmt(a)} mm${tangentIn ? ` plus the previous elbow's ${fmt(tangentIn)} mm` : ''}) is longer than pipe ${comp.id} (${fmt(L)} mm), or it turns ${deg === null ? '?' : fmt(deg)} degrees (at most ${MAX_BEND_DEG}).`, { uxmlId: corner.id });
            } else if (!uIn || offLine(first, pIn, uIn) > COINCIDENT_MM || Math.abs(a - b) > tol || (expect !== null && Math.abs(a - expect) > tol)) {
              diag('error', 'UXML_CII_ELBOW_GEOMETRY', `Elbow ${corner.id}: tangent points ${fmt(a)} / ${fmt(b)} mm from the corner do not match radius ${radius ?? '?'} mm${expect !== null ? ` (expected ${fmt(expect)})` : ''}, or EP1 is off the pipe.`, { uxmlId: corner.id });
            }
          }
        }
        const atCorner = [];
        // An olet on the start of a pipe ends the element before it. (A support there goes on the row that is there.)
        const endsBefore = (e) => (spanBefore && e.along <= COINCIDENT_MM ? { span: spanBefore } : {});
        for (const e of events) {
          const id = e.kind === 'SUPPORT' ? e.support.componentId : e.comp.id;
          const inBendIn = e.along > COINCIDENT_MM && e.along < tangentIn - COINCIDENT_MM;
          const inBendOut = elbow && e.along > elbow.tangentAlong + COINCIDENT_MM && e.along < L - COINCIDENT_MM;
          if (inBendIn || inBendOut) {
            placed.add(id);
            diag('error', 'UXML_CII_POINT_IN_BEND', `${e.kind === 'SUPPORT' ? 'Support' : 'Olet'} ${id} sits between an elbow's tangent point and its corner on ${comp.id}; move it to the tangent, the corner or the straight pipe.`, { uxmlId: id });
            continue;
          }
          if (elbow && e.along >= L - COINCIDENT_MM) {
            if (e.kind === 'SUPPORT') { atCorner.push(e); continue; }
            placed.add(id);
            diag('error', 'UXML_CII_POINT_IN_BEND', `Olet ${id} sits on the corner of elbow ${elbow.comp.id}.`, { uxmlId: id });
            continue;
          }
          if (e.kind === 'SUPPORT') {
            // A support on a point already written (an open end, a branch start, an elbow
            // centre) goes on that node: a coincident duplicate node can lose its restraint.
            const host = branch.lastNumberedRow && dist(branch.lastNumberedRow.pos, e.point) <= COINCIDENT_MM ? branch.lastNumberedRow : null;
            placeSupport(branch, e, host, base);
          } else {
            const c = e.centre;
            placed.add(e.comp.id);
            push({ type: 'OLET', endpoint: 1, numbered: false, pos: c, ...rowBase(e.comp, sec.od, sec.wall, proc) });
            push({ type: 'OLET', endpoint: 3, numbered: false, pos: e.branchPoint, ...rowBase(e.comp, sec.od, sec.wall, proc) });
            const centre = push({ type: 'OLET', endpoint: 0, numbered: true, ...takeEnd(c), pos: c, sifText: sifText(e.comp), ...endsBefore(e), ...rowBase(e.comp, sec.od, sec.wall, proc) });
            push({ type: 'OLET', endpoint: 2, numbered: false, pos: c, ...rowBase(e.comp, sec.od, sec.wall, proc) });
            trace.push({ uxmlId: e.comp.id, uxmlType: 'OLET', psiType: 'OLET', node: centre.number, position: posText(c), note: `weight not carried; header ${comp.id} at ${fmt(e.station)} mm` });
            outletCentres.set(e.comp.id, centre);
            queue.push({ port: e.outPort?.connectsTo, centre, via: e.comp.id, branchPoint: e.branchPoint, parent: { proc, materialNumber: branch.materialNumber, ref: comp.pipelineRef } });
          }
        }
        if (corner) {
          visited.add(corner.id); placed.add(corner.id);
        }
        if (elbow) {
          const radius = num(attr(corner, 'BEND-RADIUS-MM'));
          if (radius === null) diag('error', 'UXML_CII_ELBOW_RADIUS_MISSING', `Elbow ${corner.id} has no BEND-RADIUS-MM.`, { uxmlId: corner.id });
          push({ type: 'ELBO', endpoint: 1, numbered: false, pos: elbow.first, bendRadius: radius, bendType: 0, ...rowBase(corner, sec.od, sec.wall, proc) });
          const mid = push({ type: 'ELBO', endpoint: 0, numbered: true, pos: elbow.cp, bendRadius: radius, bendType: 1, ...rowBase(corner, sec.od, sec.wall, proc) });
          push({ type: 'ELBO', endpoint: 2, numbered: false, pos: elbow.second, bendRadius: radius, bendType: 0, ...rowBase(corner, sec.od, sec.wall, proc) });
          trace.push({ uxmlId: corner.id, uxmlType: 'ELBOW', psiType: 'ELBO', node: mid.number, position: posText(elbow.cp), note: `radius ${radius ?? '?'} mm` });
          for (const e of atCorner) placeSupport(branch, e, mid, base);
          pendingElbow = { cp: elbow.cp, tangent: dist(elbow.cp, elbow.second) };
          runStart = elbow.cp; // the next leg is checked against EP2 (below) and then as its own run
        }
        if (elbow && !isOpenEnd(exitPort)) {
          const nextPort = ix.ports.get(exitPort.connectsTo);
          const next = ix.components.get(nextPort?.componentId);
          const b = next?.type === 'PIPE' ? portPoint(ix, runExit(next, nextPort.role)) : null;
          const uOut = b ? unit(sub(b, elbow.cp)) : null;
          if (uOut && offLine(elbow.second, elbow.cp, uOut) > COINCIDENT_MM) diag('error', 'UXML_CII_ELBOW_GEOMETRY', `Elbow ${corner.id}: EP2 is off the outgoing pipe ${next.id}.`, { uxmlId: corner.id });
          else if (b && dist(elbow.second, elbow.cp) > dist(b, elbow.cp) + ELBOW_TOL_MM) diag(readFromCii && fromCii(corner) ? 'warning' : 'error', 'UXML_CII_ELBOW_GEOMETRY', `Elbow ${corner.id}: its outgoing tangent is longer than pipe ${next.id}.`, { uxmlId: corner.id });
        }
        if (!corner && !isOpenEnd(exitPort)) {
          // Keep an explicit node when a source SIF sits on a joint. Keep other source stations when selected.
          const nextPort = ix.ports.get(exitPort.connectsTo);
          const next = ix.components.get(nextPort?.componentId);
          const inlineSif = readFromCii && (hasInlineSif(ix.anchors.get(exitPort.anchorId)) || hasInlineSif(ix.anchors.get(nextPort?.anchorId)));
          if ((inlineSif || (options.keepCiiStations === true && readFromCii && fromCii(comp) && next?.type === 'PIPE' && fromCii(next))) && dist(branch.lastNumbered, pOut) > COINCIDENT_MM) {
            push({ type: 'ATTA', endpoint: 0, numbered: true, pos: pOut, ...base });
          }
          if (next?.type === 'PIPE') {
            const ns = pipeSection(next);
            if (ns.od !== sec.od || ns.wall !== sec.wall) {
              const explicit = readFromCii && fromCii(next) && fromCii(comp);
              if (explicit && dist(branch.lastNumbered, pOut) > COINCIDENT_MM) {
                push({ type: 'ATTA', endpoint: 0, numbered: true, pos: pOut, ...base });
              }
              // The neutral writer reads OD and wall from the start node.
              if (explicit) Object.assign(branch.lastNumberedRow, { od: ns.od, wall: ns.wall });
              diag(explicit ? 'warning' : 'error', 'UXML_CII_SECTION_CHANGE_AT_PIPE_JOINT', `Pipes ${comp.id} and ${next.id} differ in OD or wall with no reducer or component between them.`, { uxmlId: comp.id });
            }
          }
        }
        trace.push({ uxmlId: comp.id, uxmlType: 'PIPE', psiType: '(implicit)', node: '', position: `${posText(pIn)} -> ${posText(pOut)}`, note: `OD ${sec.od ?? '?'} wall ${sec.wall ?? '?'}` });
      } else if (comp.type === 'TEE') {
        pendingElbow = null;
        const cp = anchorPoint(ix, comp.id, 'CP'); const bpPort = ix.portsByComp.get(comp.id)?.TEE_BRANCH_OUT;
        const bp = portPoint(ix, bpPort) || anchorPoint(ix, comp.id, 'BP');
        if (!cp || !bp) { diag('error', 'UXML_CII_TEE_ANCHORS_MISSING', `Tee ${comp.id} has no CP or BP.`, { uxmlId: comp.id }); break; }
        const w = weightOf(comp);
        if (w) diag('warning', 'UXML_CII_WEIGHT_NOT_CARRIED', `Tee ${comp.id}: weight ${fmt(w)} kg is not carried (XML->CII(2019) weighs rigid elements only).`, { uxmlId: comp.id });
        push({ type: 'TEE', endpoint: 1, numbered: false, pos: pIn, ...rowBase(comp, lastSection.od, lastSection.wall, proc) });
        push({ type: 'TEE', endpoint: 3, numbered: false, pos: bp, ...rowBase(comp, lastSection.od, lastSection.wall, proc) });
        const reserved = teeCentre.get(comp.id);
        // XML->CII(2019) sets the weight of a TEE row to 0 but keeps an OLET row's, and writes the same SIF record
        // for both: a centre that carries a rigid's end is written as OLET.
        const held = takeEnd(cp, reserved?.number);
        const centre = push({ type: held.rigid === '2' ? 'OLET' : 'TEE', endpoint: 0, numbered: true, pos: cp, sifText: sifText(comp), ...held, ...rowBase(comp, lastSection.od, lastSection.wall, proc) });
        teeCentre.set(comp.id, centre);
        push({ type: 'TEE', endpoint: 2, numbered: false, pos: pOut, ...rowBase(comp, lastSection.od, lastSection.wall, proc) });
        trace.push({ uxmlId: comp.id, uxmlType: 'TEE', psiType: centre.type, node: centre.number, position: posText(cp), note: `bore ${comp.bore}/${comp.branchBore ?? '?'}` });
        // The branch size as the editor exports it; else an equal tee (branch bore stated equal to the run).
        const stated = known(teeBranch(comp));
        const equalTee = num(comp.branchBore) !== null && num(comp.branchBore) === num(comp.bore);
        const inheritSection = stated ? { ...stated } : (equalTee ? { ...lastSection } : null);
        if (!branchWalked.has(comp.id)) queue.push({ port: bpPort?.connectsTo, centre, via: comp.id, branchPoint: bp, inheritSection, parent: { proc: lineProc || proc, materialNumber: branch.materialNumber, ref: firstPipe?.pipelineRef ?? comp.pipelineRef } });
      } else {
        pendingElbow = null;
        const code = TWO_END_TYPES[comp.type];
        const w = weightOf(comp);
        let odIn = lastSection.od; let wallIn = lastSection.wall;
        let odOut = odIn; let wallOut = wallIn;
        let ownWallIn = null;
        let alpha = null; let alphaFrom = 'from ODs and length';
        if (comp.type === 'REDUCER') {
          // Ends as exported (EP1 large, EP2 small), checked against the line on each side.
          const ends = reducerEnds(comp);
          const enteredLarge = port.role === 'REDUCER_END_1';
          const statedIn = enteredLarge ? ends.large : ends.small;
          const statedOut = enteredLarge ? ends.small : ends.large;
          const after = isOpenEnd(exitPort) ? null : sectionFrom(exitPort.connectsTo);
          if (odIn === null) { odIn = statedIn.od; wallIn = statedIn.wall; }
          else if (statedIn.od !== null && Math.abs(statedIn.od - odIn) > COINCIDENT_MM) diag('error', 'UXML_CII_REDUCER_SECTION_MISMATCH', `Reducer ${comp.id}: it states ${fmt(statedIn.od)} mm at the end it is entered by, but the line there is ${fmt(odIn)} mm.`, { uxmlId: comp.id });
          odOut = statedOut.od ?? after?.od ?? null; wallOut = statedOut.wall ?? after?.wall ?? null;
          if (statedOut.od !== null && after && Math.abs(after.od - statedOut.od) > COINCIDENT_MM) diag('error', 'UXML_CII_REDUCER_SECTION_MISMATCH', `Reducer ${comp.id}: it states ${fmt(statedOut.od)} mm at its outlet, but the line after it is ${fmt(after.od)} mm.`, { uxmlId: comp.id });
          if (fromCii(comp)) {
            // Its own wall on its first row; after it the line's wall, which the next element needs.
            ownWallIn = statedIn.wall;
            if (after && wallOut !== null && Math.abs(after.wall - wallOut) > 0.05) {
              diag('warning', 'UXML_CII_REDUCER_WALL_REPLACED', `Reducer ${comp.id}: its second wall ${fmt(wallOut)} mm is written as ${fmt(after.wall)} mm, the wall of the line after it.`, { uxmlId: comp.id });
              wallOut = after.wall;
            }
          }
          const L = dist(pIn, pOut);
          if (odIn === null || odOut === null || L <= 0) diag('error', 'UXML_CII_REDUCER_SIZES_MISSING', `Reducer ${comp.id}: OD on one side or its length is unknown.`, { uxmlId: comp.id });
          else {
            const stated = fromCii(comp) ? num(attr(comp, 'CII-REDUCER-ALPHA')) : null;
            if (stated > 0) alphaFrom = 'as the CII states';
            alpha = stated > 0 ? stated : Math.atan(Math.abs(odIn - odOut) / 2 / L) * 180 / Math.PI;
          }
          lastSection = { od: odOut, wall: wallOut };
        } else if (w === null) {
          diag('error', 'UXML_CII_RIGID_WEIGHT_MISSING', `${comp.type} ${comp.id} has no weight; a rigid element is not written with 0.`, { uxmlId: comp.id });
        } else if (w === 0 && comp.type !== 'GASKET' && fromCii(comp)) {
          zeroStated.add(comp.id);
        } else if (w === 0 && comp.type !== 'GASKET') {
          diag('error', 'UXML_CII_RIGID_WEIGHT_ZERO', `${comp.type} ${comp.id} has weight 0; a rigid element is not written with 0.`, { uxmlId: comp.id });
        }
        const isCii = fromCii(comp);
        if (isCii) {
          if (comp.type !== 'REDUCER' && num(attr(comp, 'CII-RIGID-TYPE')) > 0) typesLost.push(comp.id);
          branch.components.push({ id: comp.id, proc });
        }
        const psiWeight = w !== null && fromCii(comp) && !options.useSourceMassKg?.(comp,w) ? w * G / ENGINE_WEIGHT_SCALE : w;
        const startNumbered = !branch.lastNumbered || dist(branch.lastNumbered, pIn) > COINCIDENT_MM;
        const rowBefore = branch.lastNumberedRow;
        // XML->CII(2019) treats an element as RIGID when its end row has Rigid=2 and
        // takes the RIGID weight from that end row; reducers are not rigid (Rigid=1, as PSI).
        const rigidEnd = comp.type === 'REDUCER' ? '1' : '2';
        // A rigid read from a CII keeps its own size (a small valve on a larger line): the element takes
        // its OD from its first row; the row after it stays on the line's section.
        const own = comp.type !== 'REDUCER' && isCii && geom(comp, 'odMm') !== null ? { od: geom(comp, 'odMm'), wall: geom(comp, 'wallThicknessMm') ?? wallIn } : { od: odIn, wall: ownWallIn ?? wallIn };
        const r1 = push({ type: code, endpoint: 1, numbered: startNumbered, pos: pIn, alpha, ...rowBase(comp, own.od, own.wall, proc) });
        // When the first row shares the node before it, that node starts this element: it carries the size.
        if (!startNumbered && rowBefore && (own.od !== odIn || (isCii && own.wall !== wallIn))) { rowBefore.od = own.od; rowBefore.wall = own.wall; }
        if (readFromCii) {
          const stated = statedMaterialNumber(comp);
          if (isCii && stated === null) noMaterial.push(comp.id);
          branch.span = spanOf(comp, stated ?? branch.span?.material, proc);
        }
        const r2 = push({ type: code, endOf: comp.id, rigidFromCii: isCii && rigidEnd === '2', endpoint: 2, numbered: true, pos: pOut, rigid: rigidEnd, weight: rigidEnd === '2' ? (psiWeight ?? 0) : 0, alpha, ...rowBase(comp, odOut, wallOut, proc) });
        if (comp.type === 'REDUCER') {
          const start = r1.numbered ? r1 : rowBefore;
          if (start) r2.ciiReducerStart = start;
          else diag('error', 'UXML_CII_REDUCER_SPAN_NOT_PLACED', `Reducer ${comp.id}: its inlet node is missing.`);
        }
        for (const e of supportsAtFace.get(comp.id) || []) {
          const host = dist(e.point, pOut) <= COINCIDENT_MM ? r2 : (r1.numbered ? r1 : rowBefore);
          placeSupport(branch, e, host, rowBase(comp, odIn, wallIn, proc));
        }
        trace.push({ uxmlId: comp.id, uxmlType: comp.type, psiType: code, node: [r1.number ?? -1, r2.number].join('/'), position: `${posText(pIn)} -> ${posText(pOut)}`, note: `${rigidEnd === '2' ? `rigid, weight ${w ?? '?'} kg` : 'not rigid'}${alpha !== null ? `, alpha ${fmt(alpha)} deg (${alphaFrom})` : ''}` });
      }
      previousSection = rowBase(comp, lastSection.od, lastSection.wall, proc);
      if (isOpenEnd(exitPort)) {
        const last = branch.rows[branch.rows.length - 1];
        if (!last || dist(last.pos, pOut) > COINCIDENT_MM || !last.numbered) {
          push({ type: 'BRAN', endpoint: 2, numbered: true, pos: pOut, conn: 'BRAN', ...rowBase(comp, lastSection.od, lastSection.wall, proc) });
        }
        break;
      }
      current = exitPort.connectsTo;
    }
    // Read from a CII, a branch without a pipe has the values of its own first component.
    if (!branch.proc && branch.components.length) branch.proc = branch.components[0].proc;
    if (branch.materialNumber === undefined) branch.materialNumber = branch.span?.material;
    if (!branch.proc && startRow?.parentProc) {
      // A tee/olet stub with no pipe (a flanged vent or instrument connection): header values.
      branch.proc = startRow.parentProc;
      if (branch.materialNumber === undefined) branch.materialNumber = startRow.parentMaterial;
      diag('warning', 'UXML_CII_BRANCH_VALUES_FROM_HEADER', `Branch out of ${startLabel} has no pipe; it is written with the header's process data and material.`, { uxmlId: startLabel });
    }
    const proc = branch.proc || processFields(firstPipe);
    branch.proc = proc;
    // Temperature and pressure are still written per branch.
    const other = branch.components.filter((c) => !sameCases(c.proc.temperatures, proc.temperatures) || !sameCases(c.proc.pressures, proc.pressures)).map((c) => c.id);
    if (other.length) diag('warning', 'UXML_CII_PROCESS_VARIES', `${other.length} rigid(s) or reducer(s) have temperatures or pressures different from their branch; written with the branch's values: ${other.slice(0, 5).join(', ')}${other.length > 5 ? ', ...' : ''}.`);
    branch.name = `/${t(firstPipe?.pipelineRef ?? startRow?.parentRef) || 'UXML'}/B${branches.length + 1}`;
    if (branch.rows.length < 2) diag('error', 'UXML_CII_BRANCH_TOO_SHORT', `Branch ${branch.name} has fewer than two points and is not written correctly.`);
    branches.push(branch);
    return branch;
  }

  // Start on the largest-bore open end that is not on a tee/olet branch line, in document order.
  // Any run component's open port can start a line (a flanged nozzle end included).
  const openStarts = [];
  for (const c of doc.components || []) {
    for (const role of runPortsOf(c) || []) {
      const port = ix.portsByComp.get(c.id)?.[role];
      if (port && isOpenEnd(port)) openStarts.push({ comp: c, port });
    }
  }
  openStarts.sort((a, b) => (num(b.comp.bore) ?? 0) - (num(a.comp.bore) ?? 0));
  const startFrom = (port) => walk(port.id, null, null);
  // A loop can put every open end on a branch line; then the largest bore still starts (and the loop is named).
  const mainStart = openStarts.find((s) => !branchSide.has(s.comp.id)) || openStarts[0];
  if (!mainStart) diag('error', 'UXML_CII_NO_OPEN_END', 'No open end to start the route from.');
  else startFrom(mainStart.port);
  function runJob(job) {
    if (branchWalked.has(job.via)) return; // walked from its far end (a loop)
    if (!job.port || job.port === 'ENDPOINT') { diag('error', 'UXML_CII_BRANCH_NOT_CONNECTED', `Branch out of ${job.via} is not connected to a pipe.`, { uxmlId: job.via }); return; }
    const c = job.centre;
    walk(job.port, { type: 'BRAN', endpoint: 1, numbered: true, number: c.number, pos: c.pos, rigid: '1', conn: '', od: null, wall: null, refNo: job.via, inheritSection: job.inheritSection || null,
      parentProc: job.parent?.proc || null, parentMaterial: job.parent?.materialNumber, parentRef: job.parent?.ref }, job.branchPoint);
  }
  while (queue.length) runJob(queue.shift());
  // Islands: route pieces not reached from the main start, each started on a run end when it has one.
  // A CII may hold several pieces; read from a CII an island is written and named, not blocked.
  const islandStarts = readFromCii ? [...openStarts.filter((s) => !branchSide.has(s.comp.id)), ...openStarts.filter((s) => branchSide.has(s.comp.id))] : openStarts;
  for (const s of islandStarts) {
    if (visited.has(s.comp.id)) continue;
    if (!fromCii(s.comp)) diag('error', 'UXML_CII_ISLAND', `${s.comp.type} ${s.comp.id} is not connected to the main route.`, { uxmlId: s.comp.id });
    startFrom(s.port);
    while (readFromCii && queue.length) runJob(queue.shift());
  }
  if (readFromCii) {
    const pieces = countPieces();
    if (pieces > 1) diag('warning', 'UXML_CII_PIECES_FROM_CII', `The model read from a CII has ${pieces} unconnected pieces; each is written as its own branches.`);
  }
  // CA and insulation: XML->CII(2019) takes an element's values from its end row, so a
  // component row without them takes the adjoining pipe's (named in one warning).
  // The span that ends at a component's first end is pipe, so that row carries the line's values;
  // the component's own go on its end row. Tee and olet rows end pipe spans too.
  const valuesFromPipe = new Set();
  const valuesNotCarried = new Set();
  for (const b of branches) {
    let line = { ca: b.proc.ca, insul: b.proc.insul };
    for (const r of b.rows) {
      if (r.span) { r.ca = r.span.ca; r.insul = r.span.insul; }
      const firstEnd = !r.span && r.ownValues && r.endpoint === 1 && ['FLAN', 'GASK', 'VALV', 'REDU', 'RIGID'].includes(r.type);
      const lineRow = !r.span && (r.type === 'TEE' || r.type === 'OLET');
      if (firstEnd || lineRow) {
        if (lineRow && ((r.ca !== null && r.ca !== undefined && r.ca !== line.ca) || (r.insul !== null && r.insul !== undefined && r.insul !== line.insul))) valuesNotCarried.add(r.refNo);
        r.ca = line.ca; r.insul = line.insul;
        continue;
      }
      for (const k of ['ca', 'insul']) {
        if (r[k] === null || r[k] === undefined) {
          r[k] = line[k];
          if ((r.span || (r.ownValues && r.type !== 'BRAN')) && line[k] !== null && line[k] !== undefined) valuesFromPipe.add(r.span ? r.span.id : r.refNo);
        }
      }
      if (!r.ownValues || r.span) line = { ca: r.ca ?? line.ca, insul: r.insul ?? line.insul };
    }
  }
  const shortLost = settleShortSpans();
  for (const id of shortLost) zeroStated.delete(id);
  if (loopsClosed.size) diag('warning', 'UXML_CII_LOOPS_FROM_CII', `${loopsClosed.size} closed loop(s) or tee(s) met from the branch side, read from a CII, are written by ending the branch on the node already there: ${[...loopsClosed].slice(0, 5).join(', ')}${loopsClosed.size > 5 ? ', ...' : ''}.`);
  for (const [id, row] of teeCentre) if (row.reserved) diag('error', 'UXML_CII_TEE_RUN_NOT_WALKED', `Tee ${id} was reached from its branch side but its run was never walked.`, { uxmlId: id });
  if (sharpCorners.size) diag('warning', 'UXML_CII_CORNER_FROM_CII', `${sharpCorners.size} component(s) read from a CII turn without an elbow (a sharp corner or an offset, as the CII states it): ${[...sharpCorners].slice(0, 5).join(', ')}${sharpCorners.size > 5 ? ', ...' : ''}.`);
  if (zeroStated.size) diag('warning', 'UXML_CII_RIGID_WEIGHT_ZERO_STATED', `${zeroStated.size} rigid element(s) read from a CII state weight 0 and are written with 0: ${[...zeroStated].slice(0, 5).join(', ')}${zeroStated.size > 5 ? ', ...' : ''}.`);
  if (noMaterial.length) diag('warning', 'UXML_CII_COMPONENT_MATERIAL_FROM_LINE', `${noMaterial.length} rigid(s) or reducer(s) read from a CII state material 0; written with the line's material: ${noMaterial.slice(0, 5).join(', ')}${noMaterial.length > 5 ? ', ...' : ''}.`);
  if (sifLost.length) diag('warning', 'UXML_CII_SIF_TYPE_NOT_WRITTEN', `${sifLost.length} tee(s) or olet(s) read from a CII have a SIF type XML->CII(2019) cannot write; written as type 0: ${sifLost.slice(0, 5).join(', ')}${sifLost.length > 5 ? ', ...' : ''}.`);
  if (typesLost.length) diag('warning', 'UXML_CII_RIGID_TYPE_NOT_WRITTEN', `${typesLost.length} rigid(s) read from a CII state a type (valve, flange); XML->CII(2019) writes every rigid without one: ${typesLost.slice(0, 5).join(', ')}${typesLost.length > 5 ? ', ...' : ''}.`);
  if (valuesNotCarried.size) diag('warning', 'UXML_CII_COMPONENT_VALUES_NOT_CARRIED', `Tee/olet corrosion allowance or insulation differs from the line and is not carried (the line's is written): ${[...valuesNotCarried].slice(0, 5).join(', ')}${valuesNotCarried.size > 5 ? ', ...' : ''}.`);
  if (valuesFromPipe.size) diag('warning', 'UXML_CII_COMPONENT_VALUES_FROM_PIPE', `${valuesFromPipe.size} component(s) state no corrosion allowance or insulation; written with the values of the element next to them: ${[...valuesFromPipe].slice(0, 5).join(', ')}${valuesFromPipe.size > 5 ? ', ...' : ''}.`);
  // XML->CII(2019) gives each element one restraint block: a restraint on a line's first node
  // is lost when the next node is restrained too. A free node between them keeps both.
  const rows = branches.flatMap((b) => b.rows);
  const numberedRows = rows.filter((r) => r.numbered);
  if (readFromCii) {
    projectInlineSifs(doc.anchors ?? [], numberedRows, pointOf, nodeInCii, dist, COINCIDENT_MM, diag);
  }
  for (const row of rows) {
    if (!row.ciiReducerStart) continue;
    const inlet = nodeInCii(row.ciiReducerStart.number);
    if (row.numbered && inlet !== row.number) row.ciiReducerFrom = inlet;
    else diag('error', 'UXML_CII_REDUCER_SPAN_NOT_PLACED', `Reducer ${row.refNo}: its span would be merged by the CII writer.`, { uxmlId: row.refNo });
  }
  const usedNumbers = new Set(numberedRows.map((r) => r.number));
  // By number, not by row: a tee's restraint can sit on the first row of its branch line.
  const restrained = new Set(numberedRows.filter((r) => r.restraints?.length).map((r) => r.number));
  for (const b of branches) {
    const first = b.rows.find((r) => r.numbered);
    if (!first || b.rows[0].conn !== 'CLOS' || !restrained.has(first.number)) continue;
    // The engine merges nodes within ENGINE_CONTRACT_MM, so the first element ends at the first
    // numbered node beyond that distance.
    const start = b.rows.indexOf(first);
    const merged = b.rows.slice(start + 1).filter((r) => r.numbered && dist(r.pos, first.pos) <= threshold);
    const nextNumbered = b.rows.slice(start + 1).find((r) => r.numbered && dist(r.pos, first.pos) > threshold);
    if (!(nextNumbered && restrained.has(nextNumbered.number)) && !merged.some((r) => restrained.has(r.number))) continue;
    const at = b.rows.findIndex((r, i) => i > start && dist(r.pos, first.pos) > COINCIDENT_MM);
    const nextPoint = at > 0 ? b.rows[at] : null;
    // The free node must sit on straight pipe: nothing but the start before it, and the next
    // point is where a pipe span ends (a support, a branch end, or a component's first end).
    const straight = nextPoint && b.rows.slice(start + 1, at).every((r) => r.type === 'ATTA')
      && (nextPoint.type === 'ATTA' || nextPoint.type === 'BRAN' || nextPoint.endpoint === 1);
    if (merged.length || !straight || dist(nextPoint.pos, first.pos) <= 2 * ENGINE_CONTRACT_MM) {
      diag('error', 'UXML_CII_START_RESTRAINT_CONFLICT', `Branch ${b.name}: the restraint on start node ${first.number} would be lost (the next restrained node shares its element, and no straight pipe of more than ${2 * ENGINE_CONTRACT_MM} mm lies between them for a free node).`);
      continue;
    }
    const half = first.number + Math.floor(nodeStep / 2);
    const number = nodeStep >= 2 && !usedNumbers.has(half) ? half : takeNode();
    usedNumbers.add(number);
    const pos = lerp(first.pos, nextPoint.pos, 0.5);
    const ended = nextNumbered?.span ? nextNumbered : first; // the values of the pipe the free node divides
    b.rows.splice(at, 0, { type: 'ATTA', endpoint: 0, numbered: true, number, pos, od: first.od, wall: first.wall, ca: ended.ca, insul: ended.insul, materialCode: ended.materialCode, fluidDensity: ended.fluidDensity, refNo: '' });
    trace.push({ uxmlId: '', uxmlType: '(free node)', psiType: 'ATTA', node: number, position: posText(pos), note: `keeps the restraint on start node ${first.number} (one restraint block per element)` });
  }
  // XML->CII(2019) writes a node's restraints on the first element that ends there (on a line's first node: the one that
  // leaves it), and a guide or limit stop takes its direction from that element.
  const elementAt = (number) => {
    let leaves = null;
    for (const b of branches) {
      const nodes = b.rows.filter((r) => r.numbered);
      for (let i = 1; i < nodes.length; i += 1) {
        if (nodes[i].number === number) return unit(sub(nodes[i].pos, nodes[i - 1].pos));
        if (nodes[i - 1].number === number) leaves ??= unit(sub(nodes[i].pos, nodes[i - 1].pos));
      }
    }
    return leaves;
  };
  const turned = [...new Set(aimed.filter(({ axis, row }) => {
    const along = elementAt(nodeInCii(row.number));
    return along && Math.abs(dot(along, axis)) < IN_LINE_COS;
  }).map((x) => x.id))];
  if (turned.length) diag('warning', 'UXML_CII_GUIDE_ON_OTHER_ELEMENT', `${turned.length} guide(s) or limit stop(s) follow another element in the CII than in the UXML, so they act in another direction: XML->CII(2019) writes them on the element that ends at their node. Correct them in the CII: ${turned.slice(0, 5).join(', ')}${turned.length > 5 ? ', ...' : ''}.`);
  if (readFromCii) {
    // Nodes without a component of their own (a line's end, a corner, a change of values) are named in the trace too.
    const named = new Set(trace.flatMap((row) => String(row.node).split('/')));
    for (const r of branches.flatMap((b) => b.rows)) {
      if (!r.numbered || joinedNode.has(r.number) || named.has(String(r.number))) continue;
      named.add(String(r.number));
      trace.push({ uxmlId: '', uxmlType: '(node)', psiType: r.type, node: r.number, position: posText(r.pos), note: 'a line end, a corner or a change of values' });
    }
  }
  for (const c of doc.components || []) {
    if (!placed.has(c.id)) diag('error', 'UXML_CII_COMPONENT_NOT_PLACED', `${c.type} ${c.id} is not on the walked route and is not written.`, { uxmlId: c.id });
  }
  // Backstop: no row is written without a section.
  const unsized = new Set(branches.flatMap((b) => b.rows).filter((r) => r.od === null || r.od === undefined || r.wall === null || r.wall === undefined).map((r) => r.refNo));
  for (const id of unsized) diag('error', 'UXML_CII_ROW_SECTION_MISSING', `${id}: a row has no OD or wall.`, { uxmlId: id });
  // Cases 2-9 that are stated but are not numbers (T1 and P1 are named below).
  const unreadable = [];
  for (const c of pipes) for (const key of ['TEMPERATURE', 'PRESSURE']) for (const i of CASES.slice(1)) { const v = t(attr(c, `${key}-${i}`)); if (v !== '' && num(v) === null) unreadable.push(`${c.id} ${key}-${i} "${v}"`); }
  if (unreadable.length) diag('warning', 'UXML_CII_PROCESS_VALUE_UNREADABLE', `${unreadable.length} temperature(s) or pressure(s) are not numbers and are written as not set: ${unreadable.slice(0, 5).join(', ')}${unreadable.length > 5 ? ', ...' : ''}.`);
  // Process data and material per branch.
  const insulationReplaced = [];
  for (const b of branches) {
    const p = b.proc;
    const missing = [['TEMPERATURE-1', p.t1], ['PRESSURE-1', p.p1], ['CORROSION-ALLOWANCE', p.ca], ['INSULATION-THICKNESS', p.insul], ['FLUID-DENSITY-KG-M3', p.fluidDensity]]
      .filter(([, v]) => v === null || v === undefined).map(([k]) => k);
    if (missing.length) diag('warning', 'UXML_CII_PROCESS_VALUE_MISSING', `Branch ${b.name}: ${missing.join(', ')} not in the UXML; written as not set (temperature) or 0.`);
    if (b.materialNumber === undefined && !unmappedMaterials.size) diag('error', 'UXML_CII_MATERIAL_NOT_MAPPED', `Branch ${b.name}: no pipe states a material.`);
    if ((p.insul ?? 0) > 0) {
      const engine = p.insul >= ENGINE_INSULATION_MIN_MM ? ENGINE_INSULATION_DENSITY : 0;
      if (p.insulDensity !== engine) insulationReplaced.push(`${b.name} ${p.insulDensity ?? '?'} -> ${engine}`);
    }
  }
  if (branches.some((b) => b.materialNumber === 1)) diag('warning', 'UXML_CII_MATERIAL_GENERIC', 'Carbon steel is written as CAESAR II material 1 (generic low-carbon steel); allowables are not carried.');
  if (insulationReplaced.length) diag('warning', 'UXML_CII_INSULATION_DENSITY_REPLACED', `XML->CII(2019) writes its own insulation density (kg/m3): ${insulationReplaced.join('; ')}.`);

  const releaseBlocked = diagnostics.some((d) => d.severity === 'error');
  const retainIds = options.keepCiiStations === true && options.keepStationIdentity === true &&
    doc.components.some(fromCii) && doc.anchors.some(a=>a.meta?.ciiStationId);
  if(retainIds)keepStationIdentity(doc,branches,trace,diag);
  const xmlText = writePsi(branches, { ...options, retainIds, retainShort, pressureFactor: pressureFactor ?? 1 });
  const numbered = branches.flatMap((b) => b.rows).filter((r) => r.numbered).length;
  return {
    schema: UXML_TO_PSI_SCHEMA,
    xmlText,
    loopVectors: options.keepLoopVectors ? loopVectors(doc,branches) : [],
    trace,
    diagnostics,
    releaseBlocked,
    summary: {
      components: (doc.components || []).length,
      placedComponents: placed.size,
      branches: branches.length,
      rows: branches.reduce((n, b) => n + b.rows.length, 0),
      numberedRows: numbered,
      restraints: branches.flatMap((b) => b.rows).reduce((n, r) => n + (r.restraints?.length || 0), 0),
      errors: diagnostics.filter((d) => d.severity === 'error').length,
      warnings: diagnostics.filter((d) => d.severity === 'warning').length,
    },
  };
}

/**
 * Restraint kind + direction -> PSI restraint type. Only the combinations below are
 * written; anything else blocks. UXML Z is up (CAESAR +Y).
 *   REST: GLOBAL Z (or none), one-way -> +Y (CAESAR up), two-way -> Z (a bare axis is read in the
 *   AVEVA frame, Z up, so the CII gets Y).
 *   GUIDE: PIPE LATERAL (or none) -> GUI.  LINESTOP: PIPE AXIAL (or none) -> LIM.
 *   ANCHOR: any -> ANC.
 *   RESTRAINT (read from a CII): GLOBAL X/Y/Z two-way -> the bare letter; one-way X+, X-, ... (the sign after
 *   the letter, as the editor has it) -> the signed CAESAR axis (X+ -> +X, UXML Y+ -> -Z, UXML Z- -> -Y).
 */
function restraintType(r, kind) {
  const dir = t(r.direction).toUpperCase();
  const frame = t(r.frame).toUpperCase();
  if (kind === 'ANCHOR') return 'ANC';
  if (kind === 'REST') {
    if ((dir && dir !== 'Z') || (frame && frame !== 'GLOBAL')) return null;
    // A signed type is a CAESAR code (+Y up); a bare axis letter is read in the AVEVA frame (Z up).
    return r.unilateral === false ? 'Z' : '+Y';
  }
  if (kind === 'GUIDE') return (!dir || dir === 'LATERAL') && (!frame || frame === 'PIPE') ? 'GUI' : null;
  if (kind === 'LINESTOP') return (!dir || dir === 'AXIAL') && (!frame || frame === 'PIPE') ? 'LIM' : null;
  if (kind === 'RESTRAINT') {
    // A global axis restraint (as read from a CII). Two-way: the bare axis letter (AVEVA frame, as UXML).
    // One-way: the signed CAESAR axis (CAESAR Y is UXML Z, CAESAR Z is UXML -Y).
    if (frame && frame !== 'GLOBAL') return null;
    const m = /^([XYZ])([+-]?)$/.exec(dir);
    if (!m) return null;
    if (r.unilateral === false) return m[2] ? null : m[1];
    if (r.unilateral !== true || !m[2]) return null;
    return { 'X+': '+X', 'X-': '-X', 'Y+': '-Z', 'Y-': '+Z', 'Z+': '+Y', 'Z-': '-Y' }[dir];
  }
  return undefined;
}

function restraintStiffness(row, kind, readFromCii) {
  if (row.stiffness == null) {
    const source = readFromCii ? num(row.ciiRigidStiffnessNPerCm) : null;
    return source === 0 || source >= 1e12 ? String(source) : DEFAULT_STIFFNESS;
  }
  const stiffness = num(row.stiffness) * 10; // PSI passes the N/cm value through to CII.
  return readFromCii && kind !== 'ANCHOR' && stiffness > 0 && stiffness < 1e12 ? String(stiffness) : null;
}

function supportRestraints(support, diag, options, component, hostEnds) {
  const out = [];
  const readFromCii = fromCii(component);
  const list = [support.restraint, ...(support.restraint?.additionalRestraints || [])].filter(Boolean);
  const { explicitGaps, error } = readSourceClearances(component, list, hostEnds);
  if (error) {
    diag('error', 'UXML_CII_CLEARANCE_NOT_REPRESENTABLE', `Support ${support.componentId}: ${error}`, { uxmlId: support.componentId });
    return out;
  }
  for (const r of list) {
    const kind = t(r.kind || support.supportKind).toUpperCase();
    const type = kind === 'RESTRAINT' && !readFromCii ? undefined : restraintType(r, kind);
    if (type === undefined) {
      const severity = kind === 'SPRING' && options.allowUnwrittenSprings === true ? 'warning' : 'error';
      diag(severity, 'UXML_CII_RESTRAINT_KIND_NOT_WRITTEN', `Support ${support.componentId}: ${kind || 'unknown'} restraint is not written (${t(r.reason) || (kind === 'RESTRAINT' ? 'a restraint on a global axis is written only for a support read from a CII' : 'needs hanger design data')}).`, { uxmlId: support.componentId });
      continue;
    }
    if (type === null) {
      diag('error', 'UXML_CII_RESTRAINT_DIRECTION_NOT_WRITTEN', `Support ${support.componentId}: ${kind} ${t(r.frame) || '-'} ${t(r.direction) || '-'} is not a direction this converter writes.`, { uxmlId: support.componentId });
      continue;
    }
    if (kind === 'REST' && typeof r.unilateral !== 'boolean') {
      diag('warning', 'UXML_CII_REST_ASSUMED_ONE_WAY', `Support ${support.componentId}: REST states no one-way flag; written one-way up (+Y).`, { uxmlId: support.componentId });
    }
    const stiffness = restraintStiffness(r, kind, readFromCii);
    if (stiffness === null) {
      diag('error', 'UXML_CII_RESTRAINT_STIFFNESS_NOT_WRITTEN', `Support ${support.componentId}: stiffness ${r.stiffness} N/mm is outside the supported source translational restraint range.`, { uxmlId: support.componentId });
      continue;
    }
    out.push({
      type,
      stiffness,
      gap: String(explicitGaps?.get(r) ?? num(r.gap) ?? 0),
      friction: num(r.frictionCoefficient) !== null ? String(r.frictionCoefficient) : (type === 'ANC' ? '0' : DEFAULT_FRICTION),
    });
  }
  return out;
}

function tag(name, value, indent = '        ') { return `${indent}<${name}>${esc(value)}</${name}>`; }

function writePsi(branches, options) {
  const project = t(options.sourceName).replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_') || 'uxml';
  const lines = [
    '<?xml version="1.0" encoding="utf-8"?>',
    `<PipeStressExport xmlns="${XML_NS}"${options.retainIds ? ' uxmlStationIds="true"' : ''}${options.retainShort ? ' uxmlKeepShort="true"' : ''}>`,
    tag('DateTime', t(options.dateTime) || new Date().toISOString(), ''),
    tag('Source', 'UXML -> CII', ''),
    tag('Version', '1', ''),
    tag('UserName', '', ''),
    tag('Purpose', 'UXML to CII conversion', ''),
    tag('ProjectName', project, ''),
    tag('MDBName', `/${project}`, ''),
    tag('TitleLine', 'UXML converted XML', ''),
    '<Units>',
    tag('DistanceUnits', 'mm', ''), tag('BoreUnits', 'mm', ''), tag('PressureUnits', 'kPa', ''), tag('TemperatureUnits', 'degC', ''),
    tag('WeightUnits', 'kg', ''), tag('ForceUnits', 'newton', ''), tag('WallThicknessUnits', 'mm', ''), tag('FluidDensityUnits', 'kg/m3', ''),
    '</Units>',
    tag('RestrainOpenEnds', 'No', ''),
    tag('AmbientTemperature', '21', ''),
    '<Pipe>',
    tag('FullName', `/${project}`, ''),
    tag('Ref', `=UXML/${project}`, ''),
  ];
  for (const b of branches) {
    const p = b.proc || {};
    const temps = Array.from({ length: 9 }, (_, i) => tag(`Temperature${i + 1}`, p.temperatures?.[i] !== null && p.temperatures?.[i] !== undefined ? fmt(p.temperatures[i]) : '-100000', ''));
    const press = Array.from({ length: 9 }, (_, i) => tag(`Pressure${i + 1}`, p.pressures?.[i] !== null && p.pressures?.[i] !== undefined ? fmt(p.pressures[i] * options.pressureFactor) : '0', ''));
    lines.push('<Branch>', tag('Branchname', b.name, ''), '<Temperature>', ...temps, '</Temperature>', '<Pressure>', ...press, '</Pressure>',
      tag('MaterialNumber', b.materialNumber ?? 0, ''), tag('InsulationDensity', p.insulDensity ?? 0, ''), tag('FluidDensity', p.fluidDensity ?? 0, ''));
    let startsBranch = true;
    for (const r of b.rows) {
      lines.push('<Node>',
        tag('NodeNumber', r.numbered ? r.number : -1),
        tag('NodeName', r.name || ''),
        tag('Endpoint', r.endpoint));
      if (r.rigid) lines.push(tag('Rigid', r.rigid));
      lines.push(
        tag('ComponentType', r.type),
        tag('Weight', r.weight ? fmt(r.weight) : 0),
        tag('ComponentRefNo', r.refNo),
        tag('ConnectionType', r.conn || ''),
        tag('OutsideDiameter', r.od !== null && r.od !== undefined ? fmt(r.od) : ''),
        tag('WallThickness', r.wall !== null && r.wall !== undefined ? fmt(r.wall) : ''),
        tag('CorrosionAllowance', r.ca ?? 0));
      if (r.alpha !== null && r.alpha !== undefined) lines.push(tag('AlphaAngle', fmt(r.alpha)));
      if (r.ciiReducerFrom != null) lines.push(tag('CiiReducerFrom', r.ciiReducerFrom));
      if (r.ciiInlineSif != null) lines.push(tag('CiiInlineSifType', r.ciiInlineSif));
      if (r.numbered) {
        if (!startsBranch && r.fluidDensity != null && r.fluidDensity !== (p.fluidDensity ?? 0)) {
          lines.push(tag('CiiFluidDensityKgM3', r.fluidDensity));
        }
        startsBranch = false;
      }
      lines.push(
        tag('InsulationThickness', r.insul ?? 0),
        tag('Position', posText(r.pos)),
        tag('BendRadius', r.bendRadius ?? 0));
      if (r.bendType !== undefined) lines.push(tag('BendType', r.bendType));
      if (r.materialCode) lines.push(tag('MaterialCode', r.materialCode));
      lines.push(tag('SIF', 0));
      if (r.sifText) lines.push(tag('TEEDESC', r.sifText));
      for (const rs of r.restraints || []) {
        lines.push('        <Restraint>', tag('Type', rs.type, '          '), tag('Stiffness', rs.stiffness, '          '), tag('Gap', rs.gap, '          '), tag('Friction', rs.friction, '          '), '        </Restraint>');
      }
      lines.push('</Node>');
    }
    lines.push('</Branch>');
  }
  lines.push('</Pipe>', '</PipeStressExport>');
  return `${lines.join('\n')}\n`;
}

const TRACE_COLUMNS = ['uxmlId', 'uxmlType', 'psiType', 'node', 'position', 'note'];
export function uxmlPsiTraceToCsv(rows) {
  return [TRACE_COLUMNS.join(','), ...(rows || []).map((row) => TRACE_COLUMNS.map((k) => `"${t(row?.[k]).replace(/"/g, '""')}"`).join(','))].join('\n');
}
