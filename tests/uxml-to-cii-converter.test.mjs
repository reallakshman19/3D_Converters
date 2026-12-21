// UXML <-> CII stage 1 (UXML -> CII): route walk, PSI116 rows, fail-closed codes,
// the WT01_C2 editor export end to end, and the registry entry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const imp = (rel) => import(pathToFileURL(join(root, rel)).href);
const { convertUxmlToPsiXml } = await imp('converters/uxml-cii/uxml-to-psi-xml.js');
const { fromUxmlXml } = await imp('vendor/from-uxml-xml.js');
const AXES = (await imp('vendor/uxml-axes/uxml-axes.mjs')).axesBlock('hand', '+Z');
const WT01 = join(root, 'tests/fixtures/uxml-cii/WT01_C2.uxml');
// Engine runs get their own temp folder (the engine writes <stem>_final_enriched.xml to the system temp
// folder, so parallel test files would overwrite each other's file) and write no .pyc.
const engineEnv = (dir) => ({ ...process.env, PYTHONDONTWRITEBYTECODE: '1', TMP: dir, TEMP: dir, TMPDIR: dir });
const WT01_SHA256 = '1c0e054500db018a9daae0ae6b2bd31bb837131d436994ed80e4b70b1088d95c';

// ---------- a tiny hand-made model with exact expected rows ----------
const PROC = { 'TEMPERATURE-1': 200, 'PRESSURE-1': 1000, 'CORROSION-ALLOWANCE': 1, 'INSULATION-THICKNESS': 0, 'FLUID-DENSITY-KG-M3': 900, MATERIAL: 'A106-B' };
const PIPE_CAT = JSON.stringify({ odMm: { sourceValue: 168.3 }, wallThicknessMm: { sourceValue: 7.11 } });
function handDoc(edit = (d) => d) {
  const d = { header: { axes: AXES }, units: { coordinates: 'MM', pressure: 'kPa', temperature: 'C', weight: 'KG' }, components: [], anchors: [], ports: [], supports: [] };
  const comp = (id, type, raw = {}) => d.components.push({ id, type, bore: 150, pipelineRef: 'HAND', rawAttributes: { ...PROC, ...raw } });
  const anchor = (cid, role, x, y, z) => { const id = `${cid}:${role}`; d.anchors.push({ id, componentId: cid, role, point: { x, y, z } }); return id; };
  const port = (cid, role, anchorRole, to) => d.ports.push({ id: `${cid}:${role}`, componentId: cid, role, anchorId: `${cid}:${anchorRole}`, connectsTo: to });
  const pipe = (id, a, b, from, to) => { comp(id, 'PIPE', { 'CATALOGUE-FIELD-SOURCES': PIPE_CAT }); anchor(id, 'EP1', ...a); anchor(id, 'EP2', ...b); port(id, 'PIPE_END_1', 'EP1', from); port(id, 'PIPE_END_2', 'EP2', to); };
  const support = (id, kind, host, station, p, extra = {}) => { comp(id, 'SUPPORT'); anchor(id, 'SUPPORT_POINT', ...p); d.supports.push({ id: `${id}:SUPPORT`, componentId: id, supportAnchorId: `${id}:SUPPORT_POINT`, supportKind: kind, hostCandidates: [{ componentId: host, stationMm: station }], restraint: { kind, gap: null, stiffness: null, ...(kind === 'REST' ? { unilateral: true } : {}), ...extra } }); };
  pipe('P1', [0, 0, 0], [1000, 0, 0], 'ENDPOINT', 'F1:FLANGE_END_1');
  comp('F1', 'FLANGE', { WEIGHT: 10 }); anchor('F1', 'EP1', 1000, 0, 0); anchor('F1', 'EP2', 1100, 0, 0);
  port('F1', 'FLANGE_END_1', 'EP1', 'P1:PIPE_END_2'); port('F1', 'FLANGE_END_2', 'EP2', 'P2:PIPE_END_1');
  pipe('P2', [1100, 0, 0], [2000, 0, 0], 'F1:FLANGE_END_2', 'P3:PIPE_END_1');
  pipe('P3', [2000, 0, 0], [2000, 1500, 0], 'P2:PIPE_END_2', 'ENDPOINT');
  comp('E1', 'ELBOW', { 'BEND-RADIUS-MM': 200 }); anchor('E1', 'EP1', 1800, 0, 0); anchor('E1', 'CP', 2000, 0, 0); anchor('E1', 'EP2', 2000, 200, 0);
  support('SA', 'ANCHOR', 'P1', 0, [0, 0, 0]);
  support('SR', 'REST', 'P1', 500, [500, 0, 0]);
  support('SG', 'GUIDE', 'P3', 1000, [2000, 1000, 0], { gap: 2 });
  return edit(d) || d;
}

function rows(xml) {
  return [...xml.matchAll(/<Node>([\s\S]*?)<\/Node>/g)].map(([, n]) => {
    const f = (tag) => (n.match(new RegExp(`<${tag}>([^<]*)</${tag}>`)) || [])[1];
    return { node: +f('NodeNumber'), ep: +f('Endpoint'), type: f('ComponentType'), pos: f('Position'), od: f('OutsideDiameter'), radius: f('BendRadius'), restraints: [...n.matchAll(/<Restraint>[\s\S]*?<Type>([^<]*)<\/Type>[\s\S]*?<Gap>([^<]*)<\/Gap>/g)].map((m) => `${m[1]}@${m[2]}`) };
  });
}

test('hand model: exact PSI rows, node numbers, restraints and process values', () => {
  const r = convertUxmlToPsiXml(handDoc(), { sourceName: 'hand.uxml', dateTime: 'x' });
  assert.equal(r.releaseBlocked, false, JSON.stringify(r.diagnostics));
  assert.deepEqual(r.diagnostics.map((d) => d.code), ['UXML_CII_MATERIAL_GENERIC']);
  const got = rows(r.xmlText).map((x) => [x.type, x.ep, x.node, x.pos, x.restraints.join('+')]);
  assert.deepEqual(got, [
    ['BRAN', 1, 10, '0 0 0', 'ANC@0'], // the end anchor sits on the branch start node
    ['ATTA', 0, 15, '250 0 0', ''], // a free node, so the engine keeps the start anchor (one restraint block per element)
    ['ATTA', 0, 20, '500 0 0', '+Y@0'],
    ['FLAN', 1, 30, '1000 0 0', ''],
    ['FLAN', 2, 40, '1100 0 0', ''],
    ['ELBO', 1, -1, '1800 0 0', ''],
    ['ELBO', 0, 50, '2000 0 0', ''],
    ['ELBO', 2, -1, '2000 200 0', ''],
    ['ATTA', 0, 60, '2000 1000 0', 'GUI@2'],
    ['BRAN', 2, 70, '2000 1500 0', ''],
  ]);
  assert.ok(rows(r.xmlText).every((x) => x.od === '168.3'));
  assert.equal(rows(r.xmlText).find((x) => x.type === 'ELBO').radius, '200');
  assert.match(r.xmlText, /<Pressure1>1000<\/Pressure1>/);
  assert.match(r.xmlText, /<PressureUnits>kPa<\/PressureUnits>/);
  assert.match(r.xmlText, /<Temperature1>200<\/Temperature1>/);
  assert.match(r.xmlText, /<FluidDensity>900<\/FluidDensity>/);
  // Flange: Rigid=2 and the weight on its end row (Endpoint 2), as XML->CII(2019) reads them.
  assert.match(r.xmlText, /<NodeNumber>40<\/NodeNumber>\s*<NodeName><\/NodeName>\s*<Endpoint>2<\/Endpoint>\s*<Rigid>2<\/Rigid>\s*<ComponentType>FLAN<\/ComponentType>\s*<Weight>10<\/Weight>/);
  assert.match(r.xmlText, /<NodeNumber>30<\/NodeNumber>\s*<NodeName><\/NodeName>\s*<Endpoint>1<\/Endpoint>\s*<ComponentType>FLAN<\/ComponentType>\s*<Weight>0<\/Weight>/);
  assert.deepEqual(r.summary, { components: 8, placedComponents: 8, branches: 1, rows: 10, numberedRows: 8, restraints: 3, errors: 0, warnings: 1 });
});

test('break checks: each fault is named and blocks the CII', () => {
  const codes = (doc, opts) => { const r = convertUxmlToPsiXml(doc, opts); return { blocked: r.releaseBlocked, codes: r.diagnostics.map((d) => `${d.severity}:${d.code}`).filter((c) => c !== 'warning:UXML_CII_MATERIAL_GENERIC') }; };
  // A spring needs hanger design data: blocked unless explicitly allowed, then listed.
  const spring = () => handDoc((d) => { d.supports.find((s) => s.componentId === 'SR').restraint.kind = 'SPRING'; });
  assert.deepEqual(codes(spring()), { blocked: true, codes: ['error:UXML_CII_RESTRAINT_KIND_NOT_WRITTEN'] });
  assert.deepEqual(codes(spring(), { allowUnwrittenSprings: true }), { blocked: false, codes: ['warning:UXML_CII_RESTRAINT_KIND_NOT_WRITTEN'] });
  // A component on no route is never dropped silently.
  assert.ok(codes(handDoc((d) => { d.components.push({ id: 'LOOSE', type: 'VALVE', rawAttributes: {} }); })).codes.includes('error:UXML_CII_COMPONENT_NOT_PLACED'));
  // No OD from the catalogue: not guessed.
  assert.ok(codes(handDoc((d) => { d.components.find((c) => c.id === 'P2').rawAttributes['CATALOGUE-FIELD-SOURCES'] = ''; })).codes.includes('error:UXML_CII_PIPE_OD_MISSING'));
  // Units other than mm / a known pressure unit are refused.
  assert.ok(codes(handDoc((d) => { d.units.coordinates = 'M'; })).codes.includes('error:UXML_CII_UNITS_NOT_MM'));
  assert.ok(codes(handDoc((d) => { d.units.pressure = 'psi'; })).codes.includes('error:UXML_CII_PRESSURE_UNIT_UNKNOWN'));
  // An elbow without a radius.
  assert.ok(codes(handDoc((d) => { delete d.components.find((c) => c.id === 'E1').rawAttributes['BEND-RADIUS-MM']; })).codes.includes('error:UXML_CII_ELBOW_RADIUS_MISSING'));
  // A support whose host pipe is unknown.
  assert.ok(codes(handDoc((d) => { d.supports[1].hostCandidates = [{ componentId: 'NOPE', stationMm: 1 }]; })).codes.includes('error:UXML_CII_SUPPORT_NOT_HOSTED'));
  // Pressure in Pa is written in kPa (the CII unit; XML->CII(2019) copies it unchanged).
  const pa = convertUxmlToPsiXml(handDoc((d) => { d.units.pressure = 'Pa'; }));
  assert.match(pa.xmlText, /<Pressure1>1<\/Pressure1>/);
});

// ---------- round 1 review: each finding is named, or written right ----------
const find = (d, id) => d.components.find((c) => c.id === id);
const anc = (d, id) => d.anchors.find((a) => a.id === id);
const sup = (d, id) => d.supports.find((s) => s.componentId === id);
const run1 = (doc, opts) => convertUxmlToPsiXml(doc, { dateTime: 'x', ...opts });
const codesOf = (r) => r.diagnostics.map((d) => `${d.severity}:${d.code}`).filter((c) => c !== 'warning:UXML_CII_MATERIAL_GENERIC');
// Tee model: P1 -> T1 run -> P2; T1 branch -> flange F2 -> P5 (a smaller pipe).
function teeDoc(edit = (d) => d) {
  const d = handDoc((h) => {
    h.components = h.components.filter((c) => ['P1', 'SA'].includes(c.id));
    h.anchors = h.anchors.filter((a) => ['P1', 'SA'].includes(a.componentId));
    h.ports = h.ports.filter((p) => p.componentId === 'P1');
    h.supports = h.supports.filter((s) => s.componentId === 'SA');
  });
  const SMALL = JSON.stringify({ odMm: { sourceValue: 114.3 }, wallThicknessMm: { sourceValue: 6.02 } });
  const comp = (id, type, raw = {}) => d.components.push({ id, type, bore: 150, pipelineRef: 'HAND', rawAttributes: { ...PROC, ...raw } });
  const anchor = (cid, role, x, y, z) => d.anchors.push({ id: `${cid}:${role}`, componentId: cid, role, point: { x, y, z } });
  const port = (cid, role, anchorRole, to) => d.ports.push({ id: `${cid}:${role}`, componentId: cid, role, anchorId: `${cid}:${anchorRole}`, connectsTo: to });
  d.ports.find((p) => p.id === 'P1:PIPE_END_2').connectsTo = 'T1:TEE_RUN_IN';
  comp('T1', 'TEE'); anchor('T1', 'EP1', 1000, 0, 0); anchor('T1', 'CP', 1150, 0, 0); anchor('T1', 'EP2', 1300, 0, 0); anchor('T1', 'BP', 1150, 150, 0);
  port('T1', 'TEE_RUN_IN', 'EP1', 'P1:PIPE_END_2'); port('T1', 'TEE_RUN_OUT', 'EP2', 'P2:PIPE_END_1'); port('T1', 'TEE_BRANCH_OUT', 'BP', 'F2:FLANGE_END_1');
  comp('P2', 'PIPE', { 'CATALOGUE-FIELD-SOURCES': PIPE_CAT }); anchor('P2', 'EP1', 1300, 0, 0); anchor('P2', 'EP2', 2000, 0, 0);
  port('P2', 'PIPE_END_1', 'EP1', 'T1:TEE_RUN_OUT'); port('P2', 'PIPE_END_2', 'EP2', 'ENDPOINT');
  comp('F2', 'FLANGE', { WEIGHT: 5 }); anchor('F2', 'EP1', 1150, 150, 0); anchor('F2', 'EP2', 1150, 250, 0);
  port('F2', 'FLANGE_END_1', 'EP1', 'T1:TEE_BRANCH_OUT'); port('F2', 'FLANGE_END_2', 'EP2', 'P5:PIPE_END_1');
  comp('P5', 'PIPE', { 'CATALOGUE-FIELD-SOURCES': SMALL }); anchor('P5', 'EP1', 1150, 250, 0); anchor('P5', 'EP2', 1150, 1050, 0);
  port('P5', 'PIPE_END_1', 'EP1', 'F2:FLANGE_END_2'); port('P5', 'PIPE_END_2', 'EP2', 'ENDPOINT');
  return edit(d) || d;
}
// Straight model: P1 and P3 meet in line at (2000,0,0) with no elbow (P3 re-routed along X).
const straight = (edit = () => {}) => handDoc((d) => {
  d.components = d.components.filter((c) => c.id !== 'E1');
  d.anchors = d.anchors.filter((a) => a.componentId !== 'E1');
  anc(d, 'P3:EP2').point = { x: 3000, y: 0, z: 0 };
  anc(d, 'SG:SUPPORT_POINT').point = { x: 2600, y: 0, z: 0 }; sup(d, 'SG').hostCandidates[0].stationMm = 600;
  edit(d);
});

test('review r1 B2/B3: a corner with no elbow, a section change at a joint, missing coordinates', () => {
  assert.deepEqual(codesOf(run1(straight())), []);
  const noElbow = run1(handDoc((d) => { d.components = d.components.filter((c) => c.id !== 'E1'); d.anchors = d.anchors.filter((a) => a.componentId !== 'E1'); }));
  assert.ok(codesOf(noElbow).includes('error:UXML_CII_CORNER_WITHOUT_ELBOW'));
  const step = run1(straight((d) => { find(d, 'P3').rawAttributes['CATALOGUE-FIELD-SOURCES'] = JSON.stringify({ odMm: { sourceValue: 114.3 }, wallThicknessMm: { sourceValue: 6.02 } }); }));
  assert.ok(codesOf(step).includes('error:UXML_CII_SECTION_CHANGE_AT_PIPE_JOINT'));
  for (const v of [null, undefined, '']) {
    const elbowPt = run1(handDoc((d) => { anc(d, 'E1:EP2').point.y = v; }));
    assert.ok(codesOf(elbowPt).includes('error:UXML_CII_ANCHOR_MISSING'), `elbow y=${v}`);
    assert.doesNotMatch(elbowPt.xmlText, /NaN/);
    const supPt = run1(handDoc((d) => { anc(d, 'SG:SUPPORT_POINT').point.y = v; }));
    assert.ok(codesOf(supPt).includes('error:UXML_CII_SUPPORT_NOT_HOSTED'), `support y=${v}`);
  }
});

test('review r1 B4/M1: a tee branch that starts with a flange takes the branch pipe section; a loop blocks', () => {
  const r = run1(teeDoc());
  assert.deepEqual(codesOf(r), []);
  const branch2 = r.xmlText.split('<Branch>')[2];
  const b2 = rows(branch2).map((x) => [x.type, x.ep, x.node, x.pos, x.od]);
  assert.deepEqual(b2, [['BRAN', 1, 20, '1150 0 0', '114.3'], ['FLAN', 1, 40, '1150 150 0', '114.3'], ['FLAN', 2, 50, '1150 250 0', '114.3'], ['BRAN', 2, 60, '1150 1050 0', '114.3']]);
  assert.ok([...branch2.matchAll(/<WallThickness>([^<]*)</g)].every((m) => m[1] === '6.02'));
  // A branch that runs back into the main route is a closed loop: blocked, not cut short.
  const loop = run1(teeDoc((d) => { d.ports.find((p) => p.id === 'P5:PIPE_END_2').connectsTo = 'P2:PIPE_END_2'; }));
  assert.ok(codesOf(loop).includes('error:UXML_CII_LOOP_NOT_SUPPORTED'), codesOf(loop).join());
  assert.equal(loop.releaseBlocked, true);
});

test('review r1 M2/M3/M4/M6/N4/N5/N9: open ends, missing values, units, material, numbering, islands', () => {
  const nullEnd = run1(handDoc((d) => { d.ports.find((p) => p.id === 'P3:PIPE_END_2').connectsTo = null; }));
  assert.deepEqual(codesOf(nullEnd), ['warning:UXML_CII_PORT_NOT_CONNECTED']);
  assert.deepEqual(rows(nullEnd.xmlText).at(-1), rows(run1(handDoc()).xmlText).at(-1));
  const has = (edit, code, opts) => { const r = run1(handDoc(edit), opts); assert.ok(codesOf(r).includes(code), `${code}: ${codesOf(r).join()}`); return r; };
  has((d) => { find(d, 'P2').rawAttributes['CATALOGUE-FIELD-SOURCES'] = JSON.stringify({ odMm: { sourceValue: 168.3 } }); }, 'error:UXML_CII_PIPE_WALL_MISSING');
  has((d) => { delete find(d, 'F1').rawAttributes.WEIGHT; }, 'error:UXML_CII_RIGID_WEIGHT_MISSING');
  const noP = has((d) => { for (const c of d.components) delete c.rawAttributes['PRESSURE-1']; }, 'warning:UXML_CII_PROCESS_VALUE_MISSING');
  assert.equal(noP.releaseBlocked, false);
  has((d) => { d.units.weight = 'LB'; }, 'error:UXML_CII_WEIGHT_UNIT_NOT_KG');
  has((d) => { delete d.units.pressure; }, 'warning:UXML_CII_UNIT_ASSUMED');
  has((d) => { find(d, 'P1').rawAttributes.MATERIAL = 'A312-TP316L'; }, 'error:UXML_CII_MATERIAL_NOT_MAPPED');
  assert.match(run1(handDoc()).xmlText, /<MaterialNumber>1<\/MaterialNumber>/);
  has(undefined, 'error:UXML_CII_NODE_NUMBERING_INVALID', { nodeStep: 0 });
  has(undefined, 'error:UXML_CII_NODE_NUMBERING_INVALID', { nodeStep: '-10' });
  has((d) => { d.components.push({ id: 'P9', type: 'PIPE', bore: 150, rawAttributes: { ...PROC, 'CATALOGUE-FIELD-SOURCES': PIPE_CAT } });
    d.anchors.push({ id: 'P9:EP1', componentId: 'P9', role: 'EP1', point: { x: 0, y: 5000, z: 0 } }, { id: 'P9:EP2', componentId: 'P9', role: 'EP2', point: { x: 500, y: 5000, z: 0 } });
    d.ports.push({ id: 'P9:PIPE_END_1', componentId: 'P9', role: 'PIPE_END_1', anchorId: 'P9:EP1', connectsTo: 'ENDPOINT' }, { id: 'P9:PIPE_END_2', componentId: 'P9', role: 'PIPE_END_2', anchorId: 'P9:EP2', connectsTo: 'ENDPOINT' }); }, 'error:UXML_CII_ISLAND');
  // An empty raw attribute does not hide the derived value.
  const derived = run1(handDoc((d) => { const f = find(d, 'F1'); f.rawAttributes.WEIGHT = ''; f.derived = { engineeringAttributes: { WEIGHT: 12 } }; }));
  assert.deepEqual(codesOf(derived), []);
  assert.match(derived.xmlText, /<ComponentType>FLAN<\/ComponentType>\s*<Weight>12<\/Weight>/);
});

test('review r1 M5/M7/M8: restraint directions, support points on the axis, supports in a bend zone', () => {
  const types = (r) => rows(r.xmlText).flatMap((x) => x.restraints.map((s) => `${x.node}:${s.split('@')[0]}`));
  const has = (edit, code) => { const r = run1(handDoc(edit)); assert.ok(codesOf(r).includes(code), `${code}: ${codesOf(r).join()}`); return r; };
  has((d) => { Object.assign(sup(d, 'SR').restraint, { frame: 'GLOBAL', direction: 'X' }); }, 'error:UXML_CII_RESTRAINT_DIRECTION_NOT_WRITTEN');
  has((d) => { Object.assign(sup(d, 'SG').restraint, { frame: 'PIPE', direction: 'AXIAL' }); }, 'error:UXML_CII_RESTRAINT_DIRECTION_NOT_WRITTEN');
  has((d) => { sup(d, 'SR').restraint.stiffness = 5000; }, 'error:UXML_CII_RESTRAINT_STIFFNESS_NOT_WRITTEN');
  const twoWay = run1(handDoc((d) => { Object.assign(sup(d, 'SR').restraint, { frame: 'GLOBAL', direction: 'Z', unilateral: false }); }));
  assert.deepEqual(types(twoWay), ['10:ANC', '20:Z', '60:GUI']); // bare Z = AVEVA up; the engine writes CII Y (code 3)
  // A bottom-of-pipe point is written on the centreline (warned); 3 m off blocks; a wrong station blocks.
  const bop = run1(handDoc((d) => { anc(d, 'SR:SUPPORT_POINT').point.z = -84.15; }));
  assert.deepEqual(codesOf(bop), ['warning:UXML_CII_SUPPORT_POINT_OFF_AXIS']);
  assert.equal(rows(bop.xmlText).find((x) => x.node === 20).pos, '500 0 0');
  has((d) => { anc(d, 'SR:SUPPORT_POINT').point.y = 3000; }, 'error:UXML_CII_SUPPORT_NOT_HOSTED');
  has((d) => { sup(d, 'SR').hostCandidates[0].stationMm = 200; }, 'error:UXML_CII_SUPPORT_STATION_MISMATCH');
  // Bend zone of E1 (radius 200): tangent points (1800,0,0) and (2000,200,0), corner (2000,0,0).
  const addSup = (d, id, host, station, p) => { d.components.push({ id, type: 'SUPPORT', rawAttributes: {} }); d.anchors.push({ id: `${id}:SUPPORT_POINT`, componentId: id, role: 'SUPPORT_POINT', point: { x: p[0], y: p[1], z: p[2] } });
    d.supports.push({ id: `${id}:SUPPORT`, componentId: id, supportAnchorId: `${id}:SUPPORT_POINT`, supportKind: 'REST', hostCandidates: [{ componentId: host, stationMm: station }], restraint: { kind: 'REST', unilateral: true } }); };
  has((d) => addSup(d, 'SZ', 'P2', 800, [1900, 0, 0]), 'error:UXML_CII_POINT_IN_BEND');
  has((d) => addSup(d, 'SZ', 'P3', 100, [2000, 100, 0]), 'error:UXML_CII_POINT_IN_BEND');
  const onCorner = run1(handDoc((d) => addSup(d, 'SZ', 'P2', 900, [2000, 0, 0])));
  assert.deepEqual(codesOf(onCorner), []);
  assert.deepEqual(types(onCorner), ['10:ANC', '20:+Y', '50:+Y', '60:GUI']);
  const atTangent = run1(handDoc((d) => addSup(d, 'SZ', 'P2', 700, [1800, 0, 0])));
  assert.deepEqual(codesOf(atTangent), []);
});

// ---------- round 2 review ----------
const python = spawnSync('python', ['--version'], { encoding: 'utf8' }).status === 0 ? 'python' : null;
/** Runs the PSI XML through XML->CII(2019) (as the app does with createEnrichedXml false) and reads the CII back. */
function ciiOf(xmlText) {
  const dir = mkdtempSync(join(tmpdir(), 'uxml-cii-'));
  const xml = join(dir, 'm.psi.xml'); const cii = join(dir, 'm.cii');
  writeFileSync(xml, xmlText);
  const run = spawnSync(python, [join(root, 'converters/scripts/xml_to_cii2019_contracted_direction.py'), '--input', xml, '--output', cii, '--coords-mode', 'first', '--weight-scale', '10'], { encoding: 'utf8', maxBuffer: 1 << 26, env: engineEnv(dir) });
  assert.equal(run.status, 0, run.stderr.split('\n').slice(-4).join('\n'));
  const lines = readFileSync(cii, 'utf8').split(/\r?\n/);
  const section = (name) => { const i = lines.indexOf(`#$ ${name}`); return lines.slice(i + 1, lines.findIndex((l, k) => k > i && l.startsWith('#$'))); };
  const block = section('ELEMENTS');
  const els = [];
  for (let i = 0; i < block.length; i += 15) {
    const v = block[i].trim().split(/\s+/).map(Number);
    const [wall, insul, ca] = block[i + 1].trim().split(/\s+/).map(Number);
    const fluidDensityKgM3 = Number(block[i + 5].trim().split(/\s+/)[1]) * 1e6;
    els.push({ v, wall, od: v[5], ca, insul, fluidDensityKgM3 });
  }
  const restraints = section('RESTRANT').map((l) => l.trim().split(/\s+/)).filter((v) => v.length === 6 && +v[0] > 0 && +v[1] > 0).map((v) => `${+v[0]}:${+v[1]}`);
  const rigid = section('RIGID').map((l) => +l.trim().split(/\s+/)[0]);
  return { els, restraints, rigid };
}

test('review r2 NB1/NB2 through the engine: start anchor kept, two-way rest vertical, line stop', { skip: !python && 'python not found' }, () => {
  const hand = ciiOf(run1(handDoc()).xmlText);
  assert.deepEqual(hand.restraints, ['10:1', '20:14', '60:8']);
  assert.deepEqual(hand.rigid, [100]);
  const twoWay = ciiOf(run1(handDoc((d) => { Object.assign(sup(d, 'SR').restraint, { frame: 'GLOBAL', direction: 'Z', unilateral: false }); })).xmlText);
  assert.deepEqual(twoWay.restraints, ['10:1', '20:3', '60:8']); // CII Y (3), vertical
  const lim = ciiOf(run1(handDoc((d) => { Object.assign(sup(d, 'SG').restraint, { kind: 'LINESTOP' }); sup(d, 'SG').supportKind = 'LINESTOP'; })).xmlText);
  assert.deepEqual(lim.restraints, ['10:1', '20:14', '60:9']);
  // Document order no longer decides whether the anchor survives: P3 listed first starts the walk there.
  const flipped = run1(handDoc((d) => { const i = d.components.findIndex((c) => c.id === 'P3'); d.components.unshift(...d.components.splice(i, 1));
    find(d, 'P3').bore = 200; addSupport(d, 'SE', 'ANCHOR', 'P3', 1500, [2000, 1500, 0]); }));
  assert.deepEqual(codesOf(flipped), []);
  const fl = ciiOf(flipped.xmlText);
  assert.ok(fl.restraints.includes(`${rows(flipped.xmlText)[0].node}:1`), fl.restraints.join());
  // The tee model: branch elements carry the branch pipe section, wall and CA.
  const tee = ciiOf(run1(teeDoc()).xmlText);
  const small = tee.els.filter((e) => e.od === 114.3);
  assert.equal(small.length, 3);
  assert.ok(small.every((e) => e.wall === 6.02 && e.ca === 1), JSON.stringify(small));
});
function addSupport(d, id, kind, host, station, p) {
  d.components.push({ id, type: 'SUPPORT', rawAttributes: {} });
  d.anchors.push({ id: `${id}:SUPPORT_POINT`, componentId: id, role: 'SUPPORT_POINT', point: { x: p[0], y: p[1], z: p[2] } });
  d.supports.push({ id: `${id}:SUPPORT`, componentId: id, supportAnchorId: `${id}:SUPPORT_POINT`, supportKind: kind, hostCandidates: [{ componentId: host, stationMm: station }], restraint: { kind, ...(kind === 'REST' ? { unilateral: true } : {}) } });
}

test('review r2 NM1-NM5 and nits: values from the pipe, materials, reducers, flanged ends, weight 0, tolerances', () => {
  const has = (doc, code, opts) => { const r = run1(doc, opts); assert.ok(codesOf(r).includes(code), `${code}: ${codesOf(r).join()}`); return r; };
  // NM1: a flange without CA takes the pipe's (and says so); the pipe span before it keeps CA 1.
  const noCa = has(handDoc((d) => { delete find(d, 'F1').rawAttributes['CORROSION-ALLOWANCE']; }), 'warning:UXML_CII_COMPONENT_VALUES_FROM_PIPE');
  assert.ok([...noCa.xmlText.matchAll(/<CorrosionAllowance>([^<]*)</g)].every((m) => m[1] === '1'));
  // NM2: a later pipe of an unmapped material blocks (every mapped name is material 1 today); spellings of A106-B are read.
  has(handDoc((d) => { find(d, 'P3').rawAttributes.MATERIAL = 'A312-TP316L'; }), 'error:UXML_CII_MATERIAL_NOT_MAPPED');
  for (const m of ['ASTM A106 Grade B', 'SA-106-B', 'A106-B SMLS', 'API 5L-B']) {
    assert.deepEqual(codesOf(run1(handDoc((d) => { for (const c of d.components) c.rawAttributes.MATERIAL = m; }))), [], m);
  }
  // NM3: an equal tee's branch through a reducer, and reducer -> flange -> pipe on a run.
  const SMALL = JSON.stringify({ odMm: { sourceValue: 114.3 }, wallThicknessMm: { sourceValue: 6.02 } });
  const teeRed = run1(teeDoc((d) => {
    Object.assign(find(d, 'T1').rawAttributes, { branchOdMm: 168.3, branchWallThicknessMm: 7.11 }); // an equal tee, as the editor exports it
    Object.assign(find(d, 'F2').rawAttributes, { reducerSmallOdMm: 114.3, reducerSmallWallThicknessMm: 6.02 });
    find(d, 'F2').type = 'REDUCER'; d.ports.filter((p) => p.componentId === 'F2').forEach((p) => { p.role = p.role.replace('FLANGE', 'REDUCER'); p.id = p.id.replace('FLANGE', 'REDUCER'); });
    d.ports.find((p) => p.id === 'T1:TEE_BRANCH_OUT').connectsTo = 'F2:REDUCER_END_1'; d.ports.find((p) => p.id === 'P5:PIPE_END_1').connectsTo = 'F2:REDUCER_END_2';
  }));
  assert.deepEqual(codesOf(teeRed), []);
  assert.match(teeRed.xmlText.split('<Branch>')[2], /<ComponentType>REDU<\/ComponentType>[\s\S]*<OutsideDiameter>168\.3<\/OutsideDiameter>[\s\S]*<OutsideDiameter>114\.3<\/OutsideDiameter>/);
  const redFlange = run1(handDoc((d) => {
    d.components.push({ id: 'R1', type: 'REDUCER', bore: 150, pipelineRef: 'HAND', rawAttributes: { ...PROC } });
    d.anchors.push({ id: 'R1:EP1', componentId: 'R1', role: 'EP1', point: { x: 2000, y: 1500, z: 0 } }, { id: 'R1:EP2', componentId: 'R1', role: 'EP2', point: { x: 2000, y: 1650, z: 0 } });
    d.ports.find((p) => p.id === 'P3:PIPE_END_2').connectsTo = 'R1:REDUCER_END_1';
    d.ports.push({ id: 'R1:REDUCER_END_1', componentId: 'R1', role: 'REDUCER_END_1', anchorId: 'R1:EP1', connectsTo: 'P3:PIPE_END_2' }, { id: 'R1:REDUCER_END_2', componentId: 'R1', role: 'REDUCER_END_2', anchorId: 'R1:EP2', connectsTo: 'F9:FLANGE_END_1' });
    d.components.push({ id: 'F9', type: 'FLANGE', bore: 100, pipelineRef: 'HAND', rawAttributes: { ...PROC, WEIGHT: 4 } });
    d.anchors.push({ id: 'F9:EP1', componentId: 'F9', role: 'EP1', point: { x: 2000, y: 1650, z: 0 } }, { id: 'F9:EP2', componentId: 'F9', role: 'EP2', point: { x: 2000, y: 1750, z: 0 } });
    d.ports.push({ id: 'F9:FLANGE_END_1', componentId: 'F9', role: 'FLANGE_END_1', anchorId: 'F9:EP1', connectsTo: 'R1:REDUCER_END_2' }, { id: 'F9:FLANGE_END_2', componentId: 'F9', role: 'FLANGE_END_2', anchorId: 'F9:EP2', connectsTo: 'P8:PIPE_END_1' });
    d.components.push({ id: 'P8', type: 'PIPE', bore: 100, pipelineRef: 'HAND', rawAttributes: { ...PROC, 'CATALOGUE-FIELD-SOURCES': SMALL } });
    d.anchors.push({ id: 'P8:EP1', componentId: 'P8', role: 'EP1', point: { x: 2000, y: 1750, z: 0 } }, { id: 'P8:EP2', componentId: 'P8', role: 'EP2', point: { x: 2000, y: 2500, z: 0 } });
    d.ports.push({ id: 'P8:PIPE_END_1', componentId: 'P8', role: 'PIPE_END_1', anchorId: 'P8:EP1', connectsTo: 'F9:FLANGE_END_2' }, { id: 'P8:PIPE_END_2', componentId: 'P8', role: 'PIPE_END_2', anchorId: 'P8:EP2', connectsTo: 'ENDPOINT' });
  }));
  assert.deepEqual(codesOf(redFlange), []);
  // NM4: flanges at both open ends (nozzle to nozzle) start and end the line.
  const flanged = run1(handDoc((d) => {
    d.components.push({ id: 'F0', type: 'FLANGE', bore: 200, pipelineRef: 'HAND', rawAttributes: { ...PROC, WEIGHT: 10 } });
    d.anchors.push({ id: 'F0:EP1', componentId: 'F0', role: 'EP1', point: { x: -100, y: 0, z: 0 } }, { id: 'F0:EP2', componentId: 'F0', role: 'EP2', point: { x: 0, y: 0, z: 0 } });
    d.ports.push({ id: 'F0:FLANGE_END_1', componentId: 'F0', role: 'FLANGE_END_1', anchorId: 'F0:EP1', connectsTo: 'ENDPOINT' }, { id: 'F0:FLANGE_END_2', componentId: 'F0', role: 'FLANGE_END_2', anchorId: 'F0:EP2', connectsTo: 'P1:PIPE_END_1' });
    d.ports.find((p) => p.id === 'P1:PIPE_END_1').connectsTo = 'F0:FLANGE_END_2';
    d.supports = d.supports.filter((s) => s.componentId !== 'SA'); d.components = d.components.filter((c) => c.id !== 'SA');
  }));
  assert.deepEqual(codesOf(flanged), []);
  assert.deepEqual(rows(flanged.xmlText).slice(0, 3).map((x) => [x.type, x.ep, x.node, x.pos]), [['BRAN', 1, 10, '-100 0 0'], ['FLAN', 1, -1, '-100 0 0'], ['FLAN', 2, 20, '0 0 0']]);
  if (python) assert.deepEqual(ciiOf(flanged.xmlText).rigid, [100, 100]); // both flanges weigh in
  // NM5: a flange of weight 0 blocks; a gasket may weigh 0.
  has(handDoc((d) => { find(d, 'F1').rawAttributes.WEIGHT = 0; }), 'error:UXML_CII_RIGID_WEIGHT_ZERO');
  // N-a: 0.1 mm off line is not a corner; N-b: a radius that does not fit the tangent points blocks.
  assert.deepEqual(codesOf(run1(straight((d) => { anc(d, 'P3:EP2').point.y = 0.1; }))), []);
  has(handDoc((d) => { find(d, 'E1').rawAttributes['BEND-RADIUS-MM'] = 500; }), 'error:UXML_CII_ELBOW_GEOMETRY');
  has(handDoc((d) => { anc(d, 'E1:EP1').point.y = 50; }), 'error:UXML_CII_ELBOW_GEOMETRY');
  // N-c: a REST with no one-way flag is named; N-e: gaps need lengths in mm.
  has(handDoc((d) => { delete sup(d, 'SR').restraint.unilateral; }), 'warning:UXML_CII_REST_ASSUMED_ONE_WAY');
  has(handDoc((d) => { d.units.length = 'IN'; }), 'error:UXML_CII_UNITS_NOT_MM');
});

// ---------- round 3 review ----------
const S114 = JSON.stringify({ odMm: { sourceValue: 114.3 }, wallThicknessMm: { sourceValue: 6.02 } });
const S60 = JSON.stringify({ odMm: { sourceValue: 60.3 }, wallThicknessMm: { sourceValue: 3.91 } });
/** A small model from parts; ports name their partner as "<id>:<ROLE>". */
function model(build) {
  const d = { header: { axes: AXES }, units: { coordinates: 'MM', pressure: 'kPa', temperature: 'C', weight: 'KG' }, components: [], anchors: [], ports: [], supports: [] };
  const h = {
    comp: (id, type, raw = {}, extra = {}) => d.components.push({ id, type, bore: 150, pipelineRef: 'HAND', rawAttributes: { ...PROC, ...raw }, ...extra }),
    anchor: (cid, role, p) => d.anchors.push({ id: `${cid}:${role}`, componentId: cid, role, point: { x: p[0], y: p[1], z: p[2] } }),
    port: (cid, role, anchorRole, to) => d.ports.push({ id: `${cid}:${role}`, componentId: cid, role, anchorId: `${cid}:${anchorRole}`, connectsTo: to }),
    pipe(id, a, b, from, to, cat = PIPE_CAT) { h.comp(id, 'PIPE', { 'CATALOGUE-FIELD-SOURCES': cat }); h.anchor(id, 'EP1', a); h.anchor(id, 'EP2', b); h.port(id, 'PIPE_END_1', 'EP1', from); h.port(id, 'PIPE_END_2', 'EP2', to); },
    two(id, type, a, b, from, to, raw = {}) { h.comp(id, type, raw); h.anchor(id, 'EP1', a); h.anchor(id, 'EP2', b); h.port(id, `${type}_END_1`, 'EP1', from); h.port(id, `${type}_END_2`, 'EP2', to); },
    elbow(id, ep1, cp, ep2, r = 200) { h.comp(id, 'ELBOW', { 'BEND-RADIUS-MM': r }); h.anchor(id, 'EP1', ep1); h.anchor(id, 'CP', cp); h.anchor(id, 'EP2', ep2); },
    tee(id, ep1, cp, ep2, bp, runIn, runOut, branch, raw = {}) { h.comp(id, 'TEE', raw); h.anchor(id, 'EP1', ep1); h.anchor(id, 'CP', cp); h.anchor(id, 'EP2', ep2); h.anchor(id, 'BP', bp); h.port(id, 'TEE_RUN_IN', 'EP1', runIn); h.port(id, 'TEE_RUN_OUT', 'EP2', runOut); h.port(id, 'TEE_BRANCH_OUT', 'BP', branch); },
    support: (id, kind, host, station, p) => addSupport(d, id, kind, host, station, p),
  };
  build(h, d);
  return d;
}

test('review r3 M1/N1: a restrained start keeps its restraint only through straight pipe; else it blocks', () => {
  // M1: an elbow welded straight on the anchored nozzle, a rest on the elbow: no straight pipe for a free node.
  const elbowStart = run1(model((h) => {
    h.pipe('P1', [0, 0, 0], [200, 0, 0], 'ENDPOINT', 'P2:PIPE_END_1'); h.pipe('P2', [200, 0, 0], [200, 2000, 0], 'P1:PIPE_END_2', 'ENDPOINT');
    h.elbow('E1', [0, 0, 0], [200, 0, 0], [200, 200, 0]);
    h.support('SA', 'ANCHOR', 'P1', 0, [0, 0, 0]); h.support('SC', 'REST', 'P1', 200, [200, 0, 0]);
  }));
  assert.ok(codesOf(elbowStart).includes('error:UXML_CII_START_RESTRAINT_CONFLICT'), codesOf(elbowStart).join());
  // N1: a 4 mm stub, then a flange with a rest on its back face: the engine would merge the stub.
  const stub = run1(model((h) => {
    h.pipe('P0', [0, 0, 0], [4, 0, 0], 'ENDPOINT', 'F1:FLANGE_END_1');
    h.two('F1', 'FLANGE', [4, 0, 0], [104, 0, 0], 'P0:PIPE_END_2', 'P1:PIPE_END_1', { WEIGHT: 10 });
    h.pipe('P1', [104, 0, 0], [2000, 0, 0], 'F1:FLANGE_END_2', 'ENDPOINT');
    h.support('SA', 'ANCHOR', 'P0', 0, [0, 0, 0]); h.support('SR', 'REST', 'P1', 0, [104, 0, 0]);
  }));
  assert.ok(codesOf(stub).includes('error:UXML_CII_START_RESTRAINT_CONFLICT'), codesOf(stub).join());
  // A flanged nozzle start with a support right after the flange: the free node would fall in the flange.
  const flangedStart = run1(model((h) => {
    h.two('F0', 'FLANGE', [0, 0, 0], [100, 0, 0], 'ENDPOINT', 'P1:PIPE_END_1', { WEIGHT: 10 });
    h.pipe('P1', [100, 0, 0], [2000, 0, 0], 'F0:FLANGE_END_2', 'ENDPOINT');
    h.support('SR', 'REST', 'P1', 400, [500, 0, 0]);
  }));
  assert.deepEqual(codesOf(flangedStart), []); // no restraint on the start: nothing to keep
});

test('review r3 M2-M5 through the engine: values on the right spans, reducers at nozzles, tee sizes, flanged stubs', { skip: !python && 'python not found' }, () => {
  // M2: pipes insulated 60, the flange states insulation 0 and CA 3: the pipe span before it keeps 60 / 1.
  const ins = run1(handDoc((d) => { for (const c of d.components) c.rawAttributes['INSULATION-THICKNESS'] = 60; Object.assign(find(d, 'F1').rawAttributes, { 'INSULATION-THICKNESS': 0, 'CORROSION-ALLOWANCE': 3 }); }));
  const insCii = ciiOf(ins.xmlText);
  const to = (n) => insCii.els.find((e) => e.v[1] === n);
  assert.deepEqual([to(30).insul, to(30).ca], [60, 1]); // the 500 mm pipe 20 -> 30
  assert.deepEqual([to(40).insul, to(40).ca], [0, 3]); // the flange 30 -> 40
  // M3: pipe -> reducer -> open nozzle flange, and nozzle flange -> reducer (entered at its small end) -> pipe.
  const RS = { reducerSmallOdMm: 114.3, reducerSmallWallThicknessMm: 6.02 };
  const redFlEnd = run1(model((h) => {
    h.pipe('P1', [0, 0, 0], [1000, 0, 0], 'ENDPOINT', 'R1:REDUCER_END_1');
    h.two('R1', 'REDUCER', [1000, 0, 0], [1150, 0, 0], 'P1:PIPE_END_2', 'F1:FLANGE_END_1', RS);
    h.two('F1', 'FLANGE', [1150, 0, 0], [1250, 0, 0], 'R1:REDUCER_END_2', 'ENDPOINT', { WEIGHT: 5 });
  }));
  assert.deepEqual(codesOf(redFlEnd), []);
  assert.deepEqual(ciiOf(redFlEnd.xmlText).els.map((e) => e.od), [168.3, 168.3, 114.3]);
  const flRedStart = run1(model((h) => {
    h.two('F0', 'FLANGE', [-100, 0, 0], [0, 0, 0], 'ENDPOINT', 'R1:REDUCER_END_2', { WEIGHT: 5 });
    h.two('R1', 'REDUCER', [150, 0, 0], [0, 0, 0], 'P1:PIPE_END_1', 'F0:FLANGE_END_2', RS);
    h.pipe('P1', [150, 0, 0], [2000, 0, 0], 'R1:REDUCER_END_1', 'ENDPOINT');
  }));
  assert.deepEqual(codesOf(flRedStart), []);
  assert.deepEqual(ciiOf(flRedStart.xmlText).els.map((e) => e.od), [114.3, 114.3, 168.3]);
  // A stated reducer end that disagrees with the line blocks.
  const wrong = run1(model((h) => {
    h.pipe('P1', [0, 0, 0], [1000, 0, 0], 'ENDPOINT', 'R1:REDUCER_END_1');
    h.two('R1', 'REDUCER', [1000, 0, 0], [1150, 0, 0], 'P1:PIPE_END_2', 'P2:PIPE_END_1', { reducerSmallOdMm: 60.3, reducerSmallWallThicknessMm: 3.91 });
    h.pipe('P2', [1150, 0, 0], [2000, 0, 0], 'R1:REDUCER_END_2', 'ENDPOINT', S114);
  }));
  assert.ok(codesOf(wrong).includes('error:UXML_CII_REDUCER_SECTION_MISMATCH'), codesOf(wrong).join());
  // M4: a tee without a stated branch size, then a branch reducer: blocked, not taken as equal.
  const teeBranchReducer = (teeRaw) => model((h) => {
    h.pipe('P1', [0, 0, 0], [1000, 0, 0], 'ENDPOINT', 'T1:TEE_RUN_IN');
    h.tee('T1', [1000, 0, 0], [1150, 0, 0], [1300, 0, 0], [1150, 150, 0], 'P1:PIPE_END_2', 'P2:PIPE_END_1', 'R1:REDUCER_END_1', teeRaw);
    h.pipe('P2', [1300, 0, 0], [2000, 0, 0], 'T1:TEE_RUN_OUT', 'ENDPOINT');
    h.two('R1', 'REDUCER', [1150, 150, 0], [1150, 250, 0], 'T1:TEE_BRANCH_OUT', 'P5:PIPE_END_1');
    h.pipe('P5', [1150, 250, 0], [1150, 1000, 0], 'R1:REDUCER_END_2', 'ENDPOINT', S60);
  });
  assert.ok(codesOf(run1(teeBranchReducer({}))).includes('error:UXML_CII_BRANCH_SECTION_UNKNOWN'));
  const sized = run1(teeBranchReducer({ branchOdMm: 114.3, branchWallThicknessMm: 6.02 }));
  assert.deepEqual(codesOf(sized), []);
  const sizedEls = ciiOf(sized.xmlText).els;
  assert.ok(sizedEls.some((e) => e.od === 114.3) && sizedEls.some((e) => e.od === 60.3) && !sizedEls.some((e) => e.od === 168.3 && e.v[1] > 30), JSON.stringify(sizedEls.map((e) => [e.v[0], e.v[1], e.od])));
  // A stated tee branch size that disagrees with the branch pipe blocks.
  assert.ok(codesOf(run1(teeDoc((d) => { Object.assign(find(d, 'T1').rawAttributes, { branchOdMm: 168.3, branchWallThicknessMm: 7.11 }); }))).includes('error:UXML_CII_BRANCH_SECTION_MISMATCH'));
  // M5: a tee branch that is only a flange (a vent): the tee's branch size and the header's values.
  const stubTee = run1(teeDoc((d) => {
    Object.assign(find(d, 'T1').rawAttributes, { branchOdMm: 114.3, branchWallThicknessMm: 6.02 });
    d.components = d.components.filter((c) => c.id !== 'P5'); d.anchors = d.anchors.filter((a) => a.componentId !== 'P5'); d.ports = d.ports.filter((p) => p.componentId !== 'P5');
    d.ports.find((p) => p.id === 'F2:FLANGE_END_2').connectsTo = 'ENDPOINT';
  }));
  assert.deepEqual(codesOf(stubTee), ['warning:UXML_CII_BRANCH_VALUES_FROM_HEADER']);
  const stubCii = ciiOf(stubTee.xmlText);
  assert.deepEqual(stubCii.rigid, [50]);
  assert.deepEqual(stubCii.els.filter((e) => e.od === 114.3).map((e) => [e.v[0], e.v[1]]), [[20, 40], [40, 50]]); // tee leg + flange
});

test('review r3 N2-N4: tangents longer than pipes, a turn at a flange, units the file states', async () => {
  // N2: two elbows whose tangents (200 + 200) overlap on a 300 mm pipe.
  const close = run1(model((h) => {
    h.pipe('P1', [0, 0, 0], [1000, 0, 0], 'ENDPOINT', 'P2:PIPE_END_1');
    h.pipe('P2', [1000, 0, 0], [1000, 300, 0], 'P1:PIPE_END_2', 'P3:PIPE_END_1');
    h.pipe('P3', [1000, 300, 0], [2000, 300, 0], 'P2:PIPE_END_2', 'ENDPOINT');
    h.elbow('E1', [800, 0, 0], [1000, 0, 0], [1000, 200, 0]); h.elbow('E2', [1000, 100, 0], [1000, 300, 0], [1200, 300, 0]);
  }));
  assert.ok(codesOf(close).includes('error:UXML_CII_ELBOW_GEOMETRY'), codesOf(close).join());
  // Close-coupled elbows that fit exactly (400 mm) are fine.
  const fit = run1(model((h) => {
    h.pipe('P1', [0, 0, 0], [1000, 0, 0], 'ENDPOINT', 'P2:PIPE_END_1');
    h.pipe('P2', [1000, 0, 0], [1000, 400, 0], 'P1:PIPE_END_2', 'P3:PIPE_END_1');
    h.pipe('P3', [1000, 400, 0], [2000, 400, 0], 'P2:PIPE_END_2', 'ENDPOINT');
    h.elbow('E1', [800, 0, 0], [1000, 0, 0], [1000, 200, 0]); h.elbow('E2', [1000, 200, 0], [1000, 400, 0], [1200, 400, 0]);
  }));
  assert.deepEqual(codesOf(fit), []);
  // A 5-degree elbow with coordinates rounded to 0.01 mm is not a kink (the run direction is used, not the 10 mm tangent).
  const r2 = (v) => Math.round(v * 100) / 100;
  const deg = 5 * Math.PI / 180; const T = 228.6 * Math.tan(deg / 2);
  const small = run1(model((h) => {
    h.pipe('P1', [0, 0, 0], [1000, 0, 0], 'ENDPOINT', 'P2:PIPE_END_1');
    h.pipe('P2', [1000, 0, 0], [r2(1000 + 2000 * Math.cos(deg)), r2(2000 * Math.sin(deg)), 0], 'P1:PIPE_END_2', 'ENDPOINT');
    h.elbow('E1', [r2(1000 - T), 0, 0], [1000, 0, 0], [r2(1000 + T * Math.cos(deg)), r2(T * Math.sin(deg)), 0], 228.6);
  }));
  assert.deepEqual(codesOf(small), []);
  // N3: a turn across a flange with no elbow.
  const kink = run1(model((h) => {
    h.pipe('P1', [0, 0, 0], [1000, 0, 0], 'ENDPOINT', 'F1:FLANGE_END_1');
    h.two('F1', 'FLANGE', [1000, 0, 0], [1100, 0, 0], 'P1:PIPE_END_2', 'P2:PIPE_END_1', { WEIGHT: 10 });
    h.pipe('P2', [1100, 0, 0], [1100, 1000, 0], 'F1:FLANGE_END_2', 'ENDPOINT');
  }));
  assert.ok(codesOf(kink).includes('error:UXML_CII_CORNER_WITHOUT_ELBOW'), codesOf(kink).join());
  // N4: the reader fills unit defaults, so the app passes the units the file states.
  const { getConverterById } = await imp('tabs/model-converters/converter-registry.js');
  const conv = getConverterById('uxml_cii');
  const text = readFileSync(WT01, 'utf8').replace('&quot;pressure&quot;:&quot;kPa&quot;,', '');
  const out = await conv.run({ inputFiles: [{ role: 'primary', name: 'WT01_C2.uxml', bytes: new TextEncoder().encode(text) }], options: { ...conv.defaults } });
  const audit = JSON.parse(out.outputs.find((o) => o.name.endsWith('.audit.json')).text);
  assert.ok(audit.diagnostics.some((d) => d.code === 'UXML_CII_UNIT_ASSUMED' && /pressure/.test(d.message)));
});

function wt01Doc() {
  // Hash with CR removed: a Windows checkout (core.autocrlf) adds CR to the stored LF bytes.
  const text = readFileSync(WT01, 'utf8').replace(/\r/g, '');
  assert.equal(createHash('sha256').update(text, 'utf8').digest('hex'), WT01_SHA256, 'WT01_C2 fixture changed');
  return fromUxmlXml(text);
}

test('WT01_C2 editor export: every component placed; spring blocks by default', () => {
  const doc = wt01Doc();
  const blocked = convertUxmlToPsiXml(doc, { sourceName: 'WT01_C2.uxml' });
  assert.equal(blocked.releaseBlocked, true);
  assert.deepEqual(blocked.diagnostics.filter((d) => d.severity === 'error').map((d) => `${d.code}:${d.uxmlId}`), ['UXML_CII_RESTRAINT_KIND_NOT_WRITTEN:S-06']);

  const r = convertUxmlToPsiXml(doc, { sourceName: 'WT01_C2.uxml', allowUnwrittenSprings: true });
  assert.equal(r.releaseBlocked, false);
  assert.deepEqual(r.summary, { components: 36, placedComponents: 36, branches: 4, rows: 52, numberedRows: 31, restraints: 11, errors: 0, warnings: 8 });
  // Warnings name what is not carried in full: olet export, olet + 2 gasket weights, the spring, insulation density.
  // The editor does not state the vertical axis (header.axes) yet.
  assert.deepEqual(r.diagnostics.map((d) => d.code).sort(), ['UXML_CII_AXES_NOT_STATED', 'UXML_CII_INSULATION_DENSITY_REPLACED', 'UXML_CII_MATERIAL_GENERIC', 'UXML_CII_OLET_READ_FROM_EP1_EP2', 'UXML_CII_RESTRAINT_KIND_NOT_WRITTEN',
    'UXML_CII_WEIGHT_NOT_CARRIED', 'UXML_CII_WEIGHT_NOT_CARRIED', 'UXML_CII_WEIGHT_NOT_CARRIED']);
  assert.equal((r.xmlText.match(/<MaterialNumber>1<\/MaterialNumber>/g) || []).length, 4);
  const traced = new Set(r.trace.map((x) => x.uxmlId));
  for (const c of doc.components) assert.ok(traced.has(c.id), `trace lacks ${c.id}`);
  const olet = r.trace.find((x) => x.uxmlType === 'OLET');
  assert.equal(olet.position, '3000 5500 4000');
  assert.match(olet.note, / at 848 mm$/);
  assert.match(r.trace.find((x) => x.uxmlId === 'RED1').note, /alpha 9\.487 deg/);
  // The tee and olet branches start at their centre node.
  const names = [...r.xmlText.matchAll(/<Branchname>([^<]*)</g)].map((m) => m[1]);
  assert.deepEqual(names, ['/WT01-A/B1', '/WT01-B1/B2', '/WT01-A/B3', '/WT01-B2/B4']);
});

test('WT01_C2 through the XML->CII(2019) engine: CII nodes sit on the UXML points', { skip: !python && 'python not found' }, () => {
  const r = convertUxmlToPsiXml(wt01Doc(), { sourceName: 'WT01_C2.uxml', allowUnwrittenSprings: true, dateTime: 'x' });
  const dir = mkdtempSync(join(tmpdir(), 'uxml-cii-'));
  const xml = join(dir, 'wt01.psi.xml'); const cii = join(dir, 'wt01.cii');
  writeFileSync(xml, r.xmlText);
  const run = spawnSync(python, [join(root, 'converters/scripts/xml_to_cii2019_contracted_direction.py'), '--input', xml, '--output', cii, '--coords-mode', 'first', '--weight-scale', '10'], { encoding: 'utf8', maxBuffer: 1 << 26, env: engineEnv(dir) });
  assert.equal(run.status, 0, run.stderr.split('\n').slice(-4).join('\n'));
  assert.ok(existsSync(cii));
  const lines = readFileSync(cii, 'utf8').split(/\r?\n/);
  const block = lines.slice(lines.indexOf('#$ ELEMENTS') + 1, lines.findIndex((l, i) => i > lines.indexOf('#$ ELEMENTS') && l.startsWith('#$')));
  const els = [];
  for (let i = 0; i < block.length; i += 15) { const v = block[i].trim().split(/\s+/).map(Number); els.push(v.slice(0, 5)); }
  assert.equal(els.length, 25);
  // Rebuild node points from element deltas; CAESAR is Y-up: (X, Y, Z) = (E, U, -N).
  const psi = new Map(rows(r.xmlText).filter((x) => x.node > 0).map((x) => [x.node, x.pos.split(' ').map(Number)]));
  const pos = new Map([[els[0][0], psi.get(els[0][0])]]);
  for (let pass = 0; pass < 5; pass += 1) {
    for (const [f, t, dx, dy, dz] of els) {
      const d = [dx, -dz, dy];
      if (pos.has(f) && !pos.has(t)) pos.set(t, pos.get(f).map((v, j) => v + d[j]));
      if (pos.has(t) && !pos.has(f)) pos.set(f, pos.get(t).map((v, j) => v - d[j]));
    }
  }
  assert.equal(pos.size, 26);
  for (const [n, p] of pos) assert.ok(p.every((v, j) => Math.abs(v - psi.get(n)[j]) < 0.01), `node ${n} moved: ${p} vs ${psi.get(n)}`);
  // Restraints: node -> CAESAR type code (1 ANC, 8 GUI, 9 LIM, 14 +Y).
  const ri = lines.indexOf('#$ RESTRANT');
  const rs = lines.slice(ri + 1, lines.findIndex((l, i) => i > ri && l.startsWith('#$')))
    .map((l) => l.trim().split(/\s+/)).filter((v) => v.length === 6 && +v[0] > 0 && +v[1] > 0)
    .map((v) => `${+v[0]}:${+v[1]}:K${+v[2]}:g${+v[3]}:mu${+v[4]}`);
  const K = 'K1751270000000';
  assert.deepEqual(rs, [`10:1:${K}:g0:mu0`, `80:14:${K}:g0:mu0.3`, `100:8:${K}:g0:mu0.3`, `120:14:${K}:g0:mu0.3`, `160:9:${K}:g0:mu0.3`, `200:1:${K}:g0:mu0`,
    `210:14:${K}:g0:mu0.3`, `210:8:${K}:g3:mu0.3`, `240:1:${K}:g0:mu0`, `260:14:${K}:g0:mu0.3`, `270:8:${K}:g0:mu0.3`]);
  // RIGID weights (N = kg x 10): inlet flange, valve (gasket span merged in by the engine), outlet flange.
  const gi = lines.indexOf('#$ RIGID');
  const rigid = lines.slice(gi + 1, lines.findIndex((l, i) => i > gi && l.startsWith('#$'))).map((l) => +l.trim().split(/\s+/)[0]);
  assert.deepEqual(rigid, [177, 1440, 177]);
  const syntax = join(dir, 'syntax.json');
  assert.equal(spawnSync(python, [join(root, 'converters/scripts/cii_syntax_check_2019.py'), '--input', cii, '--output', syntax], { encoding: 'utf8', env: engineEnv(dir) }).status, 0);
  const report = JSON.parse(readFileSync(syntax, 'utf8'));
  assert.equal(report.ok, true); assert.deepEqual(report.errors, []);
});

test('registry: "UXML <-> CII" sits after XML->CII(2019); a .cii input goes to CII -> UXML', async () => {
  const { CONVERTERS, getConverterById } = await imp('tabs/model-converters/converter-registry.js');
  const ids = CONVERTERS.map((c) => c.id);
  assert.equal(ids[ids.indexOf('uxml_cii') - 1], 'xml_to_cii');
  assert.equal(ids[ids.indexOf('uxml_cii') + 1], 'uxml_cii_v14');
  const conv = getConverterById('uxml_cii');
  assert.equal(conv.label, 'UXML <-> CII');
  assert.equal(conv.group, 'CAESAR II');
  const adapter = readFileSync(join(root, 'tabs/model-converters/legacy-adapter.js'), 'utf8');
  assert.match(adapter, /'xml_to_cii',\r?\n  'uxml_cii',\r?\n  'uxml_cii_v14',\r?\n  'cii_syntax_check_2019',/);
  const notCii = await conv.run({ inputFiles: [{ role: 'primary', name: 'a.cii', bytes: new TextEncoder().encode('#$ VERSION\n') }], options: {} });
  assert.deepEqual([notCii.blocked, JSON.parse(notCii.outputs[0].text).direction], [true, 'CII -> UXML']);
  const blocked = await conv.run({ inputFiles: [{ role: 'primary', name: 'WT01_C2.uxml', bytes: readFileSync(WT01) }], options: { ...conv.defaults } });
  assert.equal(blocked.ok, false);
  assert.deepEqual(blocked.outputs.map((o) => o.name), ['WT01_C2_uxml_cii.audit.json', 'WT01_C2_uxml_cii.trace.csv']);
  assert.equal(JSON.parse(blocked.outputs[0].text).diagnostics.filter((d) => d.severity === 'error')[0].uxmlId, 'S-06');
});

test('registry success path (review r1 B1/N7): the worker gets the UXML values, not enrichment defaults', async () => {
  const { getConverterById } = await imp('tabs/model-converters/converter-registry.js');
  const conv = getConverterById('uxml_cii');
  const jobs = [];
  const workerRunner = { runJob: async (job) => { jobs.push(job); return { outputs: [{ name: 'WT01_C2_uxml.cii', text: '#$ VERSION' }, { name: 'extra.log', text: '' }] }; } };
  const input = [{ role: 'primary', name: 'WT01_C2.uxml', bytes: readFileSync(WT01) }];
  const ok = await conv.run({ inputFiles: input, options: { ...conv.defaults, allowUnwrittenSprings: true }, workerRunner, setStatus: () => {} });
  assert.equal(ok.ok, true); assert.equal(ok.blocked, false);
  assert.deepEqual(ok.outputs.map((o) => o.name), ['WT01_C2_uxml.cii', 'WT01_C2_uxml.psi.xml', 'WT01_C2_uxml_cii.trace.csv', 'WT01_C2_uxml_cii.audit.json', 'extra.log']);
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].converterId, 'xml_to_cii');
  assert.equal(jobs[0].options.createEnrichedXml, false);
  const sent = new TextDecoder().decode(jobs[0].inputFiles[0].bytes);
  assert.equal(sent, ok.outputs[1].text, 'the worker gets the PSI XML unchanged');
  const first = sent.split('<Branch>')[1];
  for (const re of [/<Pressure1>1500<\/Pressure1>/, /<Temperature1>250<\/Temperature1>/, /<FluidDensity>1000<\/FluidDensity>/, /<WallThickness>8\.18<\/WallThickness>/, /<CorrosionAllowance>1\.5<\/CorrosionAllowance>/]) assert.match(first, re);
  const none = await conv.run({ inputFiles: input, options: { ...conv.defaults, allowUnwrittenSprings: true }, workerRunner: { runJob: async () => ({ outputs: [] }) }, setStatus: () => {} });
  assert.equal(none.ok, false); assert.equal(none.blocked, true);
});

// ---------- what stage 2 added applies only to UXML read from a CII ----------
test('editor UXML: the additions for UXML read from a CII stay off', () => {
  const geometryOnly = (d) => { const c = find(d, 'P2'); c.rawAttributes['CATALOGUE-FIELD-SOURCES'] = ''; c.derived = { engineeringGeometry: { odMm: 168.3, wallThicknessMm: 7.11 } }; };
  const onFace = (d) => { anc(d, 'SR:SUPPORT_POINT').point.x = 1000; sup(d, 'SR').hostCandidates = [{ componentId: 'F1', stationMm: 0 }]; };
  const axis = (d) => { Object.assign(sup(d, 'SR').restraint, { kind: 'RESTRAINT', frame: 'GLOBAL', direction: 'X', unilateral: false }); };
  const cases = [[geometryOnly, 'P2', 'error:UXML_CII_PIPE_OD_MISSING'], [onFace, 'SR', 'error:UXML_CII_SUPPORT_NOT_HOSTED'], [axis, 'SR', 'error:UXML_CII_RESTRAINT_KIND_NOT_WRITTEN']];
  for (const [edit, id, code] of cases) {
    assert.ok(codesOf(run1(handDoc(edit))).includes(code), code);
    // The same model marked as read from a CII is written.
    const marked = run1(handDoc((d) => { edit(d); find(d, id).rawAttributes = { ...find(d, id).rawAttributes, 'CII-ELEMENT-TYPE': 'X' }; }));
    assert.equal(marked.releaseBlocked, false, codesOf(marked).join());
  }
  // A support that names a flange first and a pipe second still goes on the pipe.
  const both = run1(handDoc((d) => { anc(d, 'SR:SUPPORT_POINT').point.x = 1000; sup(d, 'SR').hostCandidates = [{ componentId: 'F1' }, { componentId: 'P1', stationMm: 1000 }]; }));
  assert.equal(both.trace.find((x) => x.uxmlId === 'SR').psiType, 'ATTA');
  // A port role only a rigid read from a CII has does not let an editor's UNKNOWN component through.
  const unknown = (d) => { const c = find(d, 'F1'); c.type = 'UNKNOWN'; d.ports.filter((p) => p.componentId === 'F1').forEach((p, i) => { p.role = `RIGID_END_${i + 1}`; }); };
  assert.equal(run1(handDoc(unknown)).releaseBlocked, true);
  // Material numbers are written per branch, not per node.
  assert.doesNotMatch(run1(handDoc()).xmlText, /<MaterialCode>/);
  // Rigid weight and tee description: kg as stated, and no TEEDESC.
  assert.match(run1(handDoc()).xmlText, /<ComponentType>FLAN<\/ComponentType>\s*<Weight>10<\/Weight>/);
  assert.doesNotMatch(run1(teeDoc()).xmlText, /TEEDESC/);
});
test('all nine temperature and pressure cases are written (editor UXML too)', () => {
  const r = run1(handDoc((d) => { for (const c of d.components) Object.assign(c.rawAttributes, { 'TEMPERATURE-2': 180, 'TEMPERATURE-9': -20, 'PRESSURE-3': 750 }); }));
  assert.deepEqual(codesOf(r), []);
  for (const t of ['<Temperature1>200<', '<Temperature2>180<', '<Temperature3>-100000<', '<Temperature9>-20<', '<Pressure1>1000<', '<Pressure2>0<', '<Pressure3>750<']) assert.ok(r.xmlText.includes(t), t);
  const varies = run1(handDoc((d) => { find(d, 'P3').rawAttributes['TEMPERATURE-2'] = 90; }));
  assert.deepEqual(codesOf(varies), ['warning:UXML_CII_PROCESS_VARIES']);
  const text = run1(handDoc((d) => { Object.assign(find(d, 'P1').rawAttributes, { 'TEMPERATURE-2': '309 C', 'PRESSURE-2': '12 bar' }); }));
  assert.match(text.diagnostics.find((d) => d.code === 'UXML_CII_PROCESS_VALUE_UNREADABLE').message, /^2 .*P1 TEMPERATURE-2 "309 C", P1 PRESSURE-2 "12 bar"/);
});

test('review r4 M2 through the engine: editor flanges keep their weight next to a thin gasket', { skip: !python && 'python not found' }, () => {
  // P1 2000 mm, flange 100 mm of 30 kg, gasket 3 mm; then an open end, or a pipe with a rest at once.
  const doc = (gasketKg, after, flange = true) => {
    const d = handDoc((h) => { for (const k of ['components', 'anchors', 'ports', 'supports']) h[k] = []; });
    const two = (id, type, a, b, from, to, raw = {}) => {
      const E = { PIPE: 'PIPE_END', FLANGE: 'FLANGE_END', GASKET: 'GASKET_END' }[type];
      d.components.push({ id, type, bore: 150, pipelineRef: 'HAND', rawAttributes: { ...PROC, ...(type === 'PIPE' ? { 'CATALOGUE-FIELD-SOURCES': PIPE_CAT } : {}), ...raw } });
      [[1, a, from], [2, b, to]].forEach(([i, x, link]) => { d.anchors.push({ id: `${id}:EP${i}`, componentId: id, role: `EP${i}`, point: { x, y: 0, z: 0 } }); d.ports.push({ id: `${id}:${E}_${i}`, componentId: id, role: `${E}_${i}`, anchorId: `${id}:EP${i}`, connectsTo: link }); });
    };
    two('P1', 'PIPE', 0, 2000, 'ENDPOINT', flange ? 'F1:FLANGE_END_1' : 'G1:GASKET_END_1');
    if (flange) two('F1', 'FLANGE', 2000, 2100, 'P1:PIPE_END_2', 'G1:GASKET_END_1', { WEIGHT: 30 });
    two('G1', 'GASKET', flange ? 2100 : 2000, flange ? 2103 : 2003, flange ? 'F1:FLANGE_END_2' : 'P1:PIPE_END_2', after ? 'P2:PIPE_END_1' : 'ENDPOINT', { WEIGHT: gasketKg });
    if (after) { two('P2', 'PIPE', 2103, 4000, 'G1:GASKET_END_2', 'ENDPOINT'); d.components.push({ id: 'S1', type: 'SUPPORT', rawAttributes: {} }); d.anchors.push({ id: 'S1:P', componentId: 'S1', role: 'SUPPORT_POINT', point: { x: 2103, y: 0, z: 0 } }); d.supports.push({ componentId: 'S1', supportAnchorId: 'S1:P', supportKind: 'REST', hostCandidates: [{ componentId: 'P2', stationMm: 0 }], restraint: { kind: 'REST', frame: 'GLOBAL', direction: 'Z', unilateral: true } }); }
    return d;
  };
  for (const kg of [0, 0.5]) for (const after of [false, true]) {
    const r = convertUxmlToPsiXml(doc(kg, after), { dateTime: 'x' });
    assert.deepEqual(codesOf(r), kg ? ['warning:UXML_CII_WEIGHT_NOT_CARRIED'] : []);
    const c = ciiOf(r.xmlText);
    assert.deepEqual([kg, after, c.rigid], [kg, after, [300]]);
  }
  // A pipe that ends in a thin gasket stays a pipe.
  assert.deepEqual(ciiOf(convertUxmlToPsiXml(doc(0.5, false, false), { dateTime: 'x' }).xmlText).rigid, []);
});

test('review r4: branch-owned process data that differs along an editor line is named', () => {
  for (const key of ['CORROSION-ALLOWANCE', 'INSULATION-THICKNESS']) {
    const r = run1(handDoc((d) => { find(d, 'P2').rawAttributes[key] = 7; }));
    assert.equal(r.diagnostics.filter((d) => d.code === 'UXML_CII_PROCESS_VARIES').length, 1, key);
  }
});

test('an editor pipe density edit survives on both segments divided by a support', { skip: !python && 'python not found' }, () => {
  const r = run1(handDoc((d) => { find(d, 'P3').rawAttributes['FLUID-DENSITY-KG-M3'] = 1000; }));
  assert.equal(r.releaseBlocked, false);
  assert.ok(!r.diagnostics.some((entry) => entry.code === 'UXML_CII_PROCESS_VARIES'));
  const result = ciiOf(r.xmlText);
  assert.deepEqual(result.els.map((e) => e.fluidDensityKgM3), [900, 900, 900, 900, 900, 1000, 1000]);
  assert.deepEqual(result.els.filter((e) => e.fluidDensityKgM3 === 1000).map((e) => e.v.slice(0,2)), [[50,60],[60,70]]);
});

test('conflicting editor pipe and elbow densities on a single neutral element block export', () => {
  const r = run1(handDoc((d) => { find(d, 'P2').rawAttributes['FLUID-DENSITY-KG-M3'] = 1000; }));
  assert.equal(r.releaseBlocked, true);
  assert.ok(r.diagnostics.some((entry) => entry.code === 'UXML_CII_BEND_FLUID_DENSITY_CONFLICT'));
});

test('docs mirror carries the same converter files', () => {
  for (const rel of ['converters/uxml-cii/uxml-to-psi-xml.js', 'tabs/model-converters/converters/uxml-to-cii.js', 'tabs/model-converters/converter-registry.js', 'tabs/model-converters/legacy-adapter.js', 'converters/scripts/xml_to_cii2019_contracted_direction.py']) {
    const a = readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');
    const b = readFileSync(join(root, 'docs', rel), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(a, b, `docs/${rel} differs`);
  }
});
