import { indexReferences, xyz, valid, same } from './xml-cii-omission-review.js';

// Build proof from the original upload only. Positions are in the source frame.
// A gasket extension must be adjacent, touch exactly and follow the same line.
export function sourceRows(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const children = n => [...n.childNodes].filter(c => c.nodeType === 1);
  const read = (n, key) => children(n).find(c => c.nodeName.split(':').pop() === key)?.textContent.trim() || '';
  return [...doc.getElementsByTagName('Branch')].map(b => {
    const branch = read(b, 'Branchname').split('|')[0];
    return children(b).filter(c => c.nodeName.split(':').pop() === 'Node').map(n => ({
      branch, reference: read(n, 'ComponentRefNo').split('|')[0], type: read(n, 'ComponentType').toUpperCase(),
      nodeNumber: read(n, 'NodeNumber'), name: read(n, 'NodeName'), description: read(n, 'DTXR_POS'),
      rigid: read(n, 'Rigid'), endpoint: read(n, 'Endpoint'), weight: Number(read(n, 'Weight').replace(/kg$/i, '')),
      wallMm: Number(read(n, 'WallThickness')), odMm: Number(read(n, 'OutsideDiameter')),
      position: read(n, 'Position').split(/\s+/).map(Number),
    }));
  });
}

function gasket(row, owner, refs, start, end, before) {
  if (row?.type !== 'GASK' || row.endpoint !== '1') return null;
  const a = refs.get(row.reference);
  if (!a || a.TYPE !== 'GASK' || a.OWNER !== owner) return null;
  const p = xyz(a.APOS), q = xyz(a.LPOS);
  if (!same(row.position, p) || !valid(q) || !(before ? same(q, start) : same(p, end))) return null;
  const v = end.map((x, i) => x - start[i]), w = q.map((x, i) => x - p[i]);
  const length = Math.hypot(...v), thickness = Math.hypot(...w);
  if (!(thickness > 0 && thickness < length) ||
      !v.every((x, i) => Math.abs(x / length - w[i] / thickness) <= 1e-9)) return null;
  return { reference: row.reference, point: before ? p : q };
}

export function verifiedSpans(xml, text) {
  if (!text?.trim()) return [];
  const groups = sourceRows(xml);
  const unique = new Map();
  for (const row of groups.flat()) {
    if (row.reference) unique.set(row.reference, unique.has(row.reference) ? null : row);
  }
  const refs = indexReferences(text, new Set(unique.keys()));
  for (const [key, value] of unique) if (!value) refs.delete(key);
  const spans = [];
  for (const rows of groups) for (const [i, row] of rows.entries()) {
    const { branch, reference, type, weight, nodeNumber } = row;
    if (!branch || !nodeNumber || !['FLAN','VALV'].includes(type) || row.endpoint !== '1' ||
        row.rigid !== '2' || !(weight > 0 && Number.isFinite(weight))) continue;
    const a = refs.get(reference);
    if (!a || !(a.OWNER === branch || a.OWNER?.startsWith?.(branch + '/'))) continue;
    // The exporter uses VALV for some inline instruments. Require independent
    // tag and description agreement as well as the component reference.
    const instrument = type === 'VALV' && a.TYPE === 'INST' && a.NAME && row.name === 'INST ' + a.NAME &&
      a.DTXR && a.DTXR === row.description;
    if (a.TYPE !== type && !instrument) continue;
    const start = xyz(a.APOS), end = xyz(a.LPOS);
    if (!same(start, row.position) || !valid(end) || same(start, end)) continue;
    const next = rows[i+1], neighbor = refs.get(next?.reference);
    const after = gasket(next, a.OWNER, refs, start, end, false);
    let boundary;
    if (type === 'FLAN' && after && i+2 === rows.length) {
      boundary = { kind: 'terminal-gasket-face', reference: next.reference, number: Number(next.nodeNumber) };
    } else if (type === 'FLAN' && next?.type === 'REDU' && next.endpoint === '2' &&
        neighbor?.TYPE === 'REDU' && neighbor.OWNER === a.OWNER && same(end, xyz(neighbor.APOS)) &&
        same(next.position, xyz(neighbor.LPOS)) && !same(end, next.position) && next.nodeNumber && Number(next.nodeNumber)>Number(nodeNumber)) {
      // Allocate only a free integral ID in the gap. Coordinates come exclusively from the two parts.
      boundary = { kind: 'reducer-inlet', reference: next.reference, outlet: next.position,
        number: (Number(nodeNumber) + Number(next.nodeNumber))/2 };
    }
    spans.push({ branch, reference, type, weight, nodeNumber, start, end, stagedType: a.TYPE, owner: a.OWNER,
      before: gasket(rows[i-1], a.OWNER, refs, start, end, true),
      after, boundary });
  }
  return spans;
}

// Validate the writer's proposed assignments against the actual exported records.
// Review evidence can fail independently of the CII download.
export function checkAssignmentPointers(assignments, parsed, scale) {
  const counts = new Map();
  for (const edge of parsed.elements) counts.set(edge.rigidPointer, (counts.get(edge.rigidPointer) || 0) + 1);
  return assignments.map(row => {
    const edge = parsed.elements[row.element - 1];
    const rigidPointer = edge?.rigidPointer;
    const written = parsed.rigid[rigidPointer - 1]?.forceN;
    const expected = row.weight * scale;
    const verified = edge?.branch === row.branch && edge.from === String(row.fromNode) && edge.to === String(row.toNode)
      && counts.get(rigidPointer) === 1 && written > 0 && Math.abs(written - expected) <= expected * 5e-6;
    return { ...row, rigidPointer, written, scale, verified };
  });
}
