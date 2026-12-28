// UXML <-> CII stage 2 (CII -> UXML): the CII reader, the model -> UXML rules, the UXML writer,
// the stage 1 additions for UXML read from a CII, and the round trips through XML->CII(2019):
//   A: WT01_C2 UXML -> CII -> UXML (with and without the stage 1 trace);
//   B: CII -> UXML -> CII on RMS-BLOW-1 and BM2 (public benchmarks; XML->CII(2019) outputs
//      copied from XCU fixtures ciifr-property-transfer/RMS-BLOW-1.step10.cii and
//      uxml-v2-transfer/BM2-on/step10.cii at b3527bda, with the header user name blanked).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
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
const A = await imp('vendor/uxml-axes/uxml-axes.mjs');
const python = H.findPython();
const FIX = (name) => join(root, 'tests/fixtures/uxml-cii', name);

// ---------- a small CAESAR II neutral file builder (the layout XML->CII(2019) writes) ----------
const fit = (v) => (String(v).length > 12 ? Number(v).toExponential(5) : String(v)); // a field holds 13 characters
const row = (vals) => vals.map((v, i) => fit(v).padStart(i === 0 ? 15 : 13)).join('');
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
/** CAESAR's ENGLISH set: every factor is 1. */
const ENGLISH_UNITS = [
  row(Array(6).fill('1.00000')), row(['1.00000', '0.000000', '1.00000', '1.00000', '1.00000', '1.00000']), row(Array(6).fill('1.00000')), row(Array(4).fill('1.00000')),
  '  ENGLISH        ', '  ON ', '  in.', '  lb.', '  lb.', '  in.lb.', '  in.lb.', '  lb./sq.in.', '  F', '  F', '  lb./sq.in.', '  lb./sq.in.',
  '  lb./cu.in.', '  lb./cu.in.', '  lb./cu.in.', '  lb./in.', '  in.lb./deg', '  lb./in.', "  g's", '  lb./sq.in.', '  ft.', '  in.', '  in.', '  in.',
];
function cii(m) {
  const els = m.elements;
  const out = ['#$ VERSION', row([5, m.version ?? 11, 1252]), '  Source: test', '#$ CONTROL'];
  const c = { NODENAME: (m.nodenames || []).length, REDUCERS: (m.reducers || []).length, BEND: (m.bends || []).length, RIGID: (m.rigids || []).length, RESTRANT: (m.restraints || []).length, SIF: (m.sifs || []).length, HANGERS: 0, EQUIPMNT: (m.equipment || []).length, ...(m.control || {}) };
  // Direction cosines as CAESAR writes them: an axis code's own axis, else zeros.
  const own = (code) => { const k = { 2: 0, 13: 0, 16: 0, 3: 1, 14: 1, 17: 1, 4: 2, 15: 2, 18: 2 }[code]; return [0, 1, 2].map((i) => (i === k ? 1 : 0)); };
  out.push(row([els.length, 0, c.HANGERS, c.NODENAME, c.REDUCERS, 0]), row([c.BEND, c.RIGID, 0, c.RESTRANT, 0, 0]), row([0, 0, 0, 0, c.SIF, m.izup ?? 0]), row([c.EQUIPMNT]), '#$ ELEMENTS');
  for (const e of els) {
    const r = new Array(53).fill(0);
    Object.assign(r, { 0: e.from, 1: e.to, 2: e.d[0], 3: e.d[1], 4: e.d[2], 5: e.od ?? 168.3, 6: e.wall ?? 7.11, 7: e.insul ?? 0, 8: e.ca ?? 1, 9: e.T1 ?? 200, 18: e.P1 ?? 1000, ...Object.fromEntries((e.T || []).map((v, i) => [9 + i, v])), ...Object.fromEntries((e.P || []).map((v, i) => [18 + i, v])), 30: (e.insulDensity ?? 0) / 1e6, 31: (e.fluid ?? 900) / 1e6 });
    Object.assign(r, e.raw || {});
    for (let i = 0; i < 9; i++) out.push(row(r.slice(i * 6, i * 6 + (i === 8 ? 5 : 6))));
    const p = e.ptr || {};
    out.push(`${''.padStart(11)}0${' '.repeat(501)}`, text100(e.line ?? '/HAND/B1'), '             -1           -1',
      row([p.bend || 0, p.rigid || 0, p.expjt || 0, p.restraint || 0, 0, 0]), row([0, 0, p.offsets || 0, 0, p.sif || 0, p.nodename || 0]), row([p.reducer || 0, 0, p.equipment || 0]));
  }
  out.push('#$ AUX_DATA', '#$ NODENAME', ...(m.nodenames || []).map((n) => `  ${n.from.padEnd(26)}${n.to.padEnd(25)}`));
  out.push('#$ BEND', ...(m.bends || []).flatMap((b) => [row([b.radius, 1, -2.0202, b.mid ?? 0, 0, 0]), row([...(b.third ?? [0, 0]), b.miters ?? 0, b.fitting ?? 0, 0, 0]), row([0, 0])]));
  out.push('#$ RIGID', ...(m.rigids || []).map((w) => row([w.n ?? w, w.type ?? 0])), '#$ EXPJT');
  out.push('#$ RESTRANT', ...(m.restraints || []).flatMap((slots) => Array.from({ length: 6 }, (_, i) => {
    const s = slots[i];
    return s ? [row([s.node, s.type, s.stiffness ?? 1.75127e12, s.gap ?? 0, s.friction ?? 0.3, s.cnode ?? 0]), row(s.cos ?? own(s.type)), text100(s.tag || ''), text100('')]
      : [row([0, 0, 1.75127e12, 0, 0, 0]), row([0, 0, 0]), text100(''), text100('')];
  }).flat()));
  out.push('#$ DISPLMNT', '#$ FORCMNT', '#$ UNIFORM', '#$ WIND', '#$ OFFSETS', '#$ ALLOWBLS');
  out.push('#$ SIF&TEES', ...(m.sifs || []).flatMap((slots) => [row([slots[0].node, slots[0].type, slots[0].pad ?? 0, 0, 0, 0]), ...Array(4).fill(row([0, 0, 0, 0, 0, 0])), row([slots[1]?.node ?? 0, slots[1]?.type ?? 0, 0, 0, 0, 0]), ...Array(4).fill(row([0, 0, 0, 0, 0, 0]))]));
  out.push('#$ REDUCERS', ...(m.reducers || []).map((r) => row([r.od2, r.wall2 ?? 0, r.alpha ?? 10, ...(r.knuckle ?? [0, 0])])), '#$ FLANGES', '#$ EQUIPMNT', ...(m.equipment || []).flatMap(() => Array(6).fill(row([1, 0, 0, 0, 0, 0]))), '#$ MISCEL_1');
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
  assert.deepEqual(m.restraints[2].slots[0], { node: 50, type: 8, stiffness: 1.75127e12, gap: 2, friction: 0.3, cnode: 0, cosines: [0, 0, 0], tag: '', guid: '' });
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
  // A section whose count does not match CONTROL is not read; the second record it claims belongs to no element.
  assert.deepEqual(readCii(cii(hand1((x) => { x.control = { BEND: 2 }; }))).issues.map((i) => i.code), ['CII_SECTION_COUNT_MISMATCH', 'CII_RECORD_NOT_USED']);
  assert.deepEqual(readCii(cii(hand1((x) => { x.elements[1].ptr.rigid = 4; }))).issues.map((i) => i.code), ['CII_POINTER_BROKEN', 'CII_RECORD_NOT_USED']);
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
  assert.deepEqual(sup['A-1'].restraint, { kind: 'ANCHOR', frame: 'GLOBAL', direction: '', unilateral: false, gap: null, stiffness: null, ciiRigidStiffnessNPerCm: 1.75127e12, frictionCoefficient: 0, ciiRestraintCode: 1 });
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

test('WT01_C2 PSI XML differs from the pinned stage 1 output by one reducer-inlet field', () => {
  const r = convertUxmlToPsiXml(fromUxmlXml(readFileSync(FIX('WT01_C2.uxml'), 'utf8')), { sourceName: 'WT01_C2.uxml', dateTime: 'x', allowUnwrittenSprings: true });
  assert.deepEqual([...r.xmlText.matchAll(/<CiiReducerFrom>(\d+)<\/CiiReducerFrom>/g)].map((m) => m[1]), ['140']);
  const originalFields = r.xmlText.replace('        <CiiReducerFrom>140</CiiReducerFrom>\n', '');
  assert.equal(createHash('sha256').update(originalFields).digest('hex'), '226dcd653a94cc44666e32e2f2fbab841b4c41f9d1d27a2b6f9cc125f226dfae');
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

// Every comparison the helper makes is empty; `known` names the lists a test explains itself.
const allBack = (c, known = []) => {
  assert.deepEqual([c.uncoveredA, c.extraB, c.values], [[], [], []]);
  for (const k of ['restraints', 'rigids', 'bends', 'reducers', 'sifs', 'names']) if (!known.includes(k)) assert.deepEqual([k, c[k].missing], [k, []]);
  for (const k of ['restraints', 'rigids', 'bends', 'sifs']) if (!known.includes(k)) assert.deepEqual([k, c[k].extra], [k, []]);
};
const viaEngine = (a, opts = {}) => {
  const r2 = convertCiiToUxml(a, { sourceName: 'h.cii', createdAt: 'x', ...opts });
  assert.equal(r2.releaseBlocked, false, JSON.stringify(codes(r2, 'error')));
  const s1 = convertUxmlToPsiXml(fromUxmlXml(toUxmlXml(r2.doc)), { sourceName: 'h.uxml', dateTime: 'x' });
  assert.equal(s1.releaseBlocked, false, JSON.stringify(codes(s1, 'error')));
  const b = readCii(H.runEngine(python, root, s1.xmlText));
  return { r2, s1, b, c: H.compareCii(H.toYUp(a), b) };
};

test('fluid density remains exact on separate spans of the same CII branch', { skip: !python && 'python not found' }, () => {
  const source = readCii(cii({
    elements: [
      { from: 10, to: 20, d: [400, 0, 0], fluid: 100 },
      { from: 20, to: 30, d: [500, 0, 0], fluid: 1000 },
      { from: 30, to: 40, d: [600, 0, 0], fluid: 0 },
    ],
    coords: [[10, 0, 0, 0]],
  }));
  const { r2, s1, b, c } = viaEngine(source);
  assert.deepEqual(b.elements.map(e=>e.fluidDensityKgM3), [100, 1000, 0]);
  assert.equal((s1.xmlText.match(/<Branch>/g) ?? []).length, 1);
  assert.ok(!codes(s1).includes('UXML_CII_PROCESS_VARIES'));
  allBack(c);
  const regenerated = conv(H.runEngine(python, root, s1.xmlText));
  const densities = doc=>byType(doc, 'PIPE').map(pipe=>pipe.rawAttributes['FLUID-DENSITY-KG-M3']);
  assert.deepEqual(densities(fromUxmlXml(toUxmlXml(r2.doc))), [100, 1000, 0]);
  assert.deepEqual(densities(fromUxmlXml(toUxmlXml(regenerated.doc))), [100, 1000, 0]);
});

test('a mixed-density span that the native writer would contract blocks release', () => {
  for (const shortIndex of [0, 1]) {
    const elements = [400, 500, 600].map((length, i) => ({
      from: 10 + i * 10, to: 20 + i * 10, d: [i === shortIndex ? 5 : length, 0, 0],
      fluid: i === shortIndex ? 1000 : 100,
    }));
    const model = conv(cii({ elements, coords: [[10, 0, 0, 0]] }));
    const r = convertUxmlToPsiXml(fromUxmlXml(toUxmlXml(model.doc)));
    assert.equal(r.releaseBlocked, true);
    assert.ok(codes(r, 'error').includes('UXML_CII_SHORT_SPAN_FLUID_DENSITY'));
  }
});

test('round trip B through the engine: restraint codes and the hand models come back', { skip: !python && 'python not found' }, () => {
  const all = hand1((x) => { x.restraints[1] = [2, 3, 4, 13, 15, 16].map((type) => ({ node: 45, type })); x.restraints[2] = [{ node: 50, type: 17 }]; });
  const last = hand1((x) => { x.restraints[1] = [{ node: 45, type: 18 }]; x.restraints[2] = [{ node: 50, type: 9 }]; });
  for (const m of [hand1(), all, last]) allBack(viaEngine(readCii(cii(m))).c);
  const two = viaEngine(readCii(cii(hand2())));
  allBack(two.c);
  assert.deepEqual([two.c.reducers.a, two.c.reducers.b, two.c.reducers.extra], [1, 1, []]);
  const brokenSpan = two.s1.xmlText.replace(/<CiiReducerFrom>\d+<\/CiiReducerFrom>/, '<CiiReducerFrom>99999</CiiReducerFrom>');
  assert.throws(() => H.runEngine(python, root, brokenSpan), /no unique inlet-to-outlet CII span/);
});

test('source REST and LIM carry gap, axis and friction through both formats', { skip: !python && 'python not found' }, () => {
  const input = cii(hand1((m) => {
    m.restraints[1].push({ node: 45, type: 9, gap: 10, friction: 0 });
    m.restraints[1][0].stiffness = 5000;
  }));
  const { r2, b, c } = viaEngine(readCii(input));
  allBack(c);
  const limit = b.restraints.flatMap((entry) => entry.slots).find((slot) => slot.type === 9);
  assert.deepEqual([limit.gap, limit.friction], [10, 0]);
  const rest = b.restraints.flatMap((entry) => entry.slots).find((slot) => slot.type === 14);
  assert.deepEqual([rest.stiffness, rest.friction], [5000, 0.3]);
  const doc = fromUxmlXml(toUxmlXml(r2.doc));
  const support = doc.components.find((component) => Number(component.rawAttributes?.['CII-NODE']) === 45);
  const field = 'PIPETOOLS-SUPPORT-CLEARANCES';
  const projection = JSON.parse(support.rawAttributes[field]);
  assert.deepEqual(projection, { mappedRest: true, clearances: [
    { role: 'rest', axis: 'Z', neg: 0, pos: 'free' },
    { role: 'stop', axis: 'Y', neg: 10, pos: 10 },
  ] });
  for (const [changes, expected] of [[{ pos: 11 }, /equal clearances/], [{ axis: 'X' }, /axis does not match/]]) {
    support.rawAttributes[field] = JSON.stringify({ ...projection, clearances: [
      projection.clearances[0], { ...projection.clearances[1], ...changes },
    ] });
    const result = convertUxmlToPsiXml(doc);
    assert.equal(result.releaseBlocked, true);
    assert.match(result.diagnostics.find((d) => d.code === 'UXML_CII_CLEARANCE_NOT_REPRESENTABLE').message, expected);
  }
});

test('double-acting CII vertical restraint exports both clearance sides and round-trips its friction and stiffness', { skip: !python && 'python not found' }, () => {
  const input = cii(hand1(m => {
    Object.assign(m.restraints[1][0], { type: 3, gap: 2, friction: 0.3, stiffness: 5000 });
  }));
  const result = viaEngine(readCii(input));
  allBack(result.c);
  const doc = fromUxmlXml(toUxmlXml(result.r2.doc));
  const component = doc.components.find(c => c.type === 'SUPPORT' && Number(c.rawAttributes['CII-NODE']) === 45);
  const entry = doc.supports.find(s => s.componentId === component.id).restraint;
  assert.deepEqual([entry.direction, entry.unilateral, entry.gap, entry.stiffness, entry.frictionCoefficient], ['Z', false, 2, 500, 0.3]);
  const field = 'PIPETOOLS-SUPPORT-CLEARANCES';
  assert.deepEqual(JSON.parse(component.rawAttributes[field]), { mappedRest: true, clearances: [
    { role: 'rest', axis: 'Z', neg: 2, pos: 2 },
  ] });
  component.rawAttributes[field] = JSON.stringify({ mappedRest: true, clearances: [{ role: 'rest', axis: 'Z', neg: 2, pos: 'free' }] });
  const mismatched = convertUxmlToPsiXml(doc);
  assert.ok(codes(mismatched, 'error').includes('UXML_CII_CLEARANCE_NOT_REPRESENTABLE'));
  assert.equal(mismatched.releaseBlocked, true);
});

test('source bends retain radius and coordinates and state a local fit tolerance when needed', () => {
  const field = 'PIPETOOLS-ELBOW-TOLERANCE-MM';
  const shortBend = (length) => conv(cii(hand1((m) => {
    m.elements[2].d = [length, 0, 0];
    m.elements[3].d = [0, 0, -length];
    m.bends[0].radius = 114.3;
  })));
  const r = shortBend(114);
  assert.equal(r.releaseBlocked, false);
  const [elbow] = byType(fromUxmlXml(toUxmlXml(r.doc)), 'ELBOW');
  assert.deepEqual([elbow.rawAttributes.ANGLE, elbow.rawAttributes['BEND-RADIUS-MM'], elbow.rawAttributes[field]], [90, 114.3, 0.3]);
  assert.ok(codes(r).includes('CII_UXML_BEND_PROJECTION'));
  assert.ok(codes(shortBend(112), 'error').includes('CII_UXML_BEND_DOES_NOT_FIT'));
  const angled = conv(cii(hand1((m) => {
    m.elements[3].d = [900, 0, -900];
    m.elements[4].d = [700, 0, -700];
  })));
  assert.equal(angled.releaseBlocked, false);
  const attrs = byType(angled.doc, 'ELBOW')[0].rawAttributes;
  // The diagonal and axial tangent points round to slightly different lengths in serialized UXML.
  assert.deepEqual([attrs.ANGLE, attrs['BEND-RADIUS-MM'], attrs[field]], [45, 200, 0.001]);
});

test('source inline SIF types retain collinear nodes and both native record slots', { skip: !python && 'python not found' }, () => {
  const input = cii({
    elements: [{ from: 10, to: 20, d: [500, 0, 0], ptr: { sif: 1 } }, { from: 20, to: 30, d: [500, 0, 0] }],
    sifs: [[{ node: 10, type: 3 }, { node: 20, type: 5 }]], coords: [[10, 0, 0, 0]],
  });
  const { r2, b, c } = viaEngine(readCii(input));
  assert.deepEqual([byType(r2.doc, 'TEE').length, byType(r2.doc, 'OLET').length, b.elements.length], [0, 0, 2]);
  assert.deepEqual(b.sifs.map((record) => record.slots.map((slot) => slot.type)), [[3, 5]]);
  allBack(c);
  const invalid = fromUxmlXml(toUxmlXml(r2.doc));
  invalid.anchors.find((a) => a.meta?.ciiInlineSifType).meta.ciiInlineSifType = -1;
  assert.ok(codes(convertUxmlToPsiXml(invalid), 'error').includes('UXML_CII_INLINE_SIF_NOT_PLACED'));
});

/** Hand model 3: hand model 1 with a different value in every field the two directions carry. */
const FULL = { od: 219.1, wall: 8.18, ca: 1.5, insul: 60, insulDensity: 135, fluid: 870, material: 1, T: [210, 211, -22, 213, 214, 215, 216, 217, 218], P: [1100, 1201, 1302, 1403, 1504, 1605, 1706, 1807, 1908] };
const hand3 = (edit = (m) => m) => hand1((m) => {
  m.elements.forEach((e) => Object.assign(e, FULL));
  m.rigids = [1234.5];
  m.bends[0].radius = 305;
  m.restraints = [[{ node: 10, type: 1, friction: 0 }], [{ node: 45, type: 14, gap: 3, friction: 0.15 }, { node: 45, type: 8, gap: 4, friction: 0.25 }], [{ node: 50, type: 9, gap: 5, friction: 0.35 }]];
  m.nodenames = [{ from: 'A-1', to: '' }, { from: 'R-45', to: 'L-50' }];
  m.elements[4].ptr.nodename = 2;
  return edit(m) || m;
});
test('every value: reader -> UXML -> writer -> stage 1 -> engine, with a different value in every field', { skip: !python && 'python not found' }, () => {
  const a = readCii(cii(hand3()));
  assert.deepEqual(a.issues, []);
  const { r2, s1, b, c } = viaEngine(a);
  allBack(c);
  const raw = r2.doc.components.find((x) => x.rawAttributes['CII-ELEMENT'] === 4).rawAttributes;
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => [raw[`TEMPERATURE-${i}`], raw[`PRESSURE-${i}`]]), FULL.T.map((t, i) => [t, FULL.P[i]]));
  assert.deepEqual([raw['CORROSION-ALLOWANCE'], raw['INSULATION-THICKNESS'], raw['INSULATION-DENSITY-KG-M3'], raw['FLUID-DENSITY-KG-M3']], [1.5, 60, 135, 870]);
  assert.deepEqual(b.elements.map((e) => [e.temperatures, e.pressures]), b.elements.map(() => [FULL.T, FULL.P]));
  assert.ok(Math.abs(b.rigids[0].weightN - 1234.5) <= 0.01, `${b.rigids[0].weightN} N`);
  // The one value the engine replaces is named.
  assert.deepEqual(codes(s1), ['UXML_CII_MATERIAL_GENERIC', 'UXML_CII_INSULATION_DENSITY_REPLACED']);
});

test('reader: an ENGLISH file (inches, lb, F, psi) gives the same model as its SI twin', () => {
  const inch = (v) => v / 25.4; const f = (v) => v * 9 / 5 + 32; const n6 = (v) => Number(v.toPrecision(9));
  const en = readCii(cii(hand3((m) => {
    m.units = ENGLISH_UNITS;
    m.elements.forEach((e) => {
      e.d = e.d.map((v) => n6(inch(v)));
      for (const k of ['od', 'wall', 'ca', 'insul']) e[k] = n6(inch(e[k]));
      e.T = e.T.map((v) => n6(f(v))); e.P = e.P.map((v) => n6(v / 6.89476));
      e.fluid = n6(e.fluid / 27679.9 * 1e6); e.insulDensity = n6(e.insulDensity / 27679.9 * 1e6); // the builder divides by 1e6
    });
    m.rigids = [n6(1234.5 / 4.44822)]; m.bends[0].radius = n6(inch(305));
    m.coords = m.coords.map(([n, ...v]) => [n, ...v.map((x) => n6(inch(x)))]);
    m.restraints.flat().forEach((s) => { s.gap = n6(inch(s.gap ?? 0)); s.stiffness = 1e12; });
  })));
  assert.deepEqual(en.issues, []);
  const si = readCii(cii(hand3()));
  const near = (x, y, what) => assert.ok(Math.abs(x - y) <= 1e-5 * Math.max(1, Math.abs(y)), `${what}: ${x} / ${y}`);
  en.elements.forEach((e, i) => {
    const o = si.elements[i];
    for (const k of ['od', 'wall', 'ca', 'insul', 'fluidDensityKgM3', 'insulationDensityKgM3']) near(e[k], o[k], k);
    for (const k of ['delta', 'temperatures', 'pressures']) e[k].forEach((v, j) => near(v, o[k][j], `${k} ${j}`));
  });
  near(en.rigids[0].weightN, 1234.5, 'weight'); near(en.bends[0].radius, 305, 'radius'); near(en.coords[0].y, 1000, 'coords');
  en.restraints.forEach((r, i) => r.slots.forEach((s, j) => near(s.gap, si.restraints[i].slots[j].gap, 'gap')));
  near(en.restraints[0].slots[0].stiffness, 1.75127e12, 'stiffness');
});

// ---------- round 1 review ----------
const restraintsOf = (r) => Object.fromEntries(r.doc.supports.map((s) => [s.componentId, [s.restraint, ...(s.restraint.additionalRestraints || [])].map((x) => `${x.kind} ${x.direction}${x.unilateral ? ' one-way' : ''}`)]));
test('review r1 B1: the vertical axis is CONTROL row 3 field 6; row 4 counts equipment checks', () => {
  const plain = conv(cii(hand1()));
  const equip = conv(cii(hand1((x) => { x.equipment = [1]; x.elements[4].ptr.equipment = 1; })));
  assert.equal(equip.releaseBlocked, false, JSON.stringify(codes(equip, 'error')));
  assert.deepEqual(equip.doc.anchors, plain.doc.anchors); // still Y up
  assert.ok(equip.diagnostics.some((d) => d.code === 'CII_NOT_CARRIED' && /equipment check/.test(d.message)));
  assert.equal(readCii(cii(hand1((x) => { x.izup = 1; }))).izup, 1);
  assert.deepEqual(codes(conv(cii(hand1((x) => { x.izup = 2; }))), 'error'), ['CII_FIELD_UNREADABLE']);
  // A CAESAR II benchmark file that states Z up.
  const z = readCii(readFileSync(join(root, 'Benchmarks/Managejson to Input XML/B7410250/SYS-30-B7410250 [CII BENCHMARK]-2019.CII'), 'latin1'));
  assert.deepEqual([z.izup, z.elements.length, z.issues.filter((i) => i.severity === 'error')], [1, 54, []]);
});

const zUpHand = (codes45, code50) => hand1((x) => {
  x.izup = 1; x.coords = [[10, 0, 0, 1000]]; x.elements[3].d = [0, 800, 0]; x.elements[4].d = [0, 700, 0];
  x.restraints[1] = codes45.map((type) => ({ node: 45, type })); x.restraints[2] = [{ node: 50, type: code50 }];
});
test('review r1 B2: restraint axes follow the vertical axis, Y up and Z up', () => {
  const up = (m) => restraintsOf(conv(cii(m)));
  assert.deepEqual(up(zUpHand([15, 4, 2, 13, 16, 3], 14)), { 'A-1': ['ANCHOR '], 'CII-45': ['REST Z one-way', 'REST Z', 'RESTRAINT X', 'RESTRAINT X+ one-way', 'RESTRAINT X- one-way', 'RESTRAINT Y'], 'CII-50': ['RESTRAINT Y+ one-way'] });
  assert.deepEqual(up(zUpHand([18], 17)), { 'A-1': ['ANCHOR '], 'CII-45': ['RESTRAINT Z- one-way'], 'CII-50': ['RESTRAINT Y- one-way'] });
  assert.deepEqual(up(hand1((x) => { x.restraints[1] = [14, 3, 2, 13, 16, 4].map((type) => ({ node: 45, type })); x.restraints[2] = [15, 17, 18].map((type) => ({ node: 50, type })); })),
    { 'A-1': ['ANCHOR '], 'CII-45': ['REST Z one-way', 'REST Z', 'RESTRAINT X', 'RESTRAINT X+ one-way', 'RESTRAINT X- one-way', 'RESTRAINT Y'], 'CII-50': ['RESTRAINT Y- one-way', 'RESTRAINT Z- one-way', 'RESTRAINT Y+ one-way'] });
});
test('review r1 B2 through the engine: a Z-up model comes back as the same model, Y up', { skip: !python && 'python not found' }, () => {
  for (const m of [zUpHand([15, 4, 2, 13, 16, 3], 14), zUpHand([18], 17)]) {
    const { b, c } = viaEngine(readCii(cii(m)));
    assert.equal(b.izup, 0);
    allBack(c);
  }
});

test('review r1 B3: a skewed restraint blocks; its own axis, either way round, or no cosines is read', () => {
  const at45 = (type, cos) => conv(cii(hand1((x) => { x.restraints[1] = [{ node: 45, type, cos }]; })));
  for (const [type, cos] of [[2, [0.707107, 0, 0.707107]], [14, [0, 0.9, 0.4359]], [3, [0, 0, 1]], [14, [0, -1, 0]], [18, [0, 0.0872, -0.9962]], [17, [0, -0.9962, 0.0872]]]) assert.deepEqual(codes(at45(type, cos), 'error'), ['CII_UXML_RESTRAINT_SKEWED'], `${type} ${cos}`);
  for (const [type, cos] of [[2, [-1, 0, 0]], [17, [0, 1, 0]], [14, [0, 0, 0]], [16, [-1, 0, 0]], [16, [1, 0, 0]], [17, [0, -1, 0]], [18, [0, 0, -1]], [18, [0, 0, 1]]]) assert.equal(at45(type, cos).releaseBlocked, false, `${type} ${cos}`);
});

test('review r1 M1: a tee or weldolet at the small end of a reducer takes the small size', () => {
  const m = (type, next = {}) => ({
    elements: [{ from: 10, to: 20, d: [1000, 0, 0] }, { from: 20, to: 50, d: [150, 0, 0], ptr: { reducer: 1, sif: 1 } }, { from: 50, to: 70, d: [500, 0, 0], od: 114.3, wall: 6.02, ...next }, { from: 50, to: 60, d: [0, 0, -500], od: 60.3, wall: 3.91 }],
    reducers: [{ od2: 114.3, wall2: 6.02 }], sifs: [[{ node: 50, type }]], coords: [[10, 0, 0, 0]],
  });
  const olet = conv(cii(m(5)));
  assert.deepEqual(codes(olet, 'error'), []);
  assert.deepEqual(anchor(olet.doc, byType(olet.doc, 'OLET')[0].id, 'EP1'), { x: 1150, y: 57.15, z: 0 });
  const tee = conv(cii(m(3)));
  const [t] = byType(tee.doc, 'TEE');
  assert.deepEqual([t.bore, t.derived.engineeringGeometry], [100, { odMm: 114.3, wallThicknessMm: 6.02, branchOdMm: 60.3, branchWallThicknessMm: 3.91 }]);
  assert.ok(!codes(tee).includes('CII_UXML_RUN_SIZES_DIFFER'));
  // Header sides that really differ: named, and the tap sits on the larger.
  const differ = conv(cii(m(5, { od: 168.3, wall: 7.11 })));
  assert.ok(codes(differ).includes('CII_UXML_RUN_SIZES_DIFFER'));
  assert.equal(anchor(differ.doc, byType(differ.doc, 'OLET')[0].id, 'EP1').y, 84.15);
  const largeFirst = conv(cii({ ...m(5), elements: m(5).elements.map((e, i) => (i === 1 ? { ...e, ptr: { sif: 1 } } : e)), reducers: [] }));
  assert.ok(codes(largeFirst).includes('CII_UXML_RUN_SIZES_DIFFER'));
  assert.equal(anchor(largeFirst.doc, byType(largeFirst.doc, 'OLET')[0].id, 'EP1').y, 84.15);
});

test('review r1 M2: the temperature label is checked against its two factors', () => {
  const relabel = (units, to) => readCii(cii(hand1((x) => { x.units = units.map((l, i) => (i === 12 || i === 13 ? to : l)); }))).issues.map((i) => i.code);
  assert.deepEqual(relabel(SI_UNITS, '  F'), ['CII_UNITS_LABEL_FACTOR_MISMATCH']);
  assert.deepEqual(relabel(METRIC_F_UNITS, '  C'), ['CII_UNITS_LABEL_FACTOR_MISMATCH']);
  assert.deepEqual([relabel(SI_UNITS, '  C'), relabel(METRIC_F_UNITS, '  F')], [[], []]);
});

const TRACE_HEAD = 'uxmlId,uxmlType,psiType,node,position,note';
const traced = (m, rows) => conv(cii(m), { labels: parseStage1Trace([TRACE_HEAD, ...rows].join('\n')) });
test('review r1 M3/M4: rigid types from the CII, and a trace that does not fit it', () => {
  const typed = (type) => hand1((x) => { x.rigids = [{ n: 980.665, type }]; });
  const rigid = (r) => r.doc.components.find((c) => c.rawAttributes['CII-ELEMENT-TYPE'] === 'RIGID');
  const seen = [0, 1, 2, 3, 4].map((t) => { const r = conv(cii(typed(t))); return [rigid(r).type, rigid(r).rawAttributes['CII-RIGID-TYPE-NAME'] ?? '', codes(r).filter((c) => /RIGID/.test(c)).join()]; });
  assert.deepEqual(seen, [['UNKNOWN', '', 'CII_UXML_RIGID_TYPE_UNKNOWN'], ['VALVE', 'VALVE', ''], ['FLANGE', 'FLANGE', ''], ['UNKNOWN', 'FLANGE PAIR', 'CII_UXML_RIGID_COMBINED'], ['UNKNOWN', 'FLANGED VALVE', 'CII_UXML_RIGID_COMBINED']]);
  assert.deepEqual(conv(cii(typed(1))).doc.ports.filter((p) => /VALVE/.test(p.role)).length, 2);
  const flange = '"F1","FLANGE","FLAN","","1000 0 1000 -> 1500 0 1000",""';
  assert.equal(rigid(traced(typed(2), [flange])).id, 'F1');
  assert.deepEqual(codes(traced(typed(1), [flange]), 'error'), ['CII_UXML_TRACE_MISMATCH']); // the CII says valve
  // A row off the model is another model's trace; a row on it that names nothing is listed; weights from stage 1 are named.
  const foreign = traced(hand1(), [flange, '"V9","VALVE","VALV","","9000 0 1000 -> 9300 0 1000",""']);
  assert.deepEqual([foreign.releaseBlocked, codes(foreign, 'error')], [true, ['CII_UXML_TRACE_MISMATCH']]);
  assert.match(foreign.diagnostics.find((d) => d.code === 'CII_UXML_TRACE_MISMATCH').message, /1 of the trace's 2 component row\(s\).*VALVE V9/);
  const idle = traced(hand1(), [flange, '"T7","TEE","TEE","","500 0 1000",""']);
  assert.equal(idle.releaseBlocked, false);
  assert.match(idle.diagnostics.find((d) => d.code === 'CII_UXML_TRACE_ROWS_NOT_USED').message, /TEE T7/);
  assert.ok(codes(idle).includes('CII_UXML_RIGID_WEIGHT_FROM_STAGE1'));
  assert.ok(codes(traced(hand1(), ['"S1","SUPPORT","ATTA","","0 0 1000",""'])).includes('CII_UXML_TRACE_NOT_USED'));
  // A flange row beside the rigid's axis (within the trace tolerance) does not label it.
  assert.equal(rigid(traced(hand1(), ['"F1","FLANGE","FLAN","","1000 3 1000 -> 1500 3 1000",""'])).type, 'UNKNOWN');
  // Empty and quoted cells keep their columns.
  assert.deepEqual(parseStage1Trace(`${TRACE_HEAD}\n,"VALVE",,"","1 2 3","say ""hi"", twice"`)[0], { uxmlId: '', uxmlType: 'VALVE', psiType: '', node: '', position: '1 2 3', note: 'say "hi", twice' });
});

test('review r1 M5 and nit 2: a reducer record that reduces nothing is a pipe; a size step without a reducer is named', () => {
  const same = conv(cii(hand2((x) => { x.reducers = [{ od2: 168.3, wall2: 7.11 }]; })));
  assert.deepEqual([byType(same.doc, 'REDUCER').length, codes(same, 'error')], [0, []]);
  assert.ok(codes(same).includes('CII_UXML_REDUCER_WITHOUT_CHANGE'));
  assert.match(same.diagnostics.find((d) => d.code === 'CII_UXML_SECTION_CHANGE_WITHOUT_REDUCER').message, /35 \(168\.3x7\.11 to 114\.3x6\.02\)/);
  assert.ok(!codes(conv(cii(hand2()))).includes('CII_UXML_SECTION_CHANGE_WITHOUT_REDUCER'));
  // Small end first: EP1 is still the large end.
  const flipped = conv(cii({ elements: [{ from: 10, to: 20, d: [500, 0, 0], od: 114.3, wall: 6.02 }, { from: 20, to: 30, d: [150, 0, 0], od: 114.3, wall: 6.02, ptr: { reducer: 1 } }, { from: 30, to: 40, d: [500, 0, 0] }], reducers: [{ od2: 168.3, wall2: 7.11 }], coords: [[10, 0, 0, 0]] }));
  const [red] = byType(flipped.doc, 'REDUCER');
  assert.deepEqual([anchor(flipped.doc, red.id, 'EP1').x, anchor(flipped.doc, red.id, 'EP2').x, red.derived.engineeringGeometry.odMm, red.derived.engineeringGeometry.reducerSmallOdMm], [650, 500, 168.3, 114.3]);
});

test('review r1 M6: every pointer is checked, and a record no element uses blocks', () => {
  const errs = (edit) => readCii(cii(hand1(edit))).issues.filter((i) => i.severity === 'error').map((i) => i.code);
  assert.deepEqual(errs((x) => { x.elements[0].ptr.expjt = 7; }), ['CII_POINTER_BROKEN']);
  assert.deepEqual(errs((x) => { x.elements[0].ptr.offsets = 5; }), ['CII_POINTER_BROKEN']);
  assert.deepEqual(errs((x) => { x.elements[0].ptr.equipment = 1; }), ['CII_POINTER_BROKEN']);
  assert.deepEqual(errs((x) => { x.elements[0].ptr.restraint = -1; }), ['CII_POINTER_BROKEN', 'CII_RECORD_NOT_USED']);
  assert.deepEqual(errs((x) => { x.elements[0].ptr.restraint = 1.5; }), ['CII_POINTER_BROKEN', 'CII_RECORD_NOT_USED']);
  assert.deepEqual(errs((x) => { x.elements[0].ptr.restraint = '0'; }), ['CII_RECORD_NOT_USED']);
  assert.deepEqual(readCii(cii(hand1()).replace('#$ DISPLMNT\n', `#$ DISPLMNT\n${row([1, 2, 3, 4, 5, 6])}\n`)).issues.map((i) => i.code), ['CII_SECTION_COUNT_MISMATCH']);
  assert.deepEqual(readCii(cii(hand1((x) => { x.elements[0].ptr.nodename = 0; }))).issues.map((i) => `${i.severity} ${i.code}`), ['warning CII_NODENAME_NOT_USED']);
});

test('review r1 M10 and nits: data not carried is named, conflicts block', () => {
  const has = (m, severity, code) => { const r = conv(cii(m)); assert.ok(codes(r, severity).includes(code), `${code}: ${codes(r)}`); assert.equal(r.releaseBlocked, severity === 'error'); return r; };
  has(hand2((x) => { x.sifs[0][0].pad = 9.5; }), 'warning', 'CII_SIF_DATA_NOT_CARRIED');
  const order = has(hand2((x) => { x.sifs[1] = [{ node: 50, type: 5 }, { node: 50, type: 0 }]; }), 'warning', 'CII_UXML_MATERIAL_NAME_UNKNOWN');
  assert.equal(byType(order.doc, 'OLET').length, 1); // the stated type wins over 0, in either order
  has(hand2((x) => { x.sifs[1] = [{ node: 50, type: 5 }, { node: 50, type: 3 }]; }), 'error', 'CII_UXML_SIF_CONFLICT');
  has(hand1((x) => { x.sifs = [[{ node: 20, type: 3 }]]; x.elements[0].ptr.sif = 1; }), 'warning', 'CII_UXML_INLINE_SIF_RETAINED');
  has(hand1((x) => { x.sifs = [[{ node: 20, type: 0 }]]; x.elements[0].ptr.sif = 1; }), 'warning', 'CII_UXML_SIF_EMPTY_NOT_CARRIED');
  has(hand1((x) => { x.bends[0].miters = 3; }), 'warning', 'CII_UXML_MITER_NOT_CARRIED');
  has(hand1((x) => { x.bends[0].fitting = 12; }), 'warning', 'CII_BEND_DATA_NOT_CARRIED');
  assert.ok(!codes(conv(cii(hand1((x) => { x.bends[0].fitting = 7.11; })))).includes('CII_BEND_DATA_NOT_CARRIED')); // the pipe's own wall
  const spring = conv(cii(hand1((x) => { x.restraints[1][0].stiffness = 5000; })));
  assert.ok(codes(spring).includes('CII_UXML_RESTRAINT_STIFFNESS'));
  const held = spring.doc.supports.map((s) => s.restraint).find((r) => r.stiffness !== null);
  assert.deepEqual([held.stiffness, 'stiffnessUnit' in held], [500, false]); // 5000 N/cm in N/mm, the unit of every UXML
  has({ elements: [], coords: [] }, 'error', 'CII_NO_ELEMENTS');
  has(hand1((x) => { x.rigids = [-500]; }), 'error', 'CII_VALUE_NEGATIVE');
  has(hand1((x) => { x.elements[0].insul = -50; }), 'error', 'CII_VALUE_NEGATIVE');
  has(hand1((x) => { x.restraints[1][0].gap = -2; }), 'error', 'CII_VALUE_NEGATIVE');
  const unset = has(hand1((x) => { Object.assign(x.restraints[1][0], { gap: -1.0101, friction: -1.0101 }); }), 'warning', 'CII_VALUE_NOT_SET');
  assert.deepEqual([unset.doc.supports[1].restraint.gap, unset.doc.supports[1].restraint.frictionCoefficient], [null, 0]);
  has(hand1((x) => { x.reducers = [{ od2: 114.3, wall2: 6.02 }]; x.elements[1].ptr.reducer = 1; }), 'error', 'CII_UXML_RIGID_AND_REDUCER');
  has(hand1((x) => { x.bends.push({ radius: 300, mid: 38 }); x.elements[3] = { from: 45, to: 40, d: [0, 0, 800], ptr: { restraint: 2, bend: 2 } }; }), 'error', 'CII_UXML_BEND_TWICE');
  const twice = has(hand1((x) => { x.restraints[1] = [{ node: 45, type: 14 }, { node: 45, type: 14 }]; }), 'warning', 'CII_UXML_RESTRAINT_REPEATED');
  assert.equal(twice.doc.supports[1].restraint.additionalRestraints, undefined);
  has(hand1((x) => { x.restraints[1] = [{ node: 40, type: 14 }]; }), 'warning', 'CII_UXML_RESTRAINT_AT_BEND_CORNER');
  assert.deepEqual(readCii(`${cii(hand1())}${row([20, 0, 0, 0])}\n`).issues.map((i) => i.code), ['CII_SECTION_COUNT_MISMATCH']);
  const noMisc = readCii(cii(hand1()).replace(/#\$ MISCEL_1\n[^#]*/, ''));
  assert.deepEqual(noMisc.issues.map((i) => `${i.severity} ${i.code}`), ['warning CII_MATERIAL_NOT_READ']);
  // A branch point is a tee only when its run is straight within about 0.6 degrees.
  has(hand2((x) => { x.elements[1].d = [1000, 30, 0]; }), 'error', 'CII_UXML_TEE_RUN_NOT_STRAIGHT');
});

function roundTripB(name) {
  const a = readCii(readFileSync(FIX(name), 'utf8'));
  const r2 = convertCiiToUxml(a, { sourceName: name, createdAt: 'x' });
  assert.equal(r2.releaseBlocked, false, JSON.stringify(codes(r2, 'error')));
  const s1 = convertUxmlToPsiXml(fromUxmlXml(toUxmlXml(r2.doc)), { sourceName: name, dateTime: 'x' });
  assert.equal(s1.releaseBlocked, false, JSON.stringify(codes(s1, 'error')));
  const b = readCii(H.runEngine(python, root, s1.xmlText));
  // Stage 1's own trace fits the CII it made: every component row lies on the model.
  const back = convertCiiToUxml(b, { sourceName: name, labels: parseStage1Trace(uxmlPsiTraceToCsv(s1.trace)) });
  assert.deepEqual(codes(back, 'error'), []);
  return { a, r2, s1, back, c: H.compareCii(a, b) };
}
test('round trip B: RMS-BLOW-1 CII -> UXML -> CII keeps every span, value, restraint, rigid and bend', { skip: !python && 'python not found' }, () => {
  const { r2, c } = roundTripB('RMS-BLOW-1.step10.cii');
  assert.deepEqual([r2.summary.elements, r2.summary.elbows, r2.summary.tees, r2.summary.reducers, r2.summary.rigids, r2.summary.supports], [88, 11, 2, 1, 31, 22]);
  assert.deepEqual([c.spansA, c.uncoveredA.length, c.extraB.length, c.values.length], [88, 0, 0, 0]);
  assert.deepEqual([c.restraints.a, c.restraints.missing.length, c.restraints.extra.length], [22, 0, 0]);
  assert.deepEqual([c.rigids.a, c.rigids.missing.length, c.bends.a, c.bends.missing.length], [31, 0, 11, 0]);
  allBack(c, ['sifs']);
  // The SIF records at the two branches are back; the 14 of type 0 on plain nodes state nothing and are named.
  assert.deepEqual([c.sifs.b, c.sifs.missing.length, c.sifs.missing.every((x) => x.endsWith(':SIF 0')), codes(r2).includes('CII_UXML_SIF_EMPTY_NOT_CARRIED')], [2, 14, true, true]);
});
test('round trip B: BM2 (one piece, 11 closed loops) keeps every span, value, restraint, rigid and bend', { skip: !python && 'python not found' }, () => {
  const { s1, c } = roundTripB('BM2.step10.cii');
  assert.ok(codes(s1).includes('UXML_CII_LOOPS_FROM_CII'));
  assert.deepEqual([c.spansA, c.uncoveredA.length, c.extraB.length, c.values.length], [433, 0, 0, 0]);
  assert.deepEqual([c.restraints.a, c.restraints.missing.length, c.restraints.extra.length], [58, 0, 0]);
  assert.deepEqual([c.rigids.a, c.rigids.missing.length, c.bends.a, c.bends.missing.length], [144, 0, 65, 0]);
  allBack(c, ['sifs']);
  assert.deepEqual([c.sifs.b, c.sifs.missing.length, c.sifs.missing.every((x) => x.endsWith(':SIF 0'))], [32, 47, true]);
  assert.deepEqual([c.reducers.a, c.reducers.b, c.reducers.extra], [9, 9, []]);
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
    const [reducer] = byType(u2, 'REDUCER');
    assert.equal(byType(u2, 'REDUCER').length, 1);
    for (const role of ['EP1', 'EP2']) assert.ok(dist(anchor(u2, reducer.id, role), anchor(u1, 'RED1', role)) <= 0.01, role);
    assert.equal(reducer.derived.engineeringGeometry.reducerSmallOdMm, 168.3);
    if (withTrace) assert.equal(reducer.id, 'RED1');
    assert.ok(!codes(r).includes('CII_UXML_REDUCER_WITHOUT_CHANGE'));
    if (withTrace) assert.ok(codes(r).includes('CII_UXML_RIGID_WEIGHT_FROM_STAGE1'));
    // Rigids: 17.7, 17.7 and 144 kg go out as kg x 10 (N) and are read back / g, so 2% heavier (named above).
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

test('registry: a .cii input runs CII -> UXML in the browser; recoverable sections give review geometry and unreadable files give audit only', async () => {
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
  assert.deepEqual([bad.ok,bad.blocked,bad.reviewOnly],[true,false,true]);
  assert.deepEqual(bad.outputs.map(o=>o.name),['bad.geometry-review.uxml','bad_cii_uxml.trace.csv','bad_cii_uxml.audit.json']);
  const review=fromUxmlXml(bad.outputs[0].text);
  assert.equal(review.header.purpose,'geometry-review-only');
  assert.equal(review.header.analysisRelease,'BLOCKED');
  assert.ok(review.diagnostics.some(d=>d.code==='CII_UXML_SECTION_MISSING' && d.severity==='warning'));
  assert.ok(review.diagnostics.every(d=>d.severity!=='error'));
  const receipt=JSON.parse(bad.outputs[2].text);
  assert.ok(receipt.strictDiagnostics.some(d=>d.code==='CII_UXML_SECTION_MISSING' && d.severity==='error'));
  assert.equal(receipt.summary.errors,0);
  const empty=await c.run({inputFiles:[{role:'primary',name:'empty.cii',bytes:enc('')}],options:{}});
  assert.equal(empty.blocked,true);
  assert.deepEqual(empty.outputs.map(o=>o.name),['empty_cii_uxml.audit.json','empty_cii_uxml.trace.csv']);
  // An unreadable trace is named, and counted in the summary.
  const junk = await c.run({ inputFiles: [{ role: 'primary', name: 'hand.cii', bytes: enc(cii(hand1())) }, { role: 'secondary', name: 't.csv', bytes: enc('a,b\n1,2') }], options: {} });
  const audit = JSON.parse(junk.outputs[2].text);
  assert.ok(audit.diagnostics.some((d) => d.code === 'CII_UXML_TRACE_UNREADABLE'));
  assert.equal(audit.summary.warnings, audit.diagnostics.filter((d) => d.severity === 'warning').length);
});

/** 10-20 pipe, 20-30 rigid (5000 N) that ends on a branch node, 30-40 pipe, 30-50 branch. */
const rigidAtBranch = (edit = (m) => m) => {
  const m = {
    elements: [{ from: 10, to: 20, d: [1000, 0, 0] }, { from: 20, to: 30, d: [400, 0, 0], ptr: { rigid: 1, sif: 1 } }, { from: 30, to: 40, d: [1000, 0, 0] }, { from: 30, to: 50, d: [0, 0, -500], od: 60.3, wall: 3.91 }],
    rigids: [{ n: 5000, type: 1 }], sifs: [[{ node: 30, type: 3 }]], coords: [[10, 0, 0, 0]],
  };
  return edit(m) || m;
};
const rigidsOf = (b) => b.elements.filter((e) => e.ptr.rigid).map((e) => [e.from, e.to, b.rigids[e.ptr.rigid - 1].weightN]);
test('review r2 B1 through the engine: a rigid that ends on a tee, an olet or a closed loop keeps its record and weight', { skip: !python && 'python not found' }, () => {
  const layouts = {
    tee: rigidAtBranch(),
    'tee with a named support': rigidAtBranch((x) => { x.restraints = [[{ node: 30, type: 14, gap: 2 }]]; x.elements[1].ptr.restraint = 1; x.nodenames = [{ from: '', to: 'PS-30' }]; x.elements[1].ptr.nodename = 1; }),
    weldolet: rigidAtBranch((x) => { x.sifs[0][0].type = 5; }),
    'flanges on both sides': rigidAtBranch((x) => { x.rigids.push({ n: 700, type: 2 }); x.elements[2] = { from: 30, to: 40, d: [300, 0, 0], ptr: { rigid: 2 } }; }),
    'rigids all round, with a support': rigidAtBranch((x) => {
      x.rigids.push({ n: 700, type: 2 }, { n: 800, type: 2 });
      x.elements[2] = { from: 30, to: 40, d: [300, 0, 0], ptr: { rigid: 2 } }; x.elements[3].ptr = { rigid: 3 };
      x.restraints = [[{ node: 30, type: 14, gap: 2 }]]; x.nodenames = [{ from: '', to: 'PS-31' }]; Object.assign(x.elements[1].ptr, { restraint: 1, nodename: 1 });
    }),
    'branch of one rigid': rigidAtBranch((x) => { x.rigids.push({ n: 800, type: 2 }); x.elements[3].ptr = { rigid: 2 }; }),
    'crossover on a second header': {
      elements: [{ from: 10, to: 20, d: [1000, 0, 0], ptr: { sif: 1 } }, { from: 20, to: 30, d: [1000, 0, 0] }, { from: 20, to: 60, d: [0, 0, -600] }, { from: 60, to: 70, d: [0, 0, -400], ptr: { rigid: 1, sif: 2 } }, { from: 40, to: 70, d: [1000, 0, 0] }, { from: 70, to: 80, d: [1000, 0, 0] }],
      rigids: [{ n: 5000, type: 1 }], sifs: [[{ node: 20, type: 3 }], [{ node: 70, type: 3 }]], coords: [[10, 0, 0, 0]],
    },
  };
  for (const [name, m] of Object.entries(layouts)) {
    const { b, c } = viaEngine(readCii(cii(m)));
    allBack(c);
    assert.deepEqual(rigidsOf(b).map((r) => r[2]), m.rigids.map((r) => r.n), name);
  }
  // The trace follows the node that stays, also where the rigid closes a loop.
  const cross = viaEngine(readCii(cii(layouts['crossover on a second header'])));
  const [[from, to]] = rigidsOf(cross.b);
  assert.equal(cross.s1.trace.find((x) => x.uxmlType === 'VALVE').node, `${from}/${to}`);
  // Rigids only, from the open end on: the first one's own size starts the line.
  const only = viaEngine(readCii(cii({ elements: [{ from: 10, to: 20, d: [300, 0, 0], ptr: { rigid: 1 } }, { from: 20, to: 30, d: [400, 0, 0], ptr: { rigid: 2 } }], rigids: [100, 200], coords: [[10, 0, 0, 0]] })));
  allBack(only.c);
});

test('review r2 M1-M3 through the engine: its own restraint signs, own materials and plant coordinates', { skip: !python && 'python not found' }, () => {
  for (const type of [16, 17, 18]) {
    const { b, c } = viaEngine(readCii(cii(hand1((x) => { x.restraints[1] = [{ node: 45, type, cos: [16, 17, 18].map((k) => (k === type ? -1 : 0)) }]; }))));
    allBack(c);
    assert.deepEqual(codes(convertCiiToUxml(b, { sourceName: 'b.cii' }), 'error'), [], `type ${type} is read back`);
  }
  // Every element keeps its own material; a rigid's other process values are named.
  const own = viaEngine(readCii(cii(hand1((x) => { [1, 321, 102, 102, 103].forEach((v, i) => { x.elements[i].material = v; }); }))));
  allBack(own.c);
  assert.ok(!codes(own.s1).includes('UXML_CII_PROCESS_VARIES'));
  for (const set of [{ T1: 350 }, { P1: 9000 }]) {
    const hot = viaEngine(readCii(cii(hand1((x) => { Object.assign(x.elements[1], set); }))));
    assert.equal(hot.c.values.length, 1);
    assert.match(hot.s1.diagnostics.find((d) => d.code === 'UXML_CII_PROCESS_VARIES').message, /1 rigid\(s\) or reducer\(s\).*el2/);
  }
  const weightedDensity = viaEngine(readCii(cii(hand1((x) => { x.elements[1].fluid = 100; }))));
  allBack(weightedDensity.c);
  assert.equal(weightedDensity.b.elements.find(e=>e.ptr.rigid>0).fluidDensityKgM3, 100);
  assert.ok(!codes(weightedDensity.s1).includes('UXML_CII_PROCESS_VARIES'));
  // A reducer's own wall.
  const thick = viaEngine(readCii(cii(hand2((x) => { x.elements[3].wall = 9; }))));
  allBack(thick.c, ['reducers']);
  const far = viaEngine(readCii(cii(hand1((x) => { x.coords = [[10, 500000, 12345.678, -1000500]]; }))));
  allBack(far.c);
  assert.deepEqual(far.b.coords[0], { node: 10, x: 500000, y: 12345.678, z: -1000500 });
});

test('review r2 nits: values that change on the way are named', () => {
  const s1of = (m) => convertUxmlToPsiXml(fromUxmlXml(toUxmlXml(conv(cii(m)).doc)), { sourceName: 'h.uxml', dateTime: 'x' });
  const english = (edit) => readCii(cii(hand1((x) => { x.units = METRIC_F_UNITS; edit(x); })));
  assert.ok(english((x) => { x.elements[0].T = [100, 32]; }).issues.some((i) => i.code === 'CII_TEMPERATURE_ZERO_C'));
  assert.ok(!english((x) => { x.elements[0].T = [100, 33]; }).issues.some((i) => i.code === 'CII_TEMPERATURE_ZERO_C'));
  // Two SIF types at a node without a branch: not carried anyway, so named only.
  const plain = conv(cii(hand1((x) => { x.sifs = [[{ node: 45, type: 7 }, { node: 45, type: 8 }]]; x.elements[3].ptr.sif = 1; })));
  assert.deepEqual(codes(plain, 'error'), []);
  assert.match(plain.diagnostics.find((d) => d.code === 'CII_UXML_SIF_NOT_CARRIED').message, /45 \(type 7 and 8\)/);
  // A loop that does not close says so, with its gap.
  const loop = conv(cii({ elements: [{ from: 10, to: 20, d: [1000, 0, 0] }, { from: 20, to: 30, d: [0, 0, 1000] }, { from: 30, to: 40, d: [-1000, 0, 0] }, { from: 40, to: 10, d: [0, 0, -1008.4] }], coords: [[10, 0, 0, 0]] }));
  assert.equal(loop.releaseBlocked, true);
  assert.match(loop.diagnostics.find((d) => d.severity === 'error').message, /8\.4 mm.*a loop that does not close/);
  // Pieces are counted by connection: a closed crossover is one, two separate lines are two.
  const two = s1of({ elements: [{ from: 10, to: 20, d: [1000, 0, 0] }, { from: 30, to: 40, d: [1000, 0, 0] }], coords: [[10, 0, 0, 0], [30, 0, 0, 5000]] });
  assert.match(two.diagnostics.find((d) => d.code === 'UXML_CII_PIECES_FROM_CII').message, /has 2 unconnected/);
  assert.ok(!codes(s1of(rigidAtBranch())).includes('UXML_CII_PIECES_FROM_CII'));
  // Reducer walls, a rigid short enough to be merged, the reducer record, lost types, a Z-up model.
  const red = s1of(hand2((x) => { x.reducers[0].wall2 = 9; }));
  assert.ok(codes(red).includes('UXML_CII_REDUCER_WALL_REPLACED'));
  assert.ok(!codes(s1of(hand2())).includes('UXML_CII_REDUCER_WALL_REPLACED'));
  assert.match(s1of(hand1((x) => { x.elements[1].d = [5, 0, 0]; })).diagnostics.find((d) => d.code === 'UXML_CII_WEIGHT_NOT_CARRIED').message, /100 kg/);
  assert.ok(codes(s1of(rigidAtBranch())).includes('UXML_CII_RIGID_TYPE_NOT_WRITTEN'));
  assert.ok(codes(s1of(hand2((x) => { x.sifs[0][0].type = 14; x.sifs[1][0].type = 14; }))).includes('UXML_CII_SIF_TYPE_NOT_WRITTEN'));
  assert.ok(codes(conv(cii(hand1((x) => { x.izup = 1; x.restraints[1][0].type = 15; })))).includes('CII_UXML_Z_UP'));
  // A change of any pressure case between pipes is named.
  assert.ok(codes(s1of(hand1((x) => { x.elements[4].P = [1000, 0, 5]; }))).includes('UXML_CII_PROCESS_VARIES'));
});

test('review r2: what must block blocks, and unit tables, sizes and SIF types are read as stated', () => {
  const counted = (control) => readCii(cii(hand1((x) => { x.control = control; }))).issues.filter((i) => i.severity === 'error').map((i) => i.code);
  assert.ok(counted({ HANGERS: 1 }).includes('CII_HANGER_NOT_SUPPORTED'));
  const offsets = cii(hand1()).split('\n'); offsets[offsets.indexOf('#$ CONTROL') + 3] = row([0, 0, 1, 0, 0, 0]);
  assert.ok(readCii(offsets.join('\n')).issues.some((i) => i.severity === 'error' && i.code === 'CII_OFFSETS_NOT_SUPPORTED'));
  // Loads the UXML has no place for: named by section.
  for (const [at, what] of [[0, /uniform loads/], [1, /wind/]]) {
    const lines = cii(hand1()).split('\n'); lines[lines.indexOf('#$ CONTROL') + 3] = row([at === 0 ? 1 : 0, at === 1 ? 1 : 0, 0, 0, 0, 0]);
    assert.ok(readCii(lines.join('\n')).issues.some((i) => what.test(i.message)), String(what));
  }
  const unused = (edit) => readCii(cii(edit)).issues.filter((i) => i.severity === 'error').map((i) => i.code);
  assert.deepEqual(unused(hand2((x) => { x.elements[4].ptr.sif = 0; })), ['CII_RECORD_NOT_USED']);
  // A rigid's own size is not the header's: the olet's tap and the tee take the pipe's.
  const fat = (type) => conv(cii(rigidAtBranch((x) => { Object.assign(x.elements[1], { od: 219.1, wall: 8.18 }); x.sifs[0][0].type = type; })));
  assert.equal(anchor(fat(5).doc, byType(fat(5).doc, 'OLET')[0].id, 'EP1').y, 84.15);
  assert.equal(byType(fat(3).doc, 'TEE')[0].derived.engineeringGeometry.odMm, 168.3);
  for (const type of [4, 5, 15, 16]) assert.equal(byType(conv(cii(hand2((x) => { x.sifs[1][0].type = type; }))).doc, 'OLET').length, 1, `type ${type}`);
  // A trace 20 mm off the model does not fit it.
  assert.deepEqual(codes(traced(hand1(), ['"F1","FLANGE","FLAN","","1000 20 1000 -> 1500 20 1000",""']), 'error'), ['CII_UXML_TRACE_MISMATCH']);
  // MPa and kN: the same model in other units, and mixed length units are refused.
  const label = (at, text, k, factor) => SI_UNITS.map((l, i) => (i === at ? `  ${text}` : i === Math.floor(k / 6) ? row(l.match(/.{1,13}/g) && l.trim().split(/\s+/).map((v, j) => (j === k % 6 ? factor : v))) : l));
  const mpa = readCii(cii(hand1((x) => { x.units = label(14, 'MPa', 8, '0.00689476'); x.elements.forEach((e) => { e.P1 = 1; }); })));
  assert.deepEqual([mpa.issues, mpa.elements[0].pressures[0]], [[], 1000]);
  const kn = readCii(cii(hand1((x) => { x.units = label(7, 'kN', 1, '0.00444822'); x.rigids = [0.980665]; })));
  assert.deepEqual([kn.issues, Math.round(kn.rigids[0].weightN * 1000) / 1000], [[], 980.665]);
  assert.ok(readCii(cii(hand1((x) => { x.units = label(25, 'cm.', 19, '2.54'); }))).issues.some((i) => i.severity === 'error'));
  // Data named: knuckle radii, weightless rigids, the 0.01 mm wall, values beyond the ones carried; a reducer with no second wall.
  assert.ok(codes(conv(cii(hand1((x) => { x.rigids = [0]; })))).includes('CII_UXML_RIGID_WEIGHTLESS'));
  assert.ok(codes(conv(cii(hand1((x) => { x.elements.forEach((e) => { e.wall = 0.01; }); })))).includes('CII_UXML_WALL_PLACEHOLDER'));
  const noWall = byType(conv(cii(hand2((x) => { x.reducers[0].wall2 = 0; }))).doc, 'REDUCER')[0].derived.engineeringGeometry;
  assert.ok(Object.values(noWall).every((v) => v > 0), JSON.stringify(noWall));
  assert.deepEqual(readCii(cii(hand1((x) => { x.bends[0].third = [45, 38]; }))).bends[0].points.map((q) => q.node), [39, 38]);
  assert.ok(codes(conv(cii(hand2((x) => { x.reducers[0].knuckle = [25, 0]; })))).includes('CII_REDUCER_DATA_NOT_CARRIED'));
  assert.ok(codes(conv(cii(hand1((x) => { x.elements[0].raw = { 28: 2.03e8 }; })))).includes('CII_UXML_ELEMENT_VALUES_NOT_CARRIED'));
  // A trace valve does not name a flange pair; the CII's own weight is kept beside the kg.
  assert.deepEqual(codes(traced(hand1((x) => { x.rigids = [{ n: 980.665, type: 3 }]; }), ['"V1","VALVE","VALV","","1000 0 1000 -> 1500 0 1000",""']), 'error'), ['CII_UXML_TRACE_MISMATCH']);
  const kept = conv(cii(hand1())).doc;
  assert.deepEqual(kept.components.filter((c) => c.rawAttributes['CII-ELEMENT-TYPE'] === 'RIGID').map((c) => [c.rawAttributes.WEIGHT, c.rawAttributes['CII-RIGID-WEIGHT-N']]), [[100, 980.665]]);
  kept.components[0].rawAttributes.NOTE = 'A&B <1>';
  assert.equal(fromUxmlXml(toUxmlXml(kept)).components[0].rawAttributes.NOTE, 'A&B <1>');
  assert.doesNotMatch(toUxmlXml(kept), /&(?!amp;|lt;|gt;|quot;|apos;|#)/); // a strict XML reader refuses a bare &
  // A wall step alone is named.
  assert.match(conv(cii(hand1((x) => { x.elements[4].wall = 9; }))).diagnostics.find((d) => d.code === 'CII_UXML_SECTION_CHANGE_WITHOUT_REDUCER').message, /45 \(168\.3x7\.11 to 168\.3x9\)/);
  // A support between a rigid and a pipe goes on the pipe; & in a name survives the writer.
  const held = conv(cii(hand1((x) => { x.restraints[0] = [{ node: 30, type: 14 }]; x.elements[0].ptr.restraint = 0; x.elements[1].ptr.restraint = 1; x.nodenames = [{ from: '', to: 'A&B <1>' }]; x.elements[0].ptr.nodename = 0; x.elements[1].ptr.nodename = 1; })));
  const s30 = held.doc.supports.find((s) => s.componentId === 'A&B <1>');
  assert.equal(held.doc.components.find((c) => c.id === s30.hostCandidates[0].componentId).type, 'PIPE');
  assert.ok(fromUxmlXml(toUxmlXml(held.doc)).supports.some((s) => s.componentId === 'A&B <1>'));
});

test('review r2 through the engine: SIF types 1-6 come back as they were', { skip: !python && 'python not found' }, () => {
  for (const type of [1, 2, 3, 4, 5, 6]) allBack(viaEngine(readCii(cii(rigidAtBranch((x) => { x.sifs[0][0].type = type; })))).c);
});

/** Straight pipes 10-20-30-..., 1000 mm each, with one set of values per pipe. */
const pipesOf = (sets, more = {}) => ({ elements: sets.map((v, i) => ({ from: 10 * (i + 1), to: 10 * (i + 2), d: [1000, 0, 0], ...v })), coords: [[10, 0, 0, 0]], ...more });
/** A 1000 mm line whose large end is listed last, so the walk meets 10-20 before 20-30: the change is at node 20. */
const againstOrder = (edit) => {
  const big = { od: 219.1, wall: 8.18 };
  const m = {
    elements: [{ from: 20, to: 30, d: [1000, 0, 0], material: 102, ca: 3, insul: 50 }, { from: 10, to: 20, d: [1000, 0, 0] }, { from: 5, to: 10, d: [200, 0, 0], ...big, ptr: { reducer: 1 } }, { from: 1, to: 5, d: [1000, 0, 0], ...big }],
    reducers: [{ od2: 168.3, wall2: 7.11 }], coords: [[1, 0, 0, 0]],
  };
  edit(m);
  return m;
};
test('review r3 B1 through the engine: material, CA and insulation that change along a line stay on their element', { skip: !python && 'python not found' }, () => {
  const layouts = {
    'plain joints': pipesOf([{ material: 1 }, { material: 102 }, { material: 102 }, { material: 1 }]),
    'CA alone': pipesOf([{ ca: 1 }, { ca: 3 }]),
    'insulation alone': pipesOf([{ insul: 0 }, { insul: 50 }]),
    'a changed pipe right before a rigid': pipesOf([{ ca: 1 }, { ca: 3, insul: 20, material: 102 }, { d: [400, 0, 0], ptr: { rigid: 1 } }, {}], { rigids: [500] }),
    'a rest, against the file order': againstOrder((x) => { x.restraints = [[{ node: 20, type: 14 }]]; x.elements[0].ptr = { restraint: 1 }; }),
    'a weldolet, against the file order': againstOrder((x) => { x.sifs = [[{ node: 20, type: 5 }]]; x.elements[0].ptr = { sif: 1 }; x.elements.push({ from: 20, to: 60, d: [0, 0, -500], od: 60.3, wall: 3.91, material: 321 }); }),
    'a tee': { ...pipesOf([{ material: 1, ca: 1 }, { material: 102, ca: 3 }]), sifs: [[{ node: 20, type: 3 }]], elements: [{ from: 10, to: 20, d: [1000, 0, 0], ptr: { sif: 1 } }, { from: 20, to: 30, d: [1000, 0, 0], material: 102, ca: 3 }, { from: 20, to: 40, d: [0, 0, -700], material: 321, ca: 0, insul: 80 }] },
    'a rigid that ends on a tee': rigidAtBranch((x) => { Object.assign(x.elements[1], { material: 321, ca: 2, insul: 30 }); Object.assign(x.elements[2], { material: 102 }); }),
    'a rigid, a bend and restrained ends': hand1((x) => { [1, 321, 102, 103, 104].forEach((v, i) => Object.assign(x.elements[i], { material: v, ca: i, insul: 10 * i })); }),
    'an anchored start': pipesOf([{ material: 321, ca: 2, ptr: { restraint: 1 } }, { material: 102, ca: 1 }], { restraints: [[{ node: 10, type: 1, friction: 0 }, { node: 20, type: 14 }]] }),
  };
  for (const [name, m] of Object.entries(layouts)) {
    const { s1, c } = viaEngine(readCii(cii(m)));
    assert.deepEqual([name, c.uncoveredA, c.extraB, c.values, c.restraints.missing, c.rigids.missing, c.sifs.missing], [name, [], [], [], [], [], []]);
    // All of it is back, so nothing is reported as replaced.
    assert.deepEqual([name, codes(s1).filter((x) => /PROCESS_VARIES|COMPONENT_VALUES/.test(x))], [name, []]);
  }
});

test('review r3 M1: a pipe added to a UXML read from a CII states its own material', { skip: !python && 'python not found' }, () => {
  const doc = fromUxmlXml(toUxmlXml(conv(cii({ ...pipesOf([{ material: 1 }, { material: 321, d: [400, 0, 0], ptr: { rigid: 1 } }, {}]), rigids: [500] })).doc));
  const added = doc.components.filter((c) => c.type === 'PIPE').at(-1);
  for (const k of Object.keys(added.rawAttributes)) if (/^CII-/.test(k)) delete added.rawAttributes[k];
  Object.assign(added.rawAttributes, { MATERIAL: 'A106-B', 'CATALOGUE-FIELD-SOURCES': JSON.stringify({ odMm: { sourceValue: 168.3 }, wallThicknessMm: { sourceValue: 7.11 } }) });
  const r = convertUxmlToPsiXml(doc, { sourceName: 'h.uxml', dateTime: 'x' });
  assert.deepEqual(codes(r, 'error'), []);
  assert.deepEqual(readCii(H.runEngine(python, root, r.xmlText)).elements.map((e) => e.materialNumber), [1, 321, 1]);
});

test('review r3 M2 and nits: named limits, names, COORDS spacing, material 0, trace nodes', { skip: !python && 'python not found' }, () => {
  const s1of = (m) => convertUxmlToPsiXml(fromUxmlXml(toUxmlXml(conv(cii(m)).doc)), { sourceName: 'h.uxml', dateTime: 'x' });
  const small = { od: 60.3, wall: 3.91 };
  const bypass = (type) => ({
    elements: [{ from: 10, to: 20, d: [1000, 0, 0], ptr: { sif: 1 } }, { from: 20, to: 30, d: [2000, 0, 0], ptr: { sif: 2 } }, { from: 30, to: 40, d: [1000, 0, 0] }, { from: 20, to: 50, d: [0, 0, -800], ...small }, { from: 50, to: 60, d: [2000, 0, 0], ...small }, { from: 60, to: 30, d: [0, 0, 800], ...small }],
    sifs: [[{ node: 20, type }], [{ node: 30, type }]], coords: [[10, 0, 0, 0]],
  });
  const loop = s1of(bypass(5));
  assert.deepEqual(codes(loop, 'error'), []);
  const ring = readCii(H.runEngine(python, root, loop.xmlText)).elements;
  assert.equal(ring.length, 6);
  assert.equal(ring.at(-1).to, ring[1].to);
  assert.deepEqual(codes(s1of(bypass(3)), 'error'), []);
  // A name on a node without a restraint is named; a support's name is not.
  const named = conv(cii(hand1((x) => { x.nodenames.push({ from: 'PLAIN-30', to: '' }); x.elements[2].ptr.nodename = 2; })));
  assert.match(named.diagnostics.find((d) => d.code === 'CII_UXML_NODE_NAME_NOT_CARRIED').message, /^1 .*30 \(PLAIN-30\)/);
  assert.ok(!codes(conv(cii(hand1()))).includes('CII_UXML_NODE_NAME_NOT_CARRIED'));
  // COORDS: four numbers apart are read as they stand, whatever the spacing; touching ones by their columns.
  const coordsRow = (text) => { const lines = cii(hand1()).split('\n'); const i = lines.indexOf('#$ COORDS'); lines[i + 2] = text; return readCii(lines.join('\n')).coords[0]; };
  assert.deepEqual(coordsRow('             10  0.0000          0.0000          -100500.00'), { node: 10, x: 0, y: 0, z: -100500 });
  assert.deepEqual(coordsRow('10 1 2 3'), { node: 10, x: 1, y: 2, z: 3 });
  assert.deepEqual(coordsRow('             10  500000.0000   12345.6780-1000500.0000'), { node: 10, x: 500000, y: 12345.678, z: -1000500 });
  // A rigid with material 0 takes the line's, with a message.
  const zero = s1of(hand1((x) => { x.elements[1].material = 0; }));
  assert.match(zero.diagnostics.find((d) => d.code === 'UXML_CII_COMPONENT_MATERIAL_FROM_LINE').message, /^1 .*el2/);
  assert.ok(!codes(s1of(hand1())).includes('UXML_CII_COMPONENT_MATERIAL_FROM_LINE'));
  // A support on a tee: one node, in the trace as in the CII, with its restraint once.
  const rest = viaEngine(readCii(cii(hand2((x) => { x.restraints = [[{ node: 20, type: 14 }]]; x.elements[0].ptr = { restraint: 1 }; }))));
  allBack(rest.c, ['reducers']);
  assert.equal(String(rest.s1.trace.find((x) => x.uxmlType === 'SUPPORT').node), String(rest.b.restraints[0].slots[0].node));
  // An olet joins its branch to the header when pieces are counted.
  assert.ok(!codes(s1of(hand2())).includes('UXML_CII_PIECES_FROM_CII'));
  // A rigid with the line's OD and its own wall keeps it.
  allBack(viaEngine(readCii(cii(hand1((x) => { x.elements[1].wall = 12.7; })))).c);
});

test('editor hand-off: one certain host per support, and directions in the words the editor reads', () => {
  // RESTRAINT_DIRECTIONS of GLB-PCF-2.5-Editor core/engineering/support-restraints.js (02b25046). It reads no direction from +X,
  // and it attaches a support only when exactly one host is EXPLICIT_ENGINEERING (or EXACT_SOURCE).
  const words = ['X', 'Y', 'Z', 'AXIAL', 'LATERAL', 'LATERAL_2'].flatMap((d) => [d, `${d}+`, `${d}-`]);
  const TYPES = [2, 3, 4, 8, 9, 13, 14, 15, 16, 17, 18];
  const line = (izup, at) => conv(cii(pipesOf([...TYPES.map((_, i) => ({ ptr: { restraint: i + 1 } })), {}], { izup, restraints: TYPES.map((type, i) => [{ node: 10 * (i + at), type }]) })));
  const said = (r) => r.doc.supports.map((s) => s.restraint.direction);
  assert.deepEqual(said(line(0, 2)), ['X', 'Z', 'Y', 'LATERAL', 'AXIAL', 'X+', 'Z', 'Y-', 'X-', 'Z-', 'Y+']);
  assert.deepEqual(said(line(1, 2)), ['X', 'Y', 'Z', 'LATERAL', 'AXIAL', 'X+', 'Y+', 'Z', 'X-', 'Y-', 'Z-']);
  for (const r of [line(0, 2), line(1, 2)]) for (const d of said(r)) assert.ok(words.includes(d), d);
  // The certain host is the pipe that carries the restraint, at its end (at 2) or at its start (at 1); the other pipe there is named too.
  for (const at of [1, 2]) line(0, at).doc.supports.forEach((s, i) => {
    const hosts = s.hostCandidates.map((h) => [h.componentId.match(/el(\d+)$/)[1], h.confidence]);
    const other = at === 2 ? i + 2 : i;
    assert.deepEqual(hosts, [[String(i + 1), 'EXPLICIT_ENGINEERING'], ...(other ? [[String(other), 'TOPOLOGY_INFERRED']] : [])]);
  });
  // A station is on its pipe: never past its end, not even by rounding (the editor refuses such a host).
  for (const name of ['RMS-BLOW-1.step10.cii', 'BM2.step10.cii']) {
    const d = conv(readFileSync(FIX(name), 'latin1')).doc;
    const length = (id) => { const [a, b] = ['EP1', 'EP2'].map((role) => anchor(d, id, role)); return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); };
    const past = d.supports.flatMap((s) => s.hostCandidates.filter((h) => !(h.stationMm >= 0 && h.stationMm <= length(h.componentId))).map((h) => `${s.componentId} on ${h.componentId}`));
    assert.deepEqual([name, d.supports.length > 20, past], [name, true, []]);
  }
  // The other way: a sign that disagrees with one-way, or one that comes first, is not guessed.
  const doc = line(0, 2).doc;
  const with_ = (restraint) => { const d = structuredClone(doc); Object.assign(d.supports[5].restraint, restraint); return codes(convertUxmlToPsiXml(d, { sourceName: 'h.uxml', dateTime: 'x' }), 'error'); };
  assert.deepEqual(with_({}), []);
  for (const bad of [{ direction: '+X' }, { direction: 'X' }, { unilateral: false }]) assert.deepEqual(with_(bad), ['UXML_CII_RESTRAINT_DIRECTION_NOT_WRITTEN'], JSON.stringify(bad));
  // Rigids on every side of a tee: the support sits on a rigid's face, and its restraint moves to the tee's row. It is written once.
  const round = rigidAtBranch((x) => {
    x.restraints = [[{ node: 30, type: 14 }]]; x.elements[1].ptr.restraint = 1; x.rigids.push(700, 300);
    Object.assign(x.elements[2], { d: [300, 0, 0], ptr: { rigid: 2 } }); x.elements[3].ptr = { rigid: 3 };
  });
  const held = convertUxmlToPsiXml(conv(cii(round)).doc, { sourceName: 'h.uxml', dateTime: 'x' });
  assert.deepEqual([held.xmlText.match(/<Restraint>/g).length, held.summary.restraints], [1, 1]);
});

// ---------- review round 4 ----------
const X = (from, to, l, more = {}) => ({ from, to, d: [l, 0, 0], ...more });
const UP = (from, to, l, more = {}) => ({ from, to, d: [0, 0, l], ...more }); // along the CII's Z
const net = (elements, more = {}) => ({ elements, coords: [[10, 0, 0, 0]], ...more });
const sizes = (b) => b.elements.map((e) => [Math.round(Math.hypot(...e.delta)), e.od, e.ca, e.insul, e.materialNumber, e.ptr.rigid ? b.rigids[e.ptr.rigid - 1].weightN : null]);
const said = (r, code) => r.diagnostics.filter((d) => d.code === code).map((d) => d.message);

test('review r4 B1 through the engine: a start support stays when the next support sits on a tee\'s branch', { skip: !python && 'python not found' }, () => {
  for (const carrier of [0, 1, 2]) for (const start of [1, 8]) {
    const m = net([X(10, 20, 2000, { ptr: { sif: 1, restraint: 1 } }), X(20, 30, 2000), UP(20, 40, 900)], { sifs: [[{ node: 20, type: 3 }]], restraints: [[{ node: 10, type: start }]] });
    if (carrier) { m.restraints.push([{ node: 20, type: 14 }]); m.elements[carrier].ptr = { restraint: 2 }; } else m.restraints[0].push({ node: 20, type: 14 });
    allBack(viaEngine(readCii(cii(m))).c);
  }
});

test('review r4 M1 through the engine: a piece of 6 mm or less keeps its values to itself', { skip: !python && 'python not found' }, () => {
  const rigid = (l, more) => X(0, 0, l, { ptr: { rigid: 1 }, ...more });
  const line = (...els) => net(els.map((e, i) => ({ ...e, from: 10 * (i + 1), to: 10 * (i + 2) })), { rigids: els.some((e) => e.ptr?.rigid) ? [300] : [] });
  const P = (l, more) => X(0, 0, l, { ca: 1, insul: 50, material: 1, ...more });
  const odd = { ca: 3, insul: 0, material: 102 };
  const base = [168.3, 1, 50, 1, null];
  for (const [name, m, want] of [
    ['before a flange', line(P(2000), P(3, odd), rigid(100, { insul: 50 }), P(3000)), [[2003, ...base], [100, 168.3, 1, 50, 1, 300], [3000, ...base]]],
    ['before a tee', (() => { const m = line(P(2000), P(3, odd), P(3000)); m.elements.push(UP(30, 90, 900, { ca: 1, insul: 50 })); m.elements[1].ptr = { sif: 1 }; m.sifs = [[{ node: 30, type: 3 }]]; return m; })(), [[2003, ...base], [3000, ...base], [900, ...base]]],
    ['between two pipes', line(P(2000), P(3, odd), P(3000)), [[2000, ...base], [3003, ...base]]],
    ['at the start', line(P(3, odd), P(2000), P(900, { ca: 2 })), [[2003, ...base], [900, 168.3, 2, 50, 1, null]]],
    ['at the open end', line(P(2000), P(5.5, odd)), [[2006, ...base]]],
    ['at 6.5 mm it is an element of its own', line(P(2000), P(6.5, odd), P(3000)), [[2000, ...base], [7, 168.3, 3, 0, 102, null], [3000, ...base]]],
  ]) {
    const { s1, b } = viaEngine(readCii(cii(m)));
    const found = sizes(b);
    assert.equal(found.length, want.length, `${name}: ${JSON.stringify(found)}`);
    // The joint may move by the piece's own length; nothing else may change.
    found.forEach((f, i) => { assert.ok(Math.abs(f[0] - want[i][0]) <= 6, `${name}: ${JSON.stringify(found)}`); assert.deepEqual([name, ...f.slice(1)], [name, ...want[i].slice(1)]); });
    assert.equal(said(s1, 'UXML_CII_SHORT_ELEMENT_JOINED').length, name.startsWith('at 6.5') ? 0 : 1, name);
  }
  // Both ends of a line restrained and a short first piece: the free node takes the long pipe's values, not the piece's.
  const held = line(P(3, odd), P(2000), P(900));
  held.restraints = [[{ node: 10, type: 1, friction: 0 }], [{ node: 30, type: 14 }]]; held.elements[0].ptr = { restraint: 1 }; held.elements[1].ptr = { restraint: 2 };
  const h = viaEngine(readCii(cii(held)));
  assert.deepEqual(sizes(h.b).map((v) => v.slice(1)), [base, base, base]);
  assert.deepEqual([h.c.restraints.missing, h.c.restraints.extra], [[], []]);
  // The same inside a pipe: pieces with the same values are one pipe, and no node is added where nothing changes.
  const plain = convertUxmlToPsiXml(conv(cii(line(P(1000), P(1000), P(1000)))).doc, { sourceName: 'h', dateTime: 'x' });
  assert.equal(plain.summary.numberedRows, 2);
  const retained = convertUxmlToPsiXml(conv(cii(line(P(1000), P(1000), P(1000)))).doc,
    { sourceName: 'h', dateTime: 'x', keepCiiStations: true });
  assert.equal(retained.summary.numberedRows, 4);
  assert.equal(readCii(H.runEngine(python, root, retained.xmlText)).elements.length, 3);
});

test('review r4 M2 through the engine: a flange next to a short piece keeps its weight, size and rigid record', { skip: !python && 'python not found' }, () => {
  const tee = { sifs: [[{ node: 40, type: 3 }]] };
  const F = { ptr: { rigid: 1 } };
  const run = [X(40, 50, 3000), UP(40, 60, 900)];
  const rigidsIn = (m) => sizes(viaEngine(readCii(cii(m))).b).filter((v) => v[5] !== null).map((v) => [v[0], v[1], v[5]]);
  const cases = {
    'a 5 mm pipe, then a tee': [net([X(10, 20, 2000), X(20, 30, 100, F), X(30, 40, 5, { ptr: { sif: 1 } }), ...run], { rigids: [300], ...tee }), [[105, 168.3, 300]]],
    'a 3 mm rigid of 5 N, then a tee': [net([X(10, 20, 2000), X(20, 30, 100, F), X(30, 40, 3, { ptr: { rigid: 2, sif: 1 } }), ...run], { rigids: [300, 5], ...tee }), [[103, 168.3, 300]]],
    'a 3 mm rigid of 0 N at the open end of a pipe': [net([X(10, 20, 2000), X(20, 30, 3, F)], { rigids: [0] }), []],
    'its own size, 5 mm of pipe, an open end': [net([X(10, 20, 2000), X(20, 30, 100, { od: 150, wall: 5, ...F }), X(30, 40, 5)], { rigids: [300] }), [[105, 150, 300]]],
    'a rest 4 mm after it': [net([X(10, 20, 2000), X(20, 30, 100, F), X(30, 40, 4, { ptr: { restraint: 1 } }), X(40, 50, 2000)], { rigids: [300], restraints: [[{ node: 40, type: 14 }]] }), [[104, 168.3, 300]]],
    'a 5 mm pipe, then a reducer': [net([X(10, 20, 2000), X(20, 30, 100, F), X(30, 40, 5), X(40, 50, 150, { ptr: { reducer: 1 } }), X(50, 60, 2000, { od: 114.3, wall: 6.02 })], { rigids: [300], reducers: [{ od2: 114.3, wall2: 6.02 }] }), [[105, 168.3, 300]]],
    'its own size after 5 mm of a branch': [net([X(10, 40, 2000, { ptr: { sif: 1 } }), X(40, 50, 3000), UP(40, 60, 5), UP(60, 70, 100, { od: 150, wall: 5, ...F }), UP(70, 80, 900)], { rigids: [300], ...tee }), [[105, 150, 300]]],
    'its own size, closing a loop': [net([X(10, 20, 2000, { ptr: { sif: 1 } }), X(20, 30, 2000), X(30, 40, 2000, { ptr: { sif: 2 } }), UP(20, 50, 900, { ptr: { bend: 1 } }), X(50, 60, 2000, { ptr: { bend: 2 } }), UP(60, 70, -800), UP(70, 30, -100, { od: 150, wall: 5, ...F })],
      { rigids: [300], bends: [{ radius: 228.6, mid: 49 }, { radius: 228.6, mid: 59 }], sifs: [[{ node: 20, type: 3 }], [{ node: 30, type: 3 }]] }), [[100, 150, 300]]],
  };
  for (const [name, [m, want]] of Object.entries(cases)) assert.deepEqual([name, rigidsIn(m)], [name, want]);
  // The support's name stays with its node, and so does its restraint.
  const rest = viaEngine(readCii(cii(cases['a rest 4 mm after it'][0])));
  assert.deepEqual([rest.b.nodenames.flatMap((x) => [x.from, x.to]).filter(Boolean).filter((x, i, all) => all.indexOf(x) === i), rest.c.restraints.missing], [['CII-40'], []]);
  // A rigid that is not in the CII is not said to be written with weight 0.
  assert.deepEqual(said(viaEngine(readCii(cii(cases['a 3 mm rigid of 0 N at the open end of a pipe'][0]))).s1, 'UXML_CII_RIGID_WEIGHT_ZERO_STATED'), []);
  // Only the piece that is lost is named: here the 5 N one, not the flange.
  const { s1 } = viaEngine(readCii(cii(cases['a 3 mm rigid of 5 N, then a tee'][0])));
  assert.match(said(s1, 'UXML_CII_WEIGHT_NOT_CARRIED').join(), /^Rigid cii:h:el3: .* 0\.51 kg/);
  // What cannot be kept is named: a flange's weight at the corner of a shallow bend, and two fittings on one node.
  const bend = viaEngine(readCii(cii(net([X(10, 20, 2000), X(20, 30, 100, F), X(30, 40, 5, { ptr: { bend: 1 } }), { from: 40, to: 50, d: [2000, 0, 70] }], { rigids: [300], bends: [{ radius: 228.6, mid: 39 }] }))));
  assert.deepEqual([bend.b.rigids.length, said(bend.s1, 'UXML_CII_WEIGHT_NOT_CARRIED').length], [0, 1]);
  const near = viaEngine(readCii(cii(net([X(10, 20, 2000, { ptr: { sif: 1 } }), X(20, 30, 5, { ptr: { sif: 2 } }), X(30, 40, 2000), UP(20, 50, 900), UP(30, 60, -900)], { sifs: [[{ node: 20, type: 3 }], [{ node: 30, type: 3 }]] }))));
  assert.match(said(near.s1, 'UXML_CII_FITTINGS_JOINED').join(), /^cii:h:tee30 is 5 mm from cii:h:tee20/);
  // Every node of the returned CII has a trace row, and no row names a node it lacks.
  for (const { b, s1: s } of [bend, near, viaEngine(readCii(cii(cases['its own size, closing a loop'][0])))]) {
    const inCii = new Set(b.elements.flatMap((e) => [e.from, e.to]));
    const inTrace = new Set(s.trace.flatMap((x) => String(x.node).split('/')).filter((n) => n && n !== '-1').map(Number));
    assert.deepEqual([...inCii].filter((n) => !inTrace.has(n)).concat([...inTrace].filter((n) => !inCii.has(n))), []);
  }
});

test('review r4: the points taken as joined are the ones the engine itself joins', { skip: !python && 'python not found' }, async () => {
  // Random lines of points 1 to 9 mm apart, of every row type, one of them shared with a second branch.
  const { joinedPoints } = await imp('converters/uxml-cii/uxml-to-psi-xml.js');
  let seed = 7;
  const r = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pick = (list) => list[Math.floor(r() * list.length)];
  const KINDS = [['ATTA', 0], ['ATTA', 0], ['FLAN', 2, '2'], ['VALV', 2, '2'], ['GASK', 1], ['RIGID', 1], ['RIGID', 2, '2'], ['REDU', 2, '1'], ['TEE', 0], ['OLET', 0], ['ELBO', 0]];
  const models = Array.from({ length: 60 }, () => {
    let x = 0; const n = 6 + Math.floor(r() * 10);
    const rows = Array.from({ length: n }, (_, i) => {
      x += i ? pick([1, 2, 3, 4.5, 5.9, 6, 6.1, 7.5, 9]) : 0;
      const [type, endpoint, rigid] = i === 0 ? ['BRAN', 1, '1'] : i === n - 1 && r() < 0.5 ? ['BRAN', 2] : pick(KINDS);
      return { type, endpoint, rigid, numbered: true, number: 10 * (i + 1), refNo: `C${i}`, pos: { x, y: 0, z: 0 }, bendRadius: type === 'ELBO' ? 200 : 0, name: r() < 0.25 ? `S${i}` : '', restraints: r() < 0.25 ? [{ type: 'X' }] : undefined };
    });
    return { rows, link: pick(rows) };
  });
  const node = (q, at = q.pos) => `<Node><NodeNumber>${q.number}</NodeNumber><NodeName>${q.name || ''}</NodeName><Endpoint>${q.endpoint}</Endpoint>${q.rigid ? `<Rigid>${q.rigid}</Rigid>` : ''}<ComponentType>${q.type}</ComponentType><Weight>1</Weight><ComponentRefNo>${q.refNo}</ComponentRefNo><ConnectionType></ConnectionType><OutsideDiameter>168.3</OutsideDiameter><WallThickness>7</WallThickness><Position>${at.x} ${at.y} ${at.z}</Position><BendRadius>${q.bendRadius || 0}</BendRadius>${(q.restraints || []).map(() => '<Restraint><Type>X</Type><Stiffness>1</Stiffness><Gap>0</Gap><Friction>0</Friction></Restraint>').join('')}</Node>`;
  const branch = (name, nodes) => `<Branch><Branchname>${name}</Branchname>${nodes}</Branch>`;
  const dir = mkdtempSync(join(tmpdir(), 'joined-'));
  models.forEach(({ rows, link }, i) => writeFileSync(join(dir, `${i}.xml`), `<PipeStressExport xmlns="http://aveva.com/pipeStress116.xsd"><Pipe>${branch('/A', rows.map((q) => node(q)).join(''))}${branch('/B', node({ ...link, type: 'BRAN', endpoint: 1, rigid: '1', refNo: 'B', restraints: undefined, name: '' }) + node({ type: 'BRAN', endpoint: 2, number: 9000, refNo: 'B' }, { x: link.pos.x, y: 3000, z: 0 }))}</Pipe></PipeStressExport>`));
  const code = 'import sys, json\nsys.path.insert(0, sys.argv[1])\nimport xml_to_cii2019_contracted_direction as m\nfrom pathlib import Path\nprint(json.dumps([[n.node_number for n in m.base._parse_xml_document(Path(sys.argv[2]) / f"{i}.xml").branches[0].nodes] for i in range(int(sys.argv[3]))]))';
  const run = spawnSync(python, ['-c', code, join(root, 'converters/scripts'), dir, String(models.length)], { encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  assert.equal(run.status, 0, run.stderr.slice(-400));
  const engine = JSON.parse(run.stdout.trim().split('\n').at(-1));
  models.forEach(({ rows, link }, i) => assert.deepEqual([i, joinedPoints(rows, new Set([link.number])).map((g) => g.kept.row.number)], [i, engine[i]]));
});

test('review r4 M3: a guide or limit stop names the element that carries it, and a turned one is named', () => {
  const T = { sifs: [[{ node: 30, type: 3 }]] };
  const guide = (type = 8) => ({ restraints: [[{ node: 30, type }]] });
  const on = (elements, i) => { elements[i].ptr = { ...elements[i].ptr, restraint: 1 }; return elements; };
  const rigidRun = () => [X(10, 20, 1000), X(20, 30, 300, { ptr: { rigid: 1, sif: 1 } }), X(30, 40, 300, { ptr: { rigid: 2 } }), X(40, 50, 1000), UP(30, 60, 2000)];
  const run = (br = {}) => [X(10, 30, 1000, { ptr: { sif: 1 } }), X(30, 40, 1000), UP(30, 60, 2000, br)];
  const pair = { restraints: [[{ node: 30, type: 8 }], [{ node: 30, type: 9 }]] };
  const cases = {
    'a rigid of the run': [net(on(rigidRun(), 1), { rigids: [500, 600], ...T, ...guide() }), ['el2'], 0],
    'a rigid, with a pipe in line after it': [net(on([X(10, 20, 1000), X(20, 30, 300, { ptr: { rigid: 1 } }), X(30, 40, 1000)], 1), { rigids: [500], ...guide() }), ['el3'], 0],
    'the rigid before a sharp corner': [net(on([X(10, 20, 1000), X(20, 30, 300, { ptr: { rigid: 1 } }), UP(30, 40, 1000)], 1), { rigids: [500], ...guide(9) }), ['el2'], 0],
    'the same, with the pipe after the corner first in the file': [net([UP(30, 40, 1000), X(10, 20, 1000), X(20, 30, 300, { ptr: { rigid: 1, restraint: 1 } })], { rigids: [500], ...guide(9) }), ['el3'], 1], // written from the other end, so the engine puts it on the corner pipe
    'the run pipe': [net(on(run(), 1), { ...T, ...guide() }), ['el2'], 0],
    'the branch pipe': [net(on(run(), 2), { ...T, ...guide() }), ['el3'], 1],
    'the branch pipe of an olet, which starts on the header\'s surface': [net(on(run({ od: 60.3, wall: 3.91 }), 2), { sifs: [[{ node: 30, type: 5 }]], ...guide() }), ['el3'], 1],
    'a rest on the run, the guide on the branch': [net([{ ...run()[0], ptr: { sif: 1, restraint: 1 } }, run()[1], { ...run()[2], ptr: { restraint: 2 } }], { ...T, restraints: [[{ node: 30, type: 14 }], [{ node: 30, type: 8 }]] }), ['el3'], 1],
    'a guide on the run and a limit stop on the branch': [net([{ ...run()[0], ptr: { sif: 1, restraint: 1 } }, run()[1], { ...run()[2], ptr: { restraint: 2 } }], { ...T, ...pair }), ['el1', 'el3'], 1],
    'a guide and a limit stop on two pipes in line': [net([X(10, 30, 1000, { ptr: { restraint: 1 } }), X(30, 40, 1000, { ptr: { restraint: 2 } })], pair), ['el1'], 0],
  };
  for (const [name, [m, want, turned]] of Object.entries(cases)) {
    const r = conv(cii(m));
    assert.deepEqual(codes(r, 'error'), [], name);
    const certain = r.doc.supports.map((s) => s.hostCandidates.filter((h) => h.confidence === 'EXPLICIT_ENGINEERING').map((h) => h.componentId.split(':').at(-1)));
    assert.deepEqual([name, certain], [name, want.map((w) => [w])]);
    assert.deepEqual([name, A.problems(r.doc)], [name, []]);
    const s1 = convertUxmlToPsiXml(fromUxmlXml(toUxmlXml(r.doc)), { sourceName: 'h', dateTime: 'x' });
    assert.deepEqual([name, codes(s1, 'error'), said(s1, 'UXML_CII_GUIDE_ON_OTHER_ELEMENT').length], [name, [], turned]);
  }
  // The branch pipe of the olet: the support sits at the pipe's start, half the header's OD away from it.
  const olet = conv(cii(cases['the branch pipe of an olet, which starts on the header\'s surface'][0])).doc.supports[0].hostCandidates[0];
  assert.deepEqual([olet.stationMm, olet.distanceMm], [0, 84.15]);
});

test('review r4 m1 and nits: missing values are named, and the message for a restraint that is not from a CII', () => {
  const r = conv(cii(pipesOf([{ ca: 3, insul: 50 }, {}])));
  const doc = fromUxmlXml(toUxmlXml(r.doc));
  const added = doc.components.filter((c) => c.type === 'PIPE').at(-1);
  for (const k of ['CORROSION-ALLOWANCE', 'INSULATION-THICKNESS']) { delete added.rawAttributes[k]; delete added.derived?.engineeringAttributes?.[k]; }
  assert.match(said(convertUxmlToPsiXml(doc, { sourceName: 'h', dateTime: 'x' }), 'UXML_CII_COMPONENT_VALUES_FROM_PIPE').join(), /^1 component\(s\) state no .*: cii:hand:el2\.$/);
  assert.deepEqual(said(convertUxmlToPsiXml(r.doc, { sourceName: 'h', dateTime: 'x' }), 'UXML_CII_COMPONENT_VALUES_FROM_PIPE'), []);
  const held = conv(cii(pipesOf([{ ptr: { restraint: 1 } }, {}], { restraints: [[{ node: 20, type: 2 }]] }))).doc;
  for (const c of held.components) for (const k of Object.keys(c.rawAttributes)) if (c.type === 'SUPPORT' && /^CII-/.test(k)) delete c.rawAttributes[k];
  assert.match(said(convertUxmlToPsiXml(held, { sourceName: 'h', dateTime: 'x' }), 'UXML_CII_RESTRAINT_KIND_NOT_WRITTEN').join(), /global axis is written only for a support read from a CII/);
});

test('docs mirror carries the stage 2 files', () => {
  for (const rel of ['converters/uxml-cii/cii-reader.js', 'converters/uxml-cii/cii-to-uxml.js', 'converters/uxml-cii/uxml-writer.js',
    'converters/uxml-cii/source-bends.js', 'converters/uxml-cii/source-clearances.js', 'converters/uxml-cii/source-inline-sif.js', 'vendor/uxml-axes/uxml-axes.mjs']) {
    const a = readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');
    const b = readFileSync(join(root, 'docs', rel), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(a, b, `docs/${rel} differs`);
  }
});

// ---------- contract uxml-axes/1 (vendor/uxml-axes, copied unchanged from XML_Compare_Utilities uxml/axes) ----------
const PSI = await imp('converters/uxml-cii/uxml-to-psi-xml.js');
const { toUxmlXml: writeUxml } = await imp('converters/uxml-cii/uxml-writer.js');

test('the UXML says which way was up in the CII, and follows the contract', () => {
  for (const izup of [0, 1]) {
    const { doc } = conv(cii(hand1((x) => { x.izup = izup; })));
    const back = fromUxmlXml(writeUxml(doc)); // through the file, as another app gets it
    assert.deepEqual(back.header.axes, { version: 'uxml-axes/1', stored: { id: 'PSI116_XYZ_MM', up: '+Z', unit: 'mm' },
      source: { format: `CII ${readCii(cii(hand1())).version}`, up: izup ? '+Z' : '+Y', map: izup ? 'X,Y,Z' : 'X,-Z,Y', plantNorth: null } });
    assert.deepEqual(A.problems(back), []);
  }
  for (const name of ['RMS-BLOW-1', 'BM2']) {
    const r = conv(readFileSync(join(root, `tests/fixtures/uxml-cii/${name}.step10.cii`), 'latin1'));
    assert.deepEqual(A.problems(r.doc), [], name);
  }
});

test('every restraint code gives the row the shared module gives', () => {
  for (const izup of [0, 1]) for (const type of [1, 2, 3, 4, 8, 9, 13, 14, 15, 16, 17, 18]) {
    const r = conv(cii(hand1((x) => { x.izup = izup; x.restraints[1] = [{ ...x.restraints[1][0], type, stiffness: undefined }]; })));
    const got = r.doc.supports.find((s) => s.componentId === 'CII-45').restraint, want = A.rowFromCii(type, null, izup ? '+Z' : '+Y');
    assert.deepEqual([got.kind, got.frame, got.direction || null, got.unilateral], [want.kind, want.frame, want.direction, want.unilateral], `${izup} ${type}`);
  }
});

test('UXML -> CII refuses a file whose axes cannot be trusted, and says when a file does not state them', () => {
  const good = conv(cii(hand1())).doc;
  const run = (edit) => { const d = structuredClone(good); edit(d.header, d); return PSI.convertUxmlToPsiXml(d, { statedUnits: d.units }); };
  const found = (r) => r.diagnostics.filter((d) => /AXES/.test(d.code)).map((d) => `${d.severity}:${d.code}`);
  assert.deepEqual(found(run(() => {})), []);
  const silent = run((h) => { delete h.axes; });
  assert.deepEqual([found(silent), silent.releaseBlocked], [['warning:UXML_CII_AXES_NOT_STATED'], false]);
  for (const [edit, code] of [
    [(h) => { h.axes.stored.up = '+Y'; }, 'AXES_STORED_NOT_Z_UP'], [(h) => { h.axes.source.map = 'X,Z,Y'; }, 'AXES_MAP_WRONG'],
    [(h) => { h.axes.version = 'uxml-axes/2'; }, 'AXES_VERSION_UNKNOWN'], [(h, d) => { delete h.axes; d.sources = [{ format: 'CAESARII_INPUTXML' }]; }, 'AXES_MISSING_INPUTXML'],
  ]) { const r = run(edit); assert.deepEqual([found(r), r.releaseBlocked], [[`error:UXML_CII_${code}`], true]); }
  const named = run((h, d) => { Object.assign(d.supports[0].restraint, { kind: 'NOT_CONVERTED', reason: 'RESTRAINT_TYPE_UNKNOWN: InputXML type 31' }); });
  assert.ok(named.releaseBlocked && named.diagnostics.some((d) => /InputXML type 31/.test(d.message)));
});
