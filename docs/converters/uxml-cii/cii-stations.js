// End port assignments already encode large-end-first reducer orientation.
// Keep FROM/TO as element provenance. They need not be EP1/EP2 respectively.
export function assignCiiStations(doc, elements, endPort, startShift) {
  const anchors = new Map(doc.anchors.map(a => [a.id, a]));
  const ports = new Map(doc.ports.map(p => [p.id, p]));
  function bind(anchor, id) {
    if (anchor && id != null) anchor.meta = {...anchor.meta, ciiStationId: String(id)};
  }
  for (const element of elements) {
    for (const end of ['from', 'to']) {
      const port = ports.get(endPort.get(element.index + ':' + end));
      const node = element[end];
      const tap = startShift.get(element.index)?.end === end;
      bind(anchors.get(port?.anchorId), tap ? 'tap:' + node : node);
    }
  }
  for (const c of doc.components) {
    const raw = c.rawAttributes;
    const node = raw['CII-NODE'];
    for (const id of c.anchorIds) {
      const a = anchors.get(id);
      if (c.type === 'OLET') bind(a, a.role === 'CP' ? node : 'tap:' + node);
      if (c.type === 'TEE' || c.type === 'SUPPORT') bind(a, node);
      if (c.type === 'ELBOW' && a.role === 'CP') bind(a, raw['CII-TO-NODE']);
    }
  }
}
