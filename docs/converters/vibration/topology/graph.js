export const VIBRATION_TOPOLOGY_GRAPH_SCHEMA = 'VibrationTopologyGraph.v1';
export const VIBRATION_TOPOLOGY_PATH_SCHEMA = 'VibrationTopologyPath.v1';

function fail(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function text(value, label) {
  const normalized = String(value ?? '').trim();
  if (!normalized) throw fail('VIBRATION_TOPOLOGY_IDENTITY_REQUIRED', `${label} is required.`);
  return normalized;
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
  return value;
}

function authority(exchange) {
  const source = exchange?.authority ?? {};
  return {
    sourceSchema: exchange?.sourceSchema ?? null,
    sourceFormat: exchange?.sourceFormat ?? null,
    integrityStatus: exchange?.integrityStatus ?? null,
    canonicalHash: source.canonicalHash ?? null,
    projectionHash: source.projectionHash ?? null,
    sourceHash: source.sourceHash ?? null,
    datasetId: source.datasetId ?? null,
    datasetVersion: source.datasetVersion ?? null,
    sourceExportHash: source.sourceExportHash ?? null,
  };
}

function elementRecord(element) {
  return {
    canonicalId: text(element?.canonicalId, 'Element canonicalId'),
    tag: element?.tag ?? null,
    type: element?.type ?? null,
    line: element?.line ?? null,
    lengthMm: Number.isFinite(element?.lengthMm) ? element.lengthMm : null,
    sourceStatus: element?.sourceStatus ?? null,
    catalogueAuthority: element?.catalogueAuthority ?? null,
  };
}

function buildAdjacencyMap(records, nodeMembers) {
  const adjacency = new Map(records.map((record) => [record.canonicalId, new Set()]));
  for (const members of nodeMembers.values()) {
    const ids = [...members].sort((a, b) => a.localeCompare(b));
    for (let index = 0; index < ids.length; index += 1) {
      for (let other = index + 1; other < ids.length; other += 1) {
        adjacency.get(ids[index]).add(ids[other]);
        adjacency.get(ids[other]).add(ids[index]);
      }
    }
  }
  return adjacency;
}

export function buildVibrationTopologyGraph(exchange = {}) {
  const records = (Array.isArray(exchange.elements) ? exchange.elements : []).map(elementRecord);
  const recordById = new Map();
  for (const record of records) {
    if (recordById.has(record.canonicalId)) throw fail('VIBRATION_TOPOLOGY_DUPLICATE_CANONICAL_ID', `Duplicate Canonical ID ${record.canonicalId}.`);
    recordById.set(record.canonicalId, record);
  }
  const nodeMembers = new Map();
  for (const row of Array.isArray(exchange.connections) ? exchange.connections : []) {
    const canonicalId = text(row?.canonicalId, 'Connection canonicalId');
    const nodeId = text(row?.nodeId, 'Connection nodeId');
    if (!recordById.has(canonicalId)) throw fail('VIBRATION_TOPOLOGY_ORPHAN_CONNECTION', `Connection references unknown Canonical ID ${canonicalId}.`);
    if (!nodeMembers.has(nodeId)) nodeMembers.set(nodeId, new Set());
    nodeMembers.get(nodeId).add(canonicalId);
  }
  const adjacency = buildAdjacencyMap(records, nodeMembers);
  return deepFreeze({
    schema: VIBRATION_TOPOLOGY_GRAPH_SCHEMA,
    authority: authority(exchange),
    elements: records.sort((a, b) => a.canonicalId.localeCompare(b.canonicalId)),
    adjacency: Object.fromEntries([...adjacency.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([id, n]) => [id, [...n].sort((a, b) => a.localeCompare(b))])),
    nodeBindings: [...nodeMembers.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([nodeId, members]) => ({ nodeId, canonicalIds: [...members].sort((a, b) => a.localeCompare(b)) })),
  });
}

function assertGraph(graph) {
  if (graph?.schema !== VIBRATION_TOPOLOGY_GRAPH_SCHEMA) {
    throw fail('VIBRATION_TOPOLOGY_GRAPH_REQUIRED', `Expected ${VIBRATION_TOPOLOGY_GRAPH_SCHEMA}.`);
  }
  return graph;
}

function unresolved(graph, sourceCanonicalId, assessmentCanonicalId, status, details = {}) {
  return deepFreeze({
    schema: VIBRATION_TOPOLOGY_PATH_SCHEMA,
    status,
    sourceCanonicalId,
    assessmentCanonicalId,
    orderedCanonicalIds: [],
    elements: [],
    physicalDistanceMm: null,
    distanceStatus: 'NOT_DERIVED_BY_TOPOLOGY_VIEW',
    authority: graph.authority,
    ...details,
  });
}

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

function alternateBipartiteRouteExists(graph, orderedCanonicalIds) {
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

function edgeKey(a, b) {
  return a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
}

function reachableWithoutEdge(graph, sourceCanonicalId, assessmentCanonicalId, blockedEdge) {
  const queue = [sourceCanonicalId];
  const visited = new Set(queue);
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor];
    for (const neighbor of graph.adjacency[current] ?? []) {
      if (edgeKey(current, neighbor) === blockedEdge || visited.has(neighbor)) continue;
      if (neighbor === assessmentCanonicalId) return true;
      visited.add(neighbor);
      queue.push(neighbor);
    }
  }
  return sourceCanonicalId === assessmentCanonicalId;
}

function alternateRouteExists(graph, orderedCanonicalIds) {
  if (orderedCanonicalIds.length < 2) return false;
  if (Array.isArray(graph.nodeBindings)) return alternateBipartiteRouteExists(graph, orderedCanonicalIds);
  const sourceCanonicalId = orderedCanonicalIds[0];
  const assessmentCanonicalId = orderedCanonicalIds.at(-1);
  for (let index = 0; index < orderedCanonicalIds.length - 1; index += 1) {
    const blockedEdge = edgeKey(orderedCanonicalIds[index], orderedCanonicalIds[index + 1]);
    if (reachableWithoutEdge(graph, sourceCanonicalId, assessmentCanonicalId, blockedEdge)) return true;
  }
  return false;
}

function runShortestPathBfs(graph, sourceCanonicalId) {
  const queue = [sourceCanonicalId];
  const distance = new Map([[sourceCanonicalId, 0]]);
  const pathCount = new Map([[sourceCanonicalId, 1]]);
  const predecessor = new Map();
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor];
    const nextDistance = distance.get(current) + 1;
    for (const neighbor of graph.adjacency[current] ?? []) {
      if (!distance.has(neighbor)) {
        distance.set(neighbor, nextDistance);
        pathCount.set(neighbor, pathCount.get(current));
        predecessor.set(neighbor, current);
        queue.push(neighbor);
      } else if (distance.get(neighbor) === nextDistance) {
        pathCount.set(neighbor, pathCount.get(neighbor) + pathCount.get(current));
      }
    }
  }
  return { distance, pathCount, predecessor };
}

function reconstructPathIds(predecessor, sourceCanonicalId, assessmentCanonicalId) {
  const ordered = [];
  for (let cursor = assessmentCanonicalId; cursor; cursor = predecessor.get(cursor)) {
    ordered.push(cursor);
    if (cursor === sourceCanonicalId) break;
  }
  return ordered.reverse();
}

function resolvedSelfPath(graph, elementById, sourceCanonicalId, assessmentCanonicalId) {
  return deepFreeze({
    schema: VIBRATION_TOPOLOGY_PATH_SCHEMA, status: 'RESOLVED', sourceCanonicalId, assessmentCanonicalId,
    orderedCanonicalIds: [sourceCanonicalId],
    elements: [{ ...elementById.get(sourceCanonicalId), role: 'SOURCE_AND_ASSESSMENT' }],
    physicalDistanceMm: null, distanceStatus: 'NOT_DERIVED_BY_TOPOLOGY_VIEW',
    shortestPathCount: 1, alternateRouteDetected: false, authority: graph.authority,
  });
}

export function resolveVibrationTopologyPath(graphInput, input = {}) {
  const graph = assertGraph(graphInput);
  const sourceCanonicalId = text(input.sourceCanonicalId, 'sourceCanonicalId');
  const assessmentCanonicalId = text(input.assessmentCanonicalId, 'assessmentCanonicalId');
  const elementById = new Map(graph.elements.map((record) => [record.canonicalId, record]));
  if (!elementById.has(sourceCanonicalId) || !elementById.has(assessmentCanonicalId)) {
    return unresolved(graph, sourceCanonicalId, assessmentCanonicalId, 'IDENTITY_NOT_FOUND', {
      missingCanonicalIds: [sourceCanonicalId, assessmentCanonicalId].filter((id) => !elementById.has(id)),
    });
  }
  if (sourceCanonicalId === assessmentCanonicalId) return resolvedSelfPath(graph, elementById, sourceCanonicalId, assessmentCanonicalId);
  const { distance, pathCount, predecessor } = runShortestPathBfs(graph, sourceCanonicalId);
  if (!distance.has(assessmentCanonicalId)) return unresolved(graph, sourceCanonicalId, assessmentCanonicalId, 'NO_PATH');
  const shortestPathCount = pathCount.get(assessmentCanonicalId) ?? 0;
  if (shortestPathCount !== 1) return unresolved(graph, sourceCanonicalId, assessmentCanonicalId, 'AMBIGUOUS_SHORTEST_PATH', { shortestPathCount, shortestHopCount: distance.get(assessmentCanonicalId) });
  const orderedCanonicalIds = reconstructPathIds(predecessor, sourceCanonicalId, assessmentCanonicalId);
  if (alternateRouteExists(graph, orderedCanonicalIds)) {
    return unresolved(graph, sourceCanonicalId, assessmentCanonicalId, 'AMBIGUOUS_TOPOLOGY_PATH', { shortestPathCount, shortestHopCount: distance.get(assessmentCanonicalId), alternateRouteDetected: true });
  }
  return deepFreeze({
    schema: VIBRATION_TOPOLOGY_PATH_SCHEMA, status: 'RESOLVED', sourceCanonicalId, assessmentCanonicalId, orderedCanonicalIds,
    elements: orderedCanonicalIds.map((canonicalId, index) => ({ ...elementById.get(canonicalId), role: index === 0 ? 'SOURCE' : index === orderedCanonicalIds.length - 1 ? 'ASSESSMENT' : 'PROPAGATION_PATH' })),
    physicalDistanceMm: null, distanceStatus: 'NOT_DERIVED_BY_TOPOLOGY_VIEW', shortestPathCount, shortestHopCount: distance.get(assessmentCanonicalId), alternateRouteDetected: false, authority: graph.authority,
  });
}
