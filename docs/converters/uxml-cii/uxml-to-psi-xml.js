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
 * Fallback: none is guessed. Anything that cannot be placed is reported with a
 *   code; errors set releaseBlocked so no CII is written from this XML.
 */

const XML_NS = 'http://aveva.com/pipeStress116.xsd';
const COINCIDENT_MM = 0.5;
const OLET_SURFACE_TOL_MM = 2;
const DEFAULT_STIFFNESS = '1751270031350';
const DEFAULT_FRICTION = '0.3';

export const UXML_TO_PSI_SCHEMA = 'uxml-to-psi-xml/v1';

const RUN_PORTS = Object.freeze({
  PIPE: ['PIPE_END_1', 'PIPE_END_2'],
  FLANGE: ['FLANGE_END_1', 'FLANGE_END_2'],
  GASKET: ['GASKET_END_1', 'GASKET_END_2'],
  VALVE: ['VALVE_END_1', 'VALVE_END_2'],
  REDUCER: ['REDUCER_END_1', 'REDUCER_END_2'],
  TEE: ['TEE_RUN_IN', 'TEE_RUN_OUT'],
});
const TWO_END_TYPES = Object.freeze({ FLANGE: 'FLAN', GASKET: 'GASK', VALVE: 'VALV', REDUCER: 'REDU' });
const RESTRAINT_TYPES = Object.freeze({ REST: '+Y', GUIDE: 'GUI', LINESTOP: 'LIM', ANCHOR: 'ANC' });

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
function attr(comp, key) { return comp?.rawAttributes?.[key] ?? comp?.derived?.engineeringAttributes?.[key] ?? ''; }
function catalogue(comp) {
  try { return JSON.parse(t(comp?.rawAttributes?.['CATALOGUE-FIELD-SOURCES']) || '{}'); } catch { return {}; }
}
function catValue(comp, key) { return num(catalogue(comp)?.[key]?.sourceValue); }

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

function portPoint(ix, port) {
  const a = ix.anchors.get(port?.anchorId);
  return a?.point && [a.point.x, a.point.y, a.point.z].every((v) => num(v) !== null) ? { x: +a.point.x, y: +a.point.y, z: +a.point.z } : null;
}
function anchorPoint(ix, compId, role) {
  const a = ix.anchorsByComp.get(compId)?.[role];
  return a?.point ? { x: +a.point.x, y: +a.point.y, z: +a.point.z } : null;
}

/** Pipe OD/wall from its catalogue; components take the OD of the pipe they join. */
function pipeSection(comp) {
  return { od: catValue(comp, 'odMm'), wall: catValue(comp, 'wallThicknessMm') };
}

function processFields(comp) {
  return {
    t1: num(attr(comp, 'TEMPERATURE-1')),
    p1: num(attr(comp, 'PRESSURE-1')),
    ca: num(attr(comp, 'CORROSION-ALLOWANCE')),
    insul: num(attr(comp, 'INSULATION-THICKNESS')),
    fluidDensity: num(attr(comp, 'FLUID-DENSITY-KG-M3')),
    insulDensity: num(attr(comp, 'INSULATION-DENSITY-KG-M3')),
    material: t(attr(comp, 'MATERIAL')),
    pipingClass: t(attr(comp, 'PIPING-CLASS')),
    rating: t(attr(comp, 'RATING')),
  };
}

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

export function convertUxmlToPsiXml(doc, options = {}) {
  const ix = indexDocument(doc);
  const diagnostics = [];
  const trace = [];
  const diag = (severity, code, message, context = {}) => diagnostics.push({ severity, code, message, ...context });
  const nodeStart = num(options.nodeStart) ?? 10;
  const nodeStep = num(options.nodeStep) ?? 10;
  let nextNode = nodeStart;
  const takeNode = () => { const n = nextNode; nextNode += nodeStep; return n; };

  const units = doc.units || {};
  if (t(units.coordinates).toUpperCase() !== 'MM') diag('error', 'UXML_CII_UNITS_NOT_MM', `Coordinates unit "${t(units.coordinates)}" is not MM; only MM is written.`);
  const pressureFactor = pressureFactorToKpa(units.pressure || 'kPa');
  if (pressureFactor === null) diag('error', 'UXML_CII_PRESSURE_UNIT_UNKNOWN', `Pressure unit "${t(units.pressure)}" is not known.`);
  if (t(units.temperature) && !['C', 'DEGC'].includes(t(units.temperature).toUpperCase())) diag('error', 'UXML_CII_TEMPERATURE_UNIT_NOT_C', `Temperature unit "${t(units.temperature)}" is not C.`);

  const pipes = (doc.components || []).filter((c) => c.type === 'PIPE');
  const elbows = (doc.components || []).filter((c) => c.type === 'ELBOW');
  const olets = (doc.components || []).filter((c) => c.type === 'OLET');
  const supportsByPipe = new Map();
  const placed = new Set();

  // Supports: host pipe + station from the UXML support record.
  for (const s of doc.supports || []) {
    const host = (s.hostCandidates || [])[0];
    const comp = ix.components.get(s.componentId);
    const point = ix.anchors.get(s.supportAnchorId)?.point;
    if (!host || !ix.components.has(host.componentId) || !point) {
      diag('error', 'UXML_CII_SUPPORT_NOT_HOSTED', `Support ${s.componentId} has no host pipe or point.`, { uxmlId: s.componentId });
      continue;
    }
    if (!supportsByPipe.has(host.componentId)) supportsByPipe.set(host.componentId, []);
    supportsByPipe.get(host.componentId).push({ kind: 'SUPPORT', support: s, comp, station: num(host.stationMm) ?? 0, point: { x: +point.x, y: +point.y, z: +point.z } });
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
      const a = anchorPoint(ix, p.id, 'EP1'); const b = anchorPoint(ix, p.id, 'EP2');
      const { od } = pipeSection(p);
      if (!a || !b || od === null) continue;
      const axis = sub(b, a); const L = len(axis); if (L <= 0) continue;
      const s = dot(sub(tap, a), axis) / (L * L);
      if (s < 0 || s > 1) continue;
      const centre = lerp(a, b, s);
      const off = Math.abs(dist(tap, centre) - od / 2);
      if (off <= OLET_SURFACE_TOL_MM && (!best || off < best.off)) best = { pipe: p, station: s * L, centre, off };
    }
    if (!best) { diag('error', 'UXML_CII_OLET_HEADER_NOT_FOUND', `Olet ${o.id}: no pipe surface within ${OLET_SURFACE_TOL_MM} mm of its header tap.`, { uxmlId: o.id }); continue; }
    if (!t(o.branchBore) && !tapPort?.connectsTo?.includes(':')) {
      diag('warning', 'UXML_CII_OLET_READ_FROM_EP1_EP2', `Olet ${o.id}: written from EP1 (header tap) and EP2 (branch out); the export has no CP/BP or branch bore.`, { uxmlId: o.id });
    }
    if (!oletsByPipe.has(best.pipe.id)) oletsByPipe.set(best.pipe.id, []);
    oletsByPipe.get(best.pipe.id).push({ kind: 'OLET', comp: o, station: best.station, centre: best.centre, branchPoint: out, outPort });
  }

  // Elbows sit on pipe corners (CP) without ports.
  const elbowAtCorner = (point) => elbows.find((e) => { const cp = anchorPoint(ix, e.id, 'CP'); return cp && dist(cp, point) <= COINCIDENT_MM; });

  const branches = [];
  const queue = [];
  const visited = new Set();

  function rowBase(comp, od, wall, proc) {
    return { od, wall, ca: proc.ca, insul: proc.insul, refNo: comp?.id || '' };
  }

  function walk(startPort, startRow) {
    const branch = { name: '', rows: [], proc: null, lastNumbered: null, uxmlIds: [] };
    let current = startPort;
    let firstPipe = null;
    const push = (row) => {
      if (row.numbered) {
        if (row.number === undefined) row.number = takeNode();
        branch.lastNumbered = row.pos;
        branch.lastNumberedRow = row;
      }
      branch.rows.push(row);
      return row;
    };
    let lastSection = { od: startRow?.od ?? null, wall: startRow?.wall ?? null };
    if (startRow) push(startRow);
    while (current && current !== 'ENDPOINT') {
      const port = ix.ports.get(current);
      if (!port) { diag('error', 'UXML_CII_PORT_MISSING', `Port ${current} is referenced but not defined.`); break; }
      const comp = ix.components.get(port.componentId);
      if (!comp || visited.has(comp.id)) break;
      const pair = RUN_PORTS[comp.type];
      if (!pair || !pair.includes(port.role)) { diag('error', 'UXML_CII_RUN_PORT_UNKNOWN', `${comp.type} ${comp.id} entered by unknown port ${port.role}.`, { uxmlId: comp.id }); break; }
      visited.add(comp.id); placed.add(comp.id); branch.uxmlIds.push(comp.id);
      const exitRole = comp.type === 'TEE' ? (port.role === 'TEE_RUN_IN' ? 'TEE_RUN_OUT' : 'TEE_RUN_IN') : pair[1 - pair.indexOf(port.role)];
      const exitPort = ix.portsByComp.get(comp.id)?.[exitRole];
      const pIn = portPoint(ix, port); const pOut = portPoint(ix, exitPort);
      if (!pIn || !pOut) { diag('error', 'UXML_CII_ANCHOR_MISSING', `${comp.type} ${comp.id} has a port without a point.`, { uxmlId: comp.id }); break; }
      const proc = processFields(comp);
      if (!branch.proc && comp.type === 'PIPE') branch.proc = proc;

      if (comp.type === 'PIPE') {
        const sec = pipeSection(comp);
        if (sec.od === null) diag('error', 'UXML_CII_PIPE_OD_MISSING', `Pipe ${comp.id} has no catalogue OD.`, { uxmlId: comp.id });
        lastSection = sec;
        if (!firstPipe) firstPipe = comp;
        if (!branch.rows.length) {
          push({ type: 'BRAN', endpoint: 1, numbered: true, pos: pIn, rigid: '1', conn: 'CLOS', ...rowBase(comp, sec.od, sec.wall, proc) });
        }
        const reversed = port.role === 'PIPE_END_2';
        const L = dist(pIn, pOut);
        const events = [...(supportsByPipe.get(comp.id) || []), ...(oletsByPipe.get(comp.id) || [])]
          .map((e) => ({ ...e, along: reversed ? L - e.station : e.station }))
          .sort((a, b) => a.along - b.along);
        const corner = elbowAtCorner(pOut);
        for (const e of events) {
          if (e.kind === 'SUPPORT') {
            const restraints = supportRestraints(e.support, diag, options);
            placed.add(e.support.componentId);
            // A support on a point already written (an open end, a branch start) goes on
            // that node: a coincident duplicate node can lose its restraint in the engine.
            const host = branch.lastNumberedRow && dist(branch.lastNumberedRow.pos, e.point) <= COINCIDENT_MM ? branch.lastNumberedRow : null;
            const row = host
              ? Object.assign(host, { restraints: [...(host.restraints || []), ...restraints], name: host.name || e.support.componentId })
              : push({ type: 'ATTA', endpoint: 0, numbered: true, pos: e.point, name: e.support.componentId, restraints, ...rowBase(e.comp, sec.od, sec.wall, proc), refNo: e.support.componentId });
            trace.push({ uxmlId: e.support.componentId, uxmlType: 'SUPPORT', psiType: 'ATTA', node: row.number, position: posText(e.point), note: restraints.map((r) => r.type).join('+') || 'no restraint written' });
          } else {
            const c = e.centre;
            placed.add(e.comp.id);
            const w = num(attr(e.comp, 'WEIGHT')) ?? catValue(e.comp, 'weight') ?? 0;
            push({ type: 'OLET', endpoint: 1, numbered: false, pos: c, ...rowBase(e.comp, sec.od, sec.wall, proc) });
            push({ type: 'OLET', endpoint: 3, numbered: false, pos: e.branchPoint, ...rowBase(e.comp, sec.od, sec.wall, proc) });
            const centre = push({ type: 'OLET', endpoint: 0, numbered: true, pos: c, ...rowBase(e.comp, sec.od, sec.wall, proc) });
            push({ type: 'OLET', endpoint: 2, numbered: false, pos: c, ...rowBase(e.comp, sec.od, sec.wall, proc) });
            trace.push({ uxmlId: e.comp.id, uxmlType: 'OLET', psiType: 'OLET', node: centre.number, position: posText(c), note: `weight ${w} kg not carried (XML->CII(2019) weighs rigid elements only); header ${comp.id} at ${fmt(e.station)} mm` });
            queue.push({ port: e.outPort?.connectsTo, centre, via: e.comp.id, branchPoint: e.branchPoint });
          }
        }
        if (corner && !visited.has(corner.id)) {
          visited.add(corner.id); placed.add(corner.id);
          const ep1 = anchorPoint(ix, corner.id, 'EP1'); const ep2 = anchorPoint(ix, corner.id, 'EP2'); const cp = anchorPoint(ix, corner.id, 'CP');
          // Order the tangent points along the walk direction.
          const [first, second] = dist(ep1, pIn) <= dist(ep2, pIn) ? [ep1, ep2] : [ep2, ep1];
          const radius = num(attr(corner, 'BEND-RADIUS-MM'));
          if (radius === null) diag('error', 'UXML_CII_ELBOW_RADIUS_MISSING', `Elbow ${corner.id} has no BEND-RADIUS-MM.`, { uxmlId: corner.id });
          push({ type: 'ELBO', endpoint: 1, numbered: false, pos: first, bendRadius: radius, bendType: 0, ...rowBase(corner, sec.od, sec.wall, proc) });
          const mid = push({ type: 'ELBO', endpoint: 0, numbered: true, pos: cp, bendRadius: radius, bendType: 1, ...rowBase(corner, sec.od, sec.wall, proc) });
          push({ type: 'ELBO', endpoint: 2, numbered: false, pos: second, bendRadius: radius, bendType: 0, ...rowBase(corner, sec.od, sec.wall, proc) });
          trace.push({ uxmlId: corner.id, uxmlType: 'ELBOW', psiType: 'ELBO', node: mid.number, position: posText(cp), note: `radius ${radius ?? '?'} mm` });
        }
        trace.push({ uxmlId: comp.id, uxmlType: 'PIPE', psiType: '(implicit)', node: '', position: `${posText(pIn)} -> ${posText(pOut)}`, note: `OD ${sec.od ?? '?'} wall ${sec.wall ?? '?'}` });
      } else if (comp.type === 'TEE') {
        const cp = anchorPoint(ix, comp.id, 'CP'); const bpPort = ix.portsByComp.get(comp.id)?.TEE_BRANCH_OUT;
        const bp = portPoint(ix, bpPort) || anchorPoint(ix, comp.id, 'BP');
        if (!cp || !bp) { diag('error', 'UXML_CII_TEE_ANCHORS_MISSING', `Tee ${comp.id} has no CP or BP.`, { uxmlId: comp.id }); break; }
        push({ type: 'TEE', endpoint: 1, numbered: false, pos: pIn, ...rowBase(comp, lastSection.od, lastSection.wall, proc) });
        push({ type: 'TEE', endpoint: 3, numbered: false, pos: bp, ...rowBase(comp, lastSection.od, lastSection.wall, proc) });
        const centre = push({ type: 'TEE', endpoint: 0, numbered: true, pos: cp, ...rowBase(comp, lastSection.od, lastSection.wall, proc) });
        push({ type: 'TEE', endpoint: 2, numbered: false, pos: pOut, ...rowBase(comp, lastSection.od, lastSection.wall, proc) });
        trace.push({ uxmlId: comp.id, uxmlType: 'TEE', psiType: 'TEE', node: centre.number, position: posText(cp), note: `bore ${comp.bore}/${comp.branchBore ?? '?'}` });
        if (port.role !== 'TEE_RUN_IN' && port.role !== 'TEE_RUN_OUT') diag('error', 'UXML_CII_TEE_ENTERED_BY_BRANCH', `Tee ${comp.id} entered by its branch port.`, { uxmlId: comp.id });
        queue.push({ port: bpPort?.connectsTo, centre, via: comp.id, branchPoint: bp });
      } else {
        const code = TWO_END_TYPES[comp.type];
        const w = num(attr(comp, 'WEIGHT')) ?? catValue(comp, 'weight') ?? 0;
        let odIn = lastSection.od; let wallIn = lastSection.wall;
        let odOut = odIn; let wallOut = wallIn;
        let alpha = null;
        if (comp.type === 'REDUCER') {
          const nextPort = ix.ports.get(exitPort?.connectsTo);
          const nextComp = ix.components.get(nextPort?.componentId);
          const nextSec = nextComp?.type === 'PIPE' ? pipeSection(nextComp) : { od: null, wall: null };
          odOut = nextSec.od; wallOut = nextSec.wall;
          const L = dist(pIn, pOut);
          if (odIn === null || odOut === null || L <= 0) diag('error', 'UXML_CII_REDUCER_SIZES_MISSING', `Reducer ${comp.id}: OD on one side or its length is unknown.`, { uxmlId: comp.id });
          else alpha = Math.atan(Math.abs(odIn - odOut) / 2 / L) * 180 / Math.PI;
          lastSection = { od: odOut, wall: wallOut };
        }
        const startNumbered = !branch.lastNumbered || dist(branch.lastNumbered, pIn) > COINCIDENT_MM;
        // XML->CII(2019) treats an element as RIGID when its end row has Rigid=2 and
        // takes the RIGID weight from that end row; reducers are not rigid (Rigid=1, as PSI).
        const rigidEnd = comp.type === 'REDUCER' ? '1' : '2';
        const r1 = push({ type: code, endpoint: 1, numbered: startNumbered, pos: pIn, alpha, ...rowBase(comp, odIn, wallIn, proc) });
        const r2 = push({ type: code, endpoint: 2, numbered: true, pos: pOut, rigid: rigidEnd, weight: rigidEnd === '2' ? w : 0, alpha, ...rowBase(comp, odOut, wallOut, proc) });
        trace.push({ uxmlId: comp.id, uxmlType: comp.type, psiType: code, node: [r1.number ?? -1, r2.number].join('/'), position: `${posText(pIn)} -> ${posText(pOut)}`, note: `${rigidEnd === '2' ? `rigid, weight ${w} kg` : 'not rigid'}${alpha !== null ? `, alpha ${fmt(alpha)} deg (from ODs and length)` : ''}` });
      }
      if (!exitPort || exitPort.connectsTo === 'ENDPOINT') {
        const last = branch.rows[branch.rows.length - 1];
        if (!last || dist(last.pos, pOut) > COINCIDENT_MM || !last.numbered) {
          push({ type: 'BRAN', endpoint: 2, numbered: true, pos: pOut, conn: 'BRAN', ...rowBase(comp, lastSection.od, lastSection.wall, proc) });
        }
        break;
      }
      current = exitPort.connectsTo;
    }
    const proc = branch.proc || processFields(firstPipe);
    branch.proc = proc;
    branch.name = `/${t(firstPipe?.pipelineRef) || 'UXML'}/B${branches.length + 1}`;
    branches.push(branch);
    return branch;
  }

  // Start on the largest-bore open pipe end, in document order.
  const openStarts = [];
  for (const p of pipes) {
    for (const role of RUN_PORTS.PIPE) {
      const port = ix.portsByComp.get(p.id)?.[role];
      if (port?.connectsTo === 'ENDPOINT') openStarts.push({ pipe: p, port });
    }
  }
  openStarts.sort((a, b) => (num(b.pipe.bore) ?? 0) - (num(a.pipe.bore) ?? 0));
  const startFrom = (port) => walk(port.id, null);
  const isBranchPipe = (pipe) => (doc.ports || []).some((p) => p.connectsTo && ix.ports.get(p.connectsTo)?.componentId === pipe.id && ['TEE_BRANCH_OUT', 'OLET_BRANCH_OUT'].includes(p.role));
  const mainStart = openStarts.find((s) => !isBranchPipe(s.pipe));
  if (!mainStart) diag('error', 'UXML_CII_NO_OPEN_END', 'No open pipe end to start the route from.');
  else startFrom(mainStart.port);
  while (queue.length) {
    const job = queue.shift();
    if (!job.port || job.port === 'ENDPOINT') { diag('error', 'UXML_CII_BRANCH_NOT_CONNECTED', `Branch out of ${job.via} is not connected to a pipe.`, { uxmlId: job.via }); continue; }
    const c = job.centre;
    walk(job.port, { type: 'BRAN', endpoint: 1, numbered: true, number: c.number, pos: c.pos, rigid: '1', conn: '', od: null, wall: null, refNo: job.via });
  }
  // Islands: route pieces not reached from the main start.
  for (const s of openStarts) {
    if (!visited.has(s.pipe.id)) { diag('warning', 'UXML_CII_ISLAND', `Pipe ${s.pipe.id} is not connected to the main route; written as its own branch.`, { uxmlId: s.pipe.id }); startFrom(s.port); }
  }
  // Branch-start rows take the first pipe's section.
  for (const b of branches) {
    const first = b.rows[0];
    if (first && first.od === null) { const next = b.rows.find((r) => r.od !== null); if (next) { first.od = next.od; first.wall = next.wall; first.ca = next.ca; first.insul = next.insul; } }
  }
  for (const c of doc.components || []) {
    if (!placed.has(c.id)) diag('error', 'UXML_CII_COMPONENT_NOT_PLACED', `${c.type} ${c.id} is not on the walked route and is not written.`, { uxmlId: c.id });
  }

  const releaseBlocked = diagnostics.some((d) => d.severity === 'error');
  const xmlText = writePsi(branches, { ...options, pressureFactor: pressureFactor ?? 1 });
  const numbered = branches.flatMap((b) => b.rows).filter((r) => r.numbered).length;
  return {
    schema: UXML_TO_PSI_SCHEMA,
    xmlText,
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

function supportRestraints(support, diag, options) {
  const out = [];
  const list = [support.restraint, ...(support.restraint?.additionalRestraints || [])].filter(Boolean);
  for (const r of list) {
    const kind = t(r.kind || support.supportKind).toUpperCase();
    const type = RESTRAINT_TYPES[kind];
    if (!type) {
      const severity = kind === 'SPRING' && options.allowUnwrittenSprings === true ? 'warning' : 'error';
      diag(severity, 'UXML_CII_RESTRAINT_KIND_NOT_WRITTEN', `Support ${support.componentId}: ${kind || 'unknown'} restraint is not written (needs hanger design data).`, { uxmlId: support.componentId });
      continue;
    }
    out.push({
      type,
      stiffness: num(r.stiffness) !== null ? String(r.stiffness) : DEFAULT_STIFFNESS,
      gap: num(r.gap) !== null ? String(r.gap) : '0',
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
    `<PipeStressExport xmlns="${XML_NS}">`,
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
    const temps = Array.from({ length: 9 }, (_, i) => tag(`Temperature${i + 1}`, i === 0 && p.t1 !== null && p.t1 !== undefined ? fmt(p.t1) : '-100000', ''));
    const press = Array.from({ length: 9 }, (_, i) => tag(`Pressure${i + 1}`, i === 0 && p.p1 !== null && p.p1 !== undefined ? fmt(p.p1 * options.pressureFactor) : '0', ''));
    lines.push('<Branch>', tag('Branchname', b.name, ''), '<Temperature>', ...temps, '</Temperature>', '<Pressure>', ...press, '</Pressure>',
      tag('MaterialNumber', '0', ''), tag('InsulationDensity', p.insulDensity ?? 0, ''), tag('FluidDensity', p.fluidDensity ?? 0, ''));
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
        tag('WallThickness', r.wall !== null && r.wall !== undefined ? fmt(r.wall) : 0),
        tag('CorrosionAllowance', r.ca ?? 0));
      if (r.alpha !== null && r.alpha !== undefined) lines.push(tag('AlphaAngle', fmt(r.alpha)));
      lines.push(
        tag('InsulationThickness', r.insul ?? 0),
        tag('Position', posText(r.pos)),
        tag('BendRadius', r.bendRadius ?? 0));
      if (r.bendType !== undefined) lines.push(tag('BendType', r.bendType));
      lines.push(tag('SIF', 0));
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
