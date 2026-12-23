// Audit F09: nodeBindings are the single source of truth. A graph whose stored
// adjacency differs from the adjacency its bindings imply is inconsistent and
// never resolves a route.
function bindingAdjacency(graph) {
  const derived = new Map(graph.elements.map((record) => [record.canonicalId, new Set()]));
  for (const binding of graph.nodeBindings) {
    const members = binding.canonicalIds ?? [];
    for (const a of members) {
      for (const b of members) if (a !== b) derived.get(a)?.add(b);
    }
  }
  return derived;
}

export function vibrationTopologyGraphIsConsistent(graph) {
  if (!Array.isArray(graph.nodeBindings)) return true;
  const derived = bindingAdjacency(graph);
  const ids = new Set([...derived.keys(), ...Object.keys(graph.adjacency ?? {})]);
  for (const id of ids) {
    const stored = [...new Set(graph.adjacency?.[id] ?? [])].sort();
    const implied = [...(derived.get(id) ?? [])].sort();
    if (stored.join('\u0000') !== implied.join('\u0000')) return false;
  }
  return true;
}

export const GRAPH_INCONSISTENT_DETAILS = Object.freeze({
  diagnostics: Object.freeze([Object.freeze({
    code: 'GRAPH_INCONSISTENT',
    message: 'Stored adjacency does not match junction bindings; re-import or repair the topology.',
  })]),
});
