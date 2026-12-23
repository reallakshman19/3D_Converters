// Alternate-route search over the junction/element bipartite graph used when a topology graph carries nodeBindings.
// A path is ambiguous when its source and assessment stay connected after removing any one edge of the path.

function bipartiteAdjacency(graph) {
  const adjacency = new Map();
  const add = (from, to) => {
    if (!adjacency.has(from)) adjacency.set(from, []);
    adjacency.get(from).push(to);
  };
  for (const binding of graph.nodeBindings) {
    const junctionKey = `J:${binding.nodeId}`;
    for (const canonicalId of binding.canonicalIds ?? []) {
      const elementKey = `E:${canonicalId}`;
      add(elementKey, junctionKey);
      add(junctionKey, elementKey);
    }
  }
  return adjacency;
}

function bipartiteReachableWithoutEdge(adjacency, sourceKey, targetKey, blockedFrom, blockedTo) {
  const queue = [sourceKey];
  const visited = new Set(queue);
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor];
    for (const neighbor of adjacency.get(current) ?? []) {
      const isBlocked = (current === blockedFrom && neighbor === blockedTo)
        || (current === blockedTo && neighbor === blockedFrom);
      if (isBlocked || visited.has(neighbor)) continue;
      if (neighbor === targetKey) return true;
      visited.add(neighbor);
      queue.push(neighbor);
    }
  }
  return sourceKey === targetKey;
}

export function alternateBipartiteRouteExists(graph, orderedCanonicalIds) {
  const adjacency = bipartiteAdjacency(graph);
  const pathNodes = [`E:${orderedCanonicalIds[0]}`];
  for (let index = 0; index < orderedCanonicalIds.length - 1; index += 1) {
    const fromKey = `E:${orderedCanonicalIds[index]}`;
    const toKey = `E:${orderedCanonicalIds[index + 1]}`;
    const toNeighbors = new Set(adjacency.get(toKey) ?? []);
    const sharedJunctions = (adjacency.get(fromKey) ?? []).filter((nodeKey) => toNeighbors.has(nodeKey));
    if (sharedJunctions.length !== 1) return sharedJunctions.length > 1;
    pathNodes.push(sharedJunctions[0], toKey);
  }
  const sourceKey = pathNodes[0];
  const targetKey = pathNodes.at(-1);
  for (let index = 0; index < pathNodes.length - 1; index += 1) {
    if (bipartiteReachableWithoutEdge(adjacency, sourceKey, targetKey, pathNodes[index], pathNodes[index + 1])) {
      return true;
    }
  }
  return false;
}
