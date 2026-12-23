// Read-only. A geometric match alone cannot authorize changing loads or rigidity.
export function indexReferences(text, wanted) {
  const refs = new Map();
  const pending = [JSON.parse(text)];
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== 'object') continue;
    const a = item.attributes;
    if (a?.REF && wanted.has(a.REF)) refs.set(a.REF, refs.has(a.REF) ? null : a);
    for (const child of Object.values(item)) if (child && typeof child === 'object') pending.push(child);
  }
  return refs;
}

export const xyz = p => [p?.x, p?.y, p?.z];
export const valid = p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
export const same = (p, q) => valid(p) && valid(q) && p.every((v, i) => v === q[i]);

function review(row, refs, unavailable) {
  const { branch, reference, type, position, outgoing = [] } = row;
  if (unavailable) return { ...row, review: unavailable };
  if (!reference || !refs.has(reference)) return { ...row, review: 'Reference unavailable' };
  const attrs = refs.get(reference);
  if (!attrs) return { ...row, review: 'Duplicate staged reference' };
  row = { ...row, stagedType: attrs.TYPE, stagedOwner: attrs.OWNER };
  const start = xyz(attrs.APOS), end = xyz(attrs.LPOS);
  if (same(start, position) && same(start, end))
    return { ...row, stagedEnd: end, review: 'Coincident component ends', typeMismatch: attrs.TYPE !== type };
  if (!branch || attrs.TYPE !== type || !(attrs.OWNER === branch || attrs.OWNER?.startsWith?.(branch + '/')))
    return { ...row, review: 'Component type or branch mismatch' };
  if (!same(start, position) || !valid(end)) return { ...row, review: 'Check staged coordinates' };
  const matches = outgoing.filter(edge => same(start, edge.start) && same(end, edge.end));
  const status = !outgoing.length ? 'No outgoing element at source occurrence'
    : !matches.length ? 'Element endpoints differ'
    : matches.length > 1 ? 'Multiple matching elements' : 'Exact span for review';
  return { ...row, stagedEnd: end, review: status };
}

export function omissionReview(logs, lost, stagedText, sourceRows = [], assignments = []) {
  const rows = lost.map(row => ({ ...row, reason: 'removed-in-preparation' }));
  for (const line of logs) {
    if (typeof line === 'string' && line.startsWith('CII_OMISSION ')) rows.push(JSON.parse(line.slice(13)));
  }
  if (!rows.length) return null;
  const original = new Map();
  const key = row => JSON.stringify([row.branch, row.reference, row.type, row.weight]);
  for (const row of sourceRows) {
    if (row.reference) original.set(key(row), original.has(key(row)) ? null : row.nodeNumber);
  }
  for (const row of rows) row.originalNode = original.get(key(row)) ?? null;
  let refs, unavailable;
  if (!stagedText) unavailable = 'No staged JSON';
  else {
    try { refs = indexReferences(stagedText, new Set(rows.map(row => row.reference))); }
    catch { unavailable = 'Unreadable staged JSON'; }
  }
  const reviewed = rows.map(row => review(row, refs, unavailable));
  for (const row of reviewed) {
    if (row.review !== 'Coincident component ends') continue;
    const nearby = assignments.filter(a => a.verified && a.branch === row.branch && same(a.spanEnd, row.position));
    const owned = nearby.filter(a => a.stagedOwner && a.stagedOwner === row.stagedOwner);
    const candidate = owned.length === 1 ? owned[0] : null;
    const attrs = refs.get(row.reference);
    // Keep staged zeros separate from the positive source XML. Never
    // distribute a coincident mass along the neighbouring rigid body.
    const stagedWeights = Object.fromEntries(['CMPWEIGHTDRY', 'PSIWEIGHT', 'WEIGHT']
      .filter(k=>Object.hasOwn(attrs,k)).map(k=>[k,attrs[k]]));
    row.pointReview = {
      sourceKg: row.weight, stagedWeights, componentName: attrs.NAME, description: attrs.DTXR,
      catalogueReference: attrs['MESC OF SPREF'],
      status: candidate ? 'same-owner-endpoint' : nearby.length && !owned.length ? 'different-owner' : 'unresolved',
      node: candidate?.toNode ?? null, incomingElement: candidate?.element ?? null,
      written: false, reason: 'No finite span. Confirm point load and attachment before analysis.'
    };
  }
  return {
    schema: 'cii-omissions/v1',
    notice: 'All listed masses are omitted. Check component ownership before assigning any load.',
    omittedKg: Number(rows.reduce((sum, row) => sum + row.weight, 0).toFixed(9)),
    rows: reviewed,
  };
}
