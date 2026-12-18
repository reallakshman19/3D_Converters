// UXML <-> CII stage 2 (CII -> UXML): the CII reader, the model -> UXML rules, the UXML writer,
// the stage 1 additions for UXML read from a CII, and the round trips through XML->CII(2019):
//   A: WT01_C2 UXML -> CII -> UXML (with and without the stage 1 trace);
//   B: CII -> UXML -> CII on RMS-BLOW-1 and BM2 (public benchmarks; XML->CII(2019) outputs
//      copied from XCU fixtures ciifr-property-transfer/RMS-BLOW-1.step10.cii and
//      uxml-v2-transfer/BM2-on/step10.cii at b3527bda, with the header user name blanked).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const imp = (rel) => import(pathToFileURL(join(root, rel)).href);
const { readCii } = await imp('converters/uxml-cii/cii-reader.js');
const { convertCiiToUxml, convertCiiTextToUxml, parseStage1Trace } = await imp('converters/uxml-cii/cii-to-uxml.js');
const { toUxmlXml } = await imp('converters/uxml-cii/uxml-writer.js');
const { convertUxmlToPsiXml, uxmlPsiTraceToCsv } = await imp('converters/uxml-cii/uxml-to-psi-xml.js');
const { fromUxmlXml } = await imp('vendor/from-uxml-xml.js');
const { validateUxmlDocument } = await imp('vendor/UxmlValidationGate.js');
const H = await imp('tests/helpers/cii-roundtrip.mjs');
const python = H.findPython();
const FIX = (name) => join(root, 'tests/fixtures/uxml-cii', name);

// ---------- a small CAESAR II neutral file builder (the layout XML->CII(2019) writes) ----------
const row = (vals) => vals.map((v, i) => String(v).padStart(i === 0 ? 15 : 13)).join('');
const text100 = (t = '') => `${''.padStart(7)}${String(t.length).padStart(5)} ${t}`;
const SI_UNITS = [
  '        25.4000      4.44822     0.453592     0.112985     0.112985      6.89476',
  '       0.555556     -17.7778      6.89476      6.89476 2.768000E-02 2.768000E-02',
  '   2.768000E-02      1.75127     0.112985      1.75127      1.00000      6.89476',
  '   2.540000E-02      25.4000      25.4000      25.4000',
  '  SI (mm)        ', '  on ', '  mm.', '  N. ', '  Kg.', '  N.m.  ', '  N.m.. ', '  KPa       ', '  C', '  C', '  KPa       ', '  KPa       ',
  '  kg.cu.cm. ', '  kg.cu.cm. ', '  kg.cu.cm. ', '  N./cm. ', '  N.m./deg  ', '  N./cm. ', "  g's", '  Kpa       ', '  m. ', '  mm.', '  mm.', '  mm.',
];
/** CAESAR's METRIC set: bar, F for the test, kg/cu.cm (as CAESAR writes them). */
const METRIC_F_UNITS = [
  row(['25.4000', '4.44800', '0.453590', '0.112980', '0.112980', '0.689460E-02']),
  row(['1.00000', '0.000000', '0.689460E-01', '0.689460E-02', '0.276800E-01', '0.276800E-01']),
  row(['0.276800E-01', '1.75120', '0.112980', '1.75120', '1.00000', '6.89460']),
  row(['0.254000E-01', '25.4000', '25.4000', '25.4000']),
  '  METRIC         ', '  ON ', '  mm.', '   N.', '  Kg.', '   N.m. ', '   N.m. ', '     MPa    ', '  F', '  F', '  bars      ', '  MPa       ',
  '  kg./cu.cm.', '  kg./cu.cm.', '  kg./cu.cm.', '  N./cm. ', '   N.m./deg ', '  N./cm. ', "  g's", '     KPa    ', '   m.', '  mm.', '  mm.', '  mm.',
];
function cii(m) {
  const els = m.elements;
  const out = ['#$ VERSION', row([5, m.version ?? 11, 1252]), '  Source: test', '#$ CONTROL'];
  const c = { NODENAME: (m.nodenames || []).length, REDUCERS: (m.reducers || []).length, BEND: (m.bends || []).length, RIGID: (m.rigids || []).length, RESTRANT: (m.restraints || []).length, SIF: (m.sifs || []).length, HANGERS: 0, ...(m.control || {}) };
  out.push(row([els.length, 0, c.HANGERS, c.NODENAME, c.REDUCERS, 0]), row([c.BEND, c.RIGID, 0, c.RESTRANT, 0, 0]), row([0, 0, 0, 0, c.SIF, 0]), row([m.izup ?? 0]), '#$ ELEMENTS');
  for (const e of els) {
    const r = new Array(53).fill(0);
    Object.assign(r, { 0: e.from, 1: e.to, 2: e.d[0], 3: e.d[1], 4: e.d[2], 5: e.od ?? 168.3, 6: e.wall ?? 7.11, 7: e.insul ?? 0, 8: e.ca ?? 1, 9: e.T1 ?? 200, 18: e.P1 ?? 1000, 30: (e.insulDensity ?? 0) / 1e6, 31: (e.fluid ?? 900) / 1e6 });
    for (let i = 0; i < 9; i++) out.push(row(r.slice(i * 6, i * 6 + (i === 8 ? 5 : 6))));
    const p = e.ptr || {};
    out.push(`${''.padStart(11)}0${' '.repeat(501)}`, text100(e.line ?? '/HAND/B1'), '             -1           -1',
      row([p.bend || 0, p.rigid || 0, 0, p.restraint || 0, 0, 0]), row([0, 0, 0, 0, p.sif || 0, p.nodename || 0]), row([p.reducer || 0, 0, 0]));
  }
  out.push('#$ AUX_DATA', '#$ NODENAME', ...(m.nodenames || []).map((n) => `  ${n.from.padEnd(26)}${n.to.padEnd(25)}`));
  out.push('#$ BEND', ...(m.bends || []).flatMap((b) => [row([b.radius, 1, -2.0202, b.mid ?? 0, 0, 0]), row([0, 0, b.miters ?? 0, 0, 0, 0]), row([0, 0])]));
  out.push('#$ RIGID', ...(m.rigids || []).map((w) => row([w, 0])), '#$ EXPJT');
  out.push('#$ RESTRANT', ...(m.restraints || []).flatMap((slots) => Array.from({ length: 6 }, (_, i) => {
    const s = slots[i];
    return s ? [row([s.node, s.type, s.stiffness ?? 1.75127e12, s.gap ?? 0, s.friction ?? 0.3, s.cnode ?? 0]), row([0, 1, 0]), text100(s.tag || ''), text100('')]
      : [row([0, 0, 1.75127e12, 0, 0, 0]), row([0, 0, 0]), text100(''), text100('')];
  }).flat()));
  out.push('#$ DISPLMNT', '#$ FORCMNT', '#$ UNIFORM', '#$ WIND', '#$ OFFSETS', '#$ ALLOWBLS');
  out.push('#$ SIF&TEES', ...(m.sifs || []).flatMap((slots) => [row([slots[0].node, slots[0].type, 0, 0, 0, 0]), ...Array(4).fill(row([0, 0, 0, 0, 0, 0])), row([0, 0, 0, 0, 0, 0]), ...Array(4).fill(row([0, 0, 0, 0, 0, 0]))]));
  out.push('#$ REDUCERS', ...(m.reducers || []).map((r) => row([r.od2, r.wall2 ?? 0, r.alpha ?? 10, 0, 0])), '#$ FLANGES', '#$ EQUIPMNT', '#$ MISCEL_1');
  for (let i = 0; i < els.length; i += 6) out.push(row(els.slice(i, i + 6).map((e) => e.material ?? 1)));
  out.push('#$ UNITS', ...(m.units || SI_UNITS), '#$ COORDS', row([(m.coords || []).length]), ...(m.coords || []).map((c) => row(c)));
  return `${out.join('\n')}\n`;
}

/** Hand model 1: anchor, 100 kg rigid, a 90 degree bend (R 200), a rest; CAESAR Y up. */
function hand1(edit = (m) => m) {
  const m = {
    elements: [
      { from: 10, to: 20, d: [1000, 0, 0], ptr: { restraint: 1, nodename: 1 } },
      { from: 20, to: 30, d: [500, 0, 0], ptr: { rigid: 1 } },
      { from: 30, to: 40, d: [1000, 0, 0], ptr: { bend: 1 } },
      { from: 40, to: 45, d: [0, 0, -800], ptr: { restraint: 2 } },
      { from: 45, to: 50, d: [0, 0, -700], ptr: { restraint: 3 } },
    ],
    bends: [{ radius: 200, mid: 39 }],
    rigids: [980.665],
    restraints: [[{ node: 10, type: 1, friction: 0 }], [{ node: 45, type: 14 }], [{ node: 50, type: 8, gap: 2 }]],
    nodenames: [{ from: 'A-1', to: '' }],
    coords: [[10, 0, 1000, 0]],
  };
  return edit(m) || m;
}
/** Hand model 2: a welding tee (SIF 3), a reducer, a weldolet (SIF 5). */
function hand2(edit = (m) => m) {
  const m = {
    elements: [
      { from: 10, to: 20, d: [1000, 0, 0] },
      { from: 20, to: 30, d: [1000, 0, 0], ptr: { sif: 1 } },
      { from: 20, to: 40, d: [0, 1000, 0], od: 114.3, wall: 6.02 },
      { from: 30, to: 35, d: [150, 0, 0], ptr: { reducer: 1 } },
      { from: 35, to: 50, d: [500, 0, 0], od: 114.3, wall: 6.02, ptr: { sif: 2 } },
      { from: 50, to: 70, d: [500, 0, 0], od: 114.3, wall: 6.02 },
      { from: 50, to: 60, d: [0, 0, -500], od: 60.3, wall: 3.91 },
    ],
    sifs: [[{ node: 20, type: 3 }], [{ node: 50, type: 5 }]],
    reducers: [{ od2: 114.3, wall2: 6.02, alpha: 12 }],
    coords: [[10, 0, 0, 0]],
  };
  return edit(m) || m;
}
const conv = (text, opts = {}) => convertCiiTextToUxml(text, { sourceName: 'hand.cii', createdAt: 'x', ...opts });
const codes = (r, severity) => r.diagnostics.filter((d) => !severity || d.severity === severity).map((d) => d.code);
const anchor = (doc, id, role) => doc.anchors.find((a) => a.componentId === id && a.role === role)?.point;
const byType = (doc, type) => doc.components.filter((c) => c.type === type);

test('reader: fixed-width SI file values, pointers, names and coordinates', () => {
  const m = readCii(cii(hand1()));
  assert.deepEqual(m.issues, []);
  assert.equal(m.elements.length, 5);
  const e = m.elements[0];
  assert.deepEqual([e.from, e.to, e.delta, e.od, e.wall, e.ca, e.temperatures[0], e.pressures[0], e.fluidDensityKgM3, e.lineName, e.materialNumber], [10, 20, [1000, 0, 0], 168.3, 7.11, 1, 200, 1000, 900, '/HAND/B1', 1]);
  assert.deepEqual(e.ptr.restraint, 1);
  assert.deepEqual(m.restraints[2].slots[0], { node: 50, type: 8, stiffness: 1.75127e12, gap: 2, friction: 0.3, cnode: 0, cosines: [0, 1, 0], tag: '', guid: '' });
  assert.deepEqual(m.nodenames[0], { index: 1, from: 'A-1', to: '' });
  assert.deepEqual(m.coords, [{ node: 10, x: 0, y: 1000, z: 0 }]);
  assert.equal(m.rigids[0].weightN, 980.665);
});

test('reader: units by label (METRIC bar/F/kg per cu.cm), cross-checked against the factors', () => {
  const m = readCii(cii(hand1((x) => { x.units = METRIC_F_UNITS; x.elements[0].T1 = 482; x.elements[0].P1 = 15; })));
  assert.deepEqual(m.issues, []);
  assert.equal(m.elements[0].pressures[0], 1500); // 15 bar
  assert.ok(Math.abs(m.elements[0].temperatures[0] - 250) < 1e-9); // 482 F
  assert.equal(m.elements[1].temperatures[0], (200 - 32) * 5 / 9);
  // A label that disagrees with its factor blocks.
  const bad = readCii(cii(hand1((x) => { x.units = METRIC_F_UNITS.map((l) => (l.trim() === 'bars' ? '  KPa       ' : l)); })));
  assert.deepEqual(bad.issues.map((i) => i.code), ['CII_UNITS_LABEL_FACTOR_MISMATCH']);
  const odd = readCii(cii(hand1((x) => { x.units = SI_UNITS.map((l, i) => (i === 6 ? '  furlong.' : l)); })));
  assert.ok(odd.issues.some((i) => i.code === 'CII_UNITS_UNSUPPORTED'));
});

test('reader: version, counts, pointers and data it does not carry', () => {
  assert.deepEqual(readCii(cii(hand1((x) => { x.version = 14; }))).issues.map((i) => i.code), ['CII_VERSION_UNSUPPORTED']);
  // A section whose count does not match CONTROL is not read, so the pointers into it break too.
  assert.deepEqual(readCii(cii(hand1((x) => { x.control = { BEND: 2 }; }))).issues.map((i) => i.code), ['CII_SECTION_COUNT_MISMATCH', 'CII_POINTER_BROKEN']);
  assert.deepEqual(readCii(cii(hand1((x) => { x.elements[1].ptr.rigid = 4; }))).issues.map((i) => i.code), ['CII_POINTER_BROKEN']);
  assert.deepEqual(readCii(cii(hand1((x) => { x.control = { HANGERS: 1 }; }))).issues.map((i) => i.code), ['CII_HANGER_NOT_SUPPORTED']);
  assert.deepEqual(readCii('#$ ELEMENTS\n').issues.map((i) => i.code), ['CII_SECTION_MISSING', 'CII_SECTION_MISSING', 'CII_SECTION_MISSING']);
  const unreadable = readCii(cii(hand1()).replace('        168.3', '        1x8.3'));
  assert.deepEqual(unreadable.issues.map((i) => i.code), ['CII_FIELD_UNREADABLE']);
});

test('hand model 1: positions (Y up -> E,N,U), pipe, rigid, elbow tangents and supports', () => {
  const r = conv(cii(hand1()));
  assert.equal(r.releaseBlocked, false, JSON.stringify(r.diagnostics));
  assert.deepEqual(codes(r), ['CII_UXML_RIGID_TYPE_UNKNOWN', 'CII_UXML_MATERIAL_NAME_UNKNOWN']);
  const d = r.doc;
  const pipe1 = d.components.find((c) => c.rawAttributes['CII-ELEMENT'] === 1);
  assert.deepEqual([anchor(d, pipe1.id, 'EP1'), anchor(d, pipe1.id, 'EP2')], [{ x: 0, y: 0, z: 1000 }, { x: 1000, y: 0, z: 1000 }]);
  assert.deepEqual(pipe1.derived.engineeringGeometry, { odMm: 168.3, wallThicknessMm: 7.11 });
  assert.deepEqual([pipe1.rawAttributes['TEMPERATURE-1'], pipe1.rawAttributes['PRESSURE-1'], pipe1.rawAttributes['CORROSION-ALLOWANCE'], pipe1.rawAttributes['FLUID-DENSITY-KG-M3'], pipe1.rawAttributes['CII-MATERIAL-NUMBER'], pipe1.pipelineRef], [200, 1000, 1, 900, 1, 'HAND']);
  const [rigid] = byType(d, 'UNKNOWN');
  assert.equal(rigid.rawAttributes.WEIGHT, 100); // 980.665 N
  assert.deepEqual(d.ports.filter((p) => p.componentId === rigid.id).map((p) => [p.role, p.connectsTo]), [['RIGID_END_1', `${pipe1.id}:PIPE_END_2`], ['RIGID_END_2', d.components.find((c) => c.rawAttributes['CII-ELEMENT'] === 3).id + ':PIPE_END_1']]);
  const [elbow] = byType(d, 'ELBOW');
  assert.deepEqual([anchor(d, elbow.id, 'EP1'), anchor(d, elbow.id, 'CP'), anchor(d, elbow.id, 'EP2')], [{ x: 2300, y: 0, z: 1000 }, { x: 2500, y: 0, z: 1000 }, { x: 2500, y: 200, z: 1000 }]);
  assert.deepEqual([elbow.rawAttributes['BEND-RADIUS-MM'], elbow.rawAttributes.ANGLE, elbow.rawAttributes['CII-BEND-NODES']], [200, 90, '39']);
  assert.equal(d.ports.filter((p) => p.componentId === elbow.id).length, 0); // the editor's elbows have no ports
  const sup = Object.fromEntries(d.supports.map((s) => [s.componentId, s]));
  assert.deepEqual(Object.keys(sup), ['A-1', 'CII-45', 'CII-50']);
  assert.deepEqual(sup['A-1'].restraint, { kind: 'ANCHOR', frame: 'GLOBAL', direction: '', gap: null, stiffness: null, frictionCoefficient: 0, ciiRestraintCode: 1 });
  assert.deepEqual([sup['CII-45'].restraint.kind, sup['CII-45'].restraint.direction, sup['CII-45'].restraint.unilateral], ['REST', 'Z', true]);
  assert.deepEqual(anchor(d, 'CII-45', 'SUPPORT_POINT'), { x: 2500, y: 800, z: 1000 });
  assert.equal(sup['CII-45'].hostCandidates[0].stationMm, 800);
  assert.deepEqual([sup['CII-50'].restraint.kind, sup['CII-50'].restraint.gap], ['GUIDE', 2]);
  // Z up (CONTROL flag 1): the file's own axes are E, N, U.
  const zUp = conv(cii(hand1((x) => { x.izup = 1; x.coords = [[10, 0, 0, 1000]]; x.elements[3].d = [0, 800, 0]; x.elements[4].d = [0, 700, 0]; })));
  assert.deepEqual(anchor(zUp.doc, 'CII-45', 'SUPPORT_POINT'), { x: 2500, y: 800, z: 1000 });
});

test('hand model 2: tee run and branch, reducer large end first, weldolet on the header surface', () => {
  const r = conv(cii(hand2()));
  assert.equal(r.releaseBlocked, false, JSON.stringify(r.diagnostics));
  const d = r.doc;
  const [tee] = byType(d, 'TEE');
  assert.deepEqual(['EP1', 'CP', 'EP2', 'BP'].map((role) => anchor(d, tee.id, role)), Array(4).fill({ x: 1000, y: 0, z: 0 }));
  assert.deepEqual(tee.derived.engineeringGeometry, { odMm: 168.3, wallThicknessMm: 7.11, branchOdMm: 114.3, branchWallThicknessMm: 6.02 });
  assert.deepEqual([tee.bore, tee.branchBore, tee.rawAttributes['CII-SIF-TYPE']], [150, 100, 3]);
  const branch = d.components.find((c) => c.rawAttributes['CII-ELEMENT'] === 3);
  assert.equal(d.ports.find((p) => p.id === `${tee.id}:TEE_BRANCH_OUT`).connectsTo, `${branch.id}:PIPE_END_1`);
  const [red] = byType(d, 'REDUCER');
  assert.deepEqual([anchor(d, red.id, 'EP1'), anchor(d, red.id, 'EP2')], [{ x: 2000, y: 0, z: 0 }, { x: 2150, y: 0, z: 0 }]);
  assert.deepEqual(red.derived.engineeringGeometry, { odMm: 168.3, wallThicknessMm: 7.11, reducerSmallOdMm: 114.3, reducerSmallWallThicknessMm: 6.02 });
  const [olet] = byType(d, 'OLET');
  const tap = { x: 2650, y: 57.15, z: 0 }; // node 50 + header radius towards the branch (CII -Z = north)
  assert.deepEqual([anchor(d, olet.id, 'EP1'), anchor(d, olet.id, 'CP'), anchor(d, olet.id, 'BP')], [tap, { x: 2650, y: 0, z: 0 }, tap]);
  const oletBranch = d.components.find((c) => c.rawAttributes['CII-ELEMENT'] === 7);
  assert.deepEqual(anchor(d, oletBranch.id, 'EP1'), tap);
  // The header pipes join each other through the olet node.
  const h1 = d.components.find((c) => c.rawAttributes['CII-ELEMENT'] === 5);
  assert.equal(d.ports.find((p) => p.id === `${h1.id}:PIPE_END_2`).connectsTo, d.components.find((c) => c.rawAttributes['CII-ELEMENT'] === 6).id + ':PIPE_END_1');
  // A three-element node without a SIF record is a tee, named.
  assert.ok(codes(conv(cii(hand2((x) => { x.sifs = [x.sifs[1]]; x.elements[1].ptr = {}; x.elements[4].ptr.sif = 1; })))).includes('CII_UXML_BRANCH_WITHOUT_TEE'));
});

test('break checks: each fault is named and blocks the UXML', () => {
  const blocks = (m, code) => { const r = conv(cii(m)); assert.equal(r.releaseBlocked, true, code); assert.ok(codes(r, 'error').includes(code), `${code}: ${codes(r, 'error')}`); };
  blocks(hand1((x) => { x.elements[1].d = [0, 0, 0]; }), 'CII_UXML_ZERO_LENGTH');
  blocks(hand1((x) => { x.elements[0].od = 0; }), 'CII_UXML_SECTION_MISSING');
  blocks(hand1((x) => { x.elements.push({ from: 80, to: 90, d: [100, 0, 0] }); }), 'CII_UXML_NODE_NOT_PLACED');
  blocks(hand1((x) => { x.elements.push({ from: 50, to: 10, d: [100, 0, 0] }); }), 'CII_UXML_NODE_POSITION_CONFLICT');
  blocks(hand1((x) => { x.coords.push([20, 0, 0, 0]); }), 'CII_UXML_NODE_POSITION_CONFLICT');
  blocks(hand2((x) => { x.elements.push({ from: 20, to: 25, d: [0, 0, 500] }); }), 'CII_UXML_NODE_DEGREE');
  blocks(hand2((x) => { x.elements[2].d = [700, 700, 0]; x.elements[1].d = [0, -1000, 0]; }), 'CII_UXML_TEE_RUN_NOT_STRAIGHT');
  blocks(hand1((x) => { x.elements.push({ from: 40, to: 60, d: [0, 500, 0] }); }), 'CII_UXML_BEND_AT_BRANCH');
  blocks(hand1((x) => { x.bends[0].radius = 2000; }), 'CII_UXML_BEND_DOES_NOT_FIT');
  blocks(hand1((x) => { x.restraints[1][0].type = 10; }), 'CII_UXML_RESTRAINT_TYPE_NOT_MAPPED');
  blocks(hand1((x) => { x.restraints[1][0].cnode = 30; }), 'CII_UXML_RESTRAINT_CNODE');
  blocks(hand1((x) => { x.restraints[1][0].node = 39; }), 'CII_UXML_BEND_NODE_RESTRAINT');
  blocks(hand1((x) => { x.bends[0].radius = 0; x.elements.forEach((e) => { e.od = 170; }); }), 'CII_UXML_BEND_RADIUS_UNKNOWN');
  blocks(hand1((x) => { x.elements[1].ptr.bend = 1; }), 'CII_UXML_BEND_ON_COMPONENT');
  // Radius 0 is CAESAR's long radius: 1.5 x NPS (6" -> 228.6 mm), named.
  const lr = conv(cii(hand1((x) => { x.bends[0].radius = 0; })));
  assert.equal(byType(lr.doc, 'ELBOW')[0].rawAttributes['BEND-RADIUS-MM'], 228.6);
  assert.ok(codes(lr).includes('CII_UXML_BEND_RADIUS_DEFAULT'));
  // An EF-05 like first element: a reducer with OD 0 blocks.
  blocks({ elements: [{ from: 10, to: 30, d: [0, 25.4, 152], od: 0, ptr: { reducer: 1 } }, { from: 30, to: 40, d: [0, 0, 1000], od: 219.1 }], reducers: [{ od2: 219.1 }], coords: [[10, 0, 0, 0]] }, 'CII_UXML_SECTION_MISSING');
});

test('writer: the UXML reads back to the same graph and passes the shared validation gate', () => {
  for (const m of [hand1(), hand2()]) {
    const r = conv(cii(m));
    const xml = toUxmlXml(r.doc);
    assert.match(xml, /^<UXML schemaVersion="uxml-topology-v1" profile="UXML-TOPOLOGY-FULL">\n  <Header data="/);
    const back = fromUxmlXml(xml);
    for (const k of ['components', 'anchors', 'ports', 'segments', 'supports']) assert.deepEqual(back[k], r.doc[k], k);
    const gate = validateUxmlDocument(back);
    assert.deepEqual((gate.diagnostics || []).filter((x) => x.severity === 'error').map((x) => x.code), []);
  }
});

test('stage 1 trace labels: ids and flange/valve types come back; merged gaskets are named', () => {
  const trace = 'uxmlId,uxmlType,psiType,node,position,note\n"F1","FLANGE","FLAN","20/-1","1000 0 1000 -> 1497 0 1000",""\n"G1","GASKET","GASK","","1497 0 1000 -> 1500 0 1000",""\n"E9","ELBOW","ELBO","40","2500 0 1000",""';
  const labels = parseStage1Trace(trace);
  assert.equal(labels.length, 3);
  const r = conv(cii(hand1()), { labels });
  const flange = r.doc.components.find((c) => c.id === 'F1');
  assert.equal(flange.type, 'FLANGE');
  assert.equal(flange.rawAttributes['CII-MERGED-GASKETS'], 'G1');
  assert.deepEqual(r.doc.ports.filter((p) => p.componentId === 'F1').map((p) => p.role), ['FLANGE_END_1', 'FLANGE_END_2']);
  assert.ok(r.doc.components.some((c) => c.id === 'E9' && c.type === 'ELBOW'));
  assert.ok(!codes(r).includes('CII_UXML_RIGID_TYPE_UNKNOWN'));
  assert.equal(parseStage1Trace('a,b\n1,2'), null);
});

test('stage 1 additions are inert for editor UXML: WT01_C2 PSI XML is byte-identical to stage 1 as merged', () => {
  const r = convertUxmlToPsiXml(fromUxmlXml(readFileSync(FIX('WT01_C2.uxml'), 'utf8')), { sourceName: 'WT01_C2.uxml', dateTime: 'x', allowUnwrittenSprings: true });
  assert.equal(createHash('sha256').update(r.xmlText).digest('hex'), '226dcd653a94cc44666e32e2f2fbab841b4c41f9d1d27a2b6f9cc125f226dfae');
});

test('stage 1 on UXML read from a CII: axis restraints, rigids, stated weight 0, a support on a rigid face, sharp corners', () => {
  const s1 = (m) => convertUxmlToPsiXml(fromUxmlXml(toUxmlXml(conv(cii(m)).doc)), { sourceName: 'h.uxml', dateTime: 'x' });
  const types = (r) => [...r.xmlText.matchAll(/<Restraint>\s*<Type>([^<]*)<\/Type>/g)].map((x) => x[1]);
  const base = s1(hand1());
  assert.equal(base.releaseBlocked, false, JSON.stringify(base.diagnostics));
  assert.deepEqual(types(base), ['ANC', '+Y', 'GUI']);
  assert.match(base.xmlText, /<ComponentType>RIGID<\/ComponentType>/);
  assert.match(base.xmlText, /<MaterialNumber>1<\/MaterialNumber>/);
  // Every axis code maps to the PSI type the engine turns back into the same code (checked through the engine below).
  const axes = s1(hand1((x) => { x.restraints[1] = [2, 3, 4, 13, 15, 16].map((type) => ({ node: 45, type })); }));
  assert.deepEqual(types(axes).slice(1, 7), ['X', 'Z', 'Y', '+X', '+Z', '-X']);
  const zero = s1(hand1((x) => { x.rigids = [0]; }));
  assert.deepEqual(codes(zero, 'error'), []);
  assert.ok(codes(zero).includes('UXML_CII_RIGID_WEIGHT_ZERO_STATED'));
  // A rest at node 30, between two rigids (no pipe ends there): it goes on the rigid's end row.
  const face = s1(hand1((x) => {
    x.elements.splice(2, 1, { from: 30, to: 32, d: [100, 0, 0], ptr: { rigid: 2, restraint: 2 } }, { from: 32, to: 40, d: [900, 0, 0], ptr: { bend: 1 } });
    x.rigids.push(490.3325); x.restraints[1] = [{ node: 30, type: 14 }]; x.elements[4].ptr = {};
  }));
  assert.equal(face.releaseBlocked, false, JSON.stringify(face.diagnostics));
  assert.deepEqual(types(face), ['ANC', '+Y', 'GUI']);
  const sharp = s1(hand1((x) => { x.elements[0].d = [1000, 0, 3]; }));
  assert.ok(codes(sharp).includes('UXML_CII_CORNER_FROM_CII'));
});

test('round trip B through the engine: restraint codes and the hand models come back', { skip: !python && 'python not found' }, () => {
  const all = hand1((x) => { x.restraints[1] = [2, 3, 4, 13, 15, 16].map((type) => ({ node: 45, type })); x.restraints[2] = [17, 18].map((type) => ({ node: 50, type })); });
  for (const m of [hand1(), all, hand2()]) {
    const a = readCii(cii(m));
    const s1 = convertUxmlToPsiXml(fromUxmlXml(toUxmlXml(convertCiiToUxml(a, { sourceName: 'h.cii' }).doc)), { sourceName: 'h.uxml', dateTime: 'x' });
    assert.equal(s1.releaseBlocked, false, JSON.stringify(s1.diagnostics));
    const b = readCii(H.runEngine(python, root, s1.xmlText));
    const c = H.compareCii(a, b);
    assert.deepEqual([c.uncoveredA, c.extraB, c.values], [[], [], []]);
    assert.deepEqual([c.restraints.missing, c.restraints.extra, c.rigids.missing, c.bends.missing], [[], [], [], []]);
  }
});

function roundTripB(name) {
  const a = readCii(readFileSync(FIX(name), 'utf8'));
  const r2 = convertCiiToUxml(a, { sourceName: name, createdAt: 'x' });
  assert.equal(r2.releaseBlocked, false, JSON.stringify(codes(r2, 'error')));
  const s1 = convertUxmlToPsiXml(fromUxmlXml(toUxmlXml(r2.doc)), { sourceName: name, dateTime: 'x' });
  assert.equal(s1.releaseBlocked, false, JSON.stringify(codes(s1, 'error')));
  return { a, r2, s1, c: H.compareCii(a, readCii(H.runEngine(python, root, s1.xmlText))) };
}
test('round trip B: RMS-BLOW-1 CII -> UXML -> CII keeps every span, value, restraint, rigid and bend', { skip: !python && 'python not found' }, () => {
  const { r2, c } = roundTripB('RMS-BLOW-1.step10.cii');
  assert.deepEqual([r2.summary.elements, r2.summary.elbows, r2.summary.tees, r2.summary.reducers, r2.summary.rigids, r2.summary.supports], [88, 11, 2, 1, 31, 22]);
  assert.deepEqual([c.spansA, c.uncoveredA.length, c.extraB.length, c.values.length], [88, 0, 0, 0]);
  assert.deepEqual([c.restraints.a, c.restraints.missing.length, c.restraints.extra.length], [22, 0, 0]);
  assert.deepEqual([c.rigids.a, c.rigids.missing.length, c.bends.a, c.bends.missing.length], [31, 0, 11, 0]);
});
test('round trip B: BM2 (one piece, 11 closed loops) keeps every span, value, restraint, rigid and bend', { skip: !python && 'python not found' }, () => {
  const { s1, c } = roundTripB('BM2.step10.cii');
  assert.ok(codes(s1).includes('UXML_CII_LOOPS_FROM_CII'));
  assert.deepEqual([c.spansA, c.uncoveredA.length, c.extraB.length, c.values.length], [433, 0, 0, 0]);
  assert.deepEqual([c.restraints.a, c.restraints.missing.length, c.restraints.extra.length], [58, 0, 0]);
  assert.deepEqual([c.rigids.a, c.rigids.missing.length, c.bends.a, c.bends.missing.length], [144, 0, 65, 0]);
});

test('round trip A: WT01_C2 UXML -> CII -> UXML, with and without the stage 1 trace', { skip: !python && 'python not found' }, () => {
  const u1 = fromUxmlXml(readFileSync(FIX('WT01_C2.uxml'), 'utf8'));
  const s1 = convertUxmlToPsiXml(u1, { sourceName: 'WT01_C2.uxml', dateTime: 'x', allowUnwrittenSprings: true });
  const ciiText = H.runEngine(python, root, s1.xmlText);
  const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
  for (const withTrace of [false, true]) {
    const r = convertCiiTextToUxml(ciiText, { sourceName: 'wt01.cii', labels: withTrace ? parseStage1Trace(uxmlPsiTraceToCsv(s1.trace)) : [] });
    assert.equal(r.releaseBlocked, false);
    const u2 = r.doc;
    // Elbows: corner and tangent points within 1 mm, same radius.
    for (const e of byType(u1, 'ELBOW')) {
      const m = byType(u2, 'ELBOW').find((x) => dist(anchor(u2, x.id, 'CP'), anchor(u1, e.id, 'CP')) <= 1);
      assert.ok(m, e.id);
      for (const role of ['EP1', 'EP2']) assert.ok(dist(anchor(u2, m.id, role), anchor(u1, e.id, role)) <= 1, `${e.id} ${role}`);
      assert.equal(Number(m.rawAttributes['BEND-RADIUS-MM']), Number(e.rawAttributes['BEND-RADIUS-MM']));
    }
    // Supports: every written one comes back at its point with its kind (the spring is not written by stage 1).
    for (const s of u1.supports.filter((x) => x.supportKind !== 'SPRING')) {
      const p = u1.anchors.find((a) => a.id === s.supportAnchorId).point;
      const m = u2.supports.find((x) => dist(u2.anchors.find((a) => a.id === x.supportAnchorId).point, p) <= 1);
      assert.ok(m, s.componentId);
      assert.equal(m.componentId, s.componentId); // names come back through NODENAME
      const kinds = [m.restraint.kind, ...(m.restraint.additionalRestraints || []).map((x) => x.kind)];
      assert.ok(kinds.includes(s.restraint.kind), `${s.componentId}: ${kinds}`);
    }
    // Tees: centre within 1 mm, run and branch ODs.
    for (const t of byType(u1, 'TEE')) {
      const m = byType(u2, 'TEE').find((x) => dist(anchor(u2, x.id, 'CP'), anchor(u1, t.id, 'CP')) <= 1);
      assert.ok(m, t.id);
      assert.deepEqual([m.derived.engineeringGeometry.odMm, m.derived.engineeringGeometry.branchOdMm], [t.derived.engineeringGeometry.odMm, t.derived.engineeringGeometry.branchOdMm]);
      if (withTrace) assert.equal(m.id, t.id);
    }
    // Rigids: flange and valve weights as the engine wrote them (kg x 10 as N, read back / g).
    const weights = byType(u2, withTrace ? 'FLANGE' : 'UNKNOWN').concat(withTrace ? byType(u2, 'VALVE') : []).map((c) => Math.round(c.rawAttributes.WEIGHT * 1000) / 1000).sort((x, y) => x - y);
    assert.deepEqual(weights, [18.049, 18.049, 146.839]);
    if (withTrace) {
      assert.deepEqual(byType(u2, 'VALVE').map((c) => [c.id, c.rawAttributes['CII-MERGED-GASKETS']]), [[byType(u1, 'VALVE')[0].id, byType(u1, 'GASKET')[0].id]]);
      assert.equal(byType(u2, 'OLET').length, 1); // the trace names the olet the engine wrote as a SIF type 0 node
    } else {
      assert.equal(byType(u2, 'TEE').length, 3); // without it the olet is a tee at the header node
    }
  }
});

test('registry: a .cii input runs CII -> UXML in the browser; blocked files give the audit only', async () => {
  const { getConverterById } = await imp('tabs/model-converters/converter-registry.js');
  const c = getConverterById('uxml_cii');
  assert.equal(c.inputs.find((i) => i.role === 'secondary')?.required, false);
  const enc = (t) => new TextEncoder().encode(t);
  const ok = await c.run({ inputFiles: [{ role: 'primary', name: 'hand.cii', bytes: enc(cii(hand1())) }], options: {} });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.outputs.map((o) => o.name), ['hand.uxml', 'hand_cii_uxml.trace.csv', 'hand_cii_uxml.audit.json']);
  assert.equal(fromUxmlXml(ok.outputs[0].text).components.length, 9);
  const traced = await c.run({ inputFiles: [{ role: 'primary', name: 'hand.cii', bytes: enc(cii(hand1())) }, { role: 'secondary', name: 't.csv', bytes: enc('uxmlId,uxmlType,position\n"V1","VALVE","1000 0 1000 -> 1500 0 1000"') }], options: {} });
  assert.ok(fromUxmlXml(traced.outputs[0].text).components.some((x) => x.id === 'V1' && x.type === 'VALVE'));
  const bad = await c.run({ inputFiles: [{ role: 'primary', name: 'bad.cii', bytes: enc(cii(hand1((x) => { x.elements[0].od = 0; }))) }], options: {} });
  assert.deepEqual([bad.ok, bad.blocked, bad.outputs.map((o) => o.name)], [false, true, ['bad_cii_uxml.audit.json', 'bad_cii_uxml.trace.csv']]);
  assert.equal(JSON.parse(bad.outputs[0].text).direction, 'CII -> UXML');
  assert.match(bad.blockedMessage, /no UXML was written/);
});

test('docs mirror carries the stage 2 files', () => {
  for (const rel of ['converters/uxml-cii/cii-reader.js', 'converters/uxml-cii/cii-to-uxml.js', 'converters/uxml-cii/uxml-writer.js']) {
    const a = readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');
    const b = readFileSync(join(root, 'docs', rel), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(a, b, `docs/${rel} differs`);
  }
});
