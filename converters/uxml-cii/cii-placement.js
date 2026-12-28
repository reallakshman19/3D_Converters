import { POS_TOL_MM, dist, fmt, r6 } from './cii-exchange-fields.js';

// A connected anchor couples DOFs. Coincidence is only a display hypothesis.
// Seed a whole missing run, never modify a surveyed position or join node IDs.
function placeConnectedRuns(model, at, positions, place, diag) {
  const links = model.elements.flatMap(e => model.restraints[e.ptr.restraint - 1]?.slots || [])
    .filter(s => s.type === 1 && s.cnode && at.has(s.node) && at.has(s.cnode));
  let changed;
  do {
    changed = false;
    for (const {node, cnode} of links) {
      if (positions.has(node) === positions.has(cnode)) continue;
      const [known, missing] = positions.has(node) ? [node, cnode] : [cnode, node];
      const affectedNodes = place(missing, { ...positions.get(known) });
      diag('warning', 'CII_UXML_CNODE_PLACEMENT',
        `Review only. Node ${missing} shown at anchor partner ${known}. Offset unknown. IDs remain separate.`,
        {node, cnode, seededNode: missing, affectedNodes});
      changed = true;
    }
  } while (changed);
}

export function placeCiiNodes(model, at, diag, recover) {
  const els = model.elements;
  const cii = new Map(); // node -> CII-frame position
  const conflicts = new Set();
  let widest = 0;
  const clash = (node, gap) => { conflicts.add(node); widest = Math.max(widest, gap); };
  const place = (startNode, p) => {
    const placed = [];
    const stack = [startNode];
    cii.set(startNode, p);
    while (stack.length) {
      const n = stack.pop();
      placed.push(n);
      for (const { el, end } of at.get(n) || []) {
        const other = end === 'from' ? el.to : el.from;
        const s = end === 'from' ? 1 : -1;
        const q = { x: cii.get(n).x + s * el.delta[0], y: cii.get(n).y + s * el.delta[1], z: cii.get(n).z + s * el.delta[2] };
        if (cii.has(other)) { const gap = dist(cii.get(other), q); if (gap > POS_TOL_MM) clash(other, gap); continue; }
        cii.set(other, q); stack.push(other);
      }
    }
    return placed;
  };
  if (!model.coords.length) {
    if (els.length) { diag('warning', 'CII_UXML_COORDS_MISSING', `The file has no COORDS; node ${els[0].from} is placed at the origin.`); place(els[0].from, { x: 0, y: 0, z: 0 }); }
  }
  for (const c of model.coords) {
    if (!at.has(c.node)) { diag('error', 'CII_UXML_COORDS_NODE_UNKNOWN', `COORDS names node ${c.node}, which no element uses.`); continue; }
    if (cii.has(c.node)) { const gap = dist(cii.get(c.node), c); if (gap > POS_TOL_MM) clash(c.node, gap); continue; }
    place(c.node, { x: c.x, y: c.y, z: c.z });
  }
  if (recover) placeConnectedRuns(model, at, cii, place, diag);
  if (conflicts.size) diag('error', 'CII_UXML_NODE_POSITION_CONFLICT', `Node(s) ${[...conflicts].slice(0, 8).join(', ')} are reached at two positions up to ${fmt(widest)} mm apart (at most ${POS_TOL_MM} mm is read): a loop that does not close, or COORDS that disagree with the element lengths.`, {affectedNodes:[...conflicts], maxGapMm:widest});
  const unplaced = [...at.keys()].filter((n) => !cii.has(n));
  if (unplaced.length) diag('error', 'CII_UXML_NODE_NOT_PLACED', `${unplaced.length} node(s) have no path to a COORDS node: ${unplaced.slice(0, 8).join(', ')}.`);
  if (recover && !unplaced.length) reportResiduals(els, cii, diag);
  return cii;
}

export function markReviewPositions(doc, diagnostics) {
  const reasons = new Map();
  for (const d of diagnostics) {
    for (const node of d.affectedNodes || []) reasons.set(String(node), d.code);
  }
  if (!reasons.size) return;
  const affected = new Set();
  for (const a of doc.anchors) {
    const reason = reasons.get(a.meta?.ciiStationId?.replace(/^tap:/,''));
    if (!reason) continue;
    a.confidence = 'TOPOLOGY_INFERRED';
    a.derivationMethod = reason;
    affected.add(a.componentId);
  }
  for (const c of doc.components) {
    if (affected.has(c.id)) c.confidence = 'TOPOLOGY_INFERRED';
  }
}

// Report the specific displayed elements affected by loop closure, including
// disagreements inside the existing 1 mm strict-reader tolerance.
function reportResiduals(elements, positions, diag) {
  for (const e of elements) {
    const a = positions.get(e.from), b = positions.get(e.to);
    const displayed = [b.x-a.x, b.y-a.y, b.z-a.z];
    const gap = Math.hypot(...displayed.map((v,i)=>v-e.delta[i]));
    if (r6(gap) === 0) continue;
    diag('warning', 'CII_UXML_DISPLAY_RESIDUAL',
      `Element ${e.index} (${e.from}-${e.to}) differs from its CII delta by ${fmt(gap)} mm in the preview. Verify loop closure.`,
      {element:e.index, affectedNodes:[e.from,e.to], sourceDeltaMm:e.delta,
        displayDeltaMm:displayed.map(r6), gapMm:r6(gap)});
  }
}
