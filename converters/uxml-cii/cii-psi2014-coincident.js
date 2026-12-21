const GLOBAL_RESTRAINTS = new Set([1, 2, 3, 4, 13, 14, 15, 16, 17, 18]);
const isCoincident = (element) => element.delta.every((delta) => delta === 0);
const touches = (element, node) => element.from === node || element.to === node;
const describe = (element) => `PSI 4.5 element ${element.index} (${element.from}–${element.to})`;

function sourceNodeNames(model) {
  const names = new Map();
  for (const element of model.elements) {
    const record = model.nodenames[element.ptr.nodename - 1];
    for (const end of ['from', 'to']) {
      if (record?.[end] && !names.has(element[end])) names.set(element[end], record[end]);
    }
  }
  return names;
}

function representativeNodes(links) {
  const parent = new Map();
  const nodeOf = (node) => {
    let root = node;
    while (parent.has(root)) root = parent.get(root);
    if (node !== root) parent.set(node, root);
    return root;
  };
  for (const link of links) {
    const a = nodeOf(link.from);
    const b = nodeOf(link.to);
    if (a !== b) parent.set(Math.max(a, b), Math.min(a, b));
  }
  return nodeOf;
}

function unrepresentableLink(link, model) {
  const occupied = Object.entries(link.ptr).filter(([key, value]) => value && !['restraint', 'nodename'].includes(key));
  if (occupied.length) return `has ${occupied.map(([key]) => key).join(', ')} data that cannot be moved to a coincident node.`;
  const restraints = model.restraints[link.ptr.restraint - 1]?.slots || [];
  if (restraints.some((s) => s.cnode !== 0 || !touches(link, s.node) || !GLOBAL_RESTRAINTS.has(s.type))) {
    return 'has a restraint that needs its own element direction or connects to another node.';
  }
  return '';
}

function moveRestraints(links, members, originalRestraints, restraints, names, originalNames, nodeOf, issues) {
  const byNode = new Map();
  for (const member of members) {
    for (const node of [member.from, member.to]) {
      if (!byNode.has(node)) byNode.set(node, []);
      byNode.get(node).push(member);
    }
  }
  for (const link of links) {
    const original = originalRestraints[link.ptr.restraint - 1];
    if (!original?.slots.length) continue;
    const node = nodeOf(link.from);
    const adjacent = byNode.get(node) || [];
    if (adjacent.some((e) => e.ptr.restraint === link.ptr.restraint)) continue;
    const carrier = adjacent.find((e) => !e.ptr.restraint) || adjacent[0];
    if (!carrier) {
      issues.push({ severity: 'error', code: 'CII_PSI2014_RESTRAINT_HOST', element: link.index, message: `${describe(link)} has no remaining member to carry its restraint.` });
      continue;
    }
    const supportName = original.slots.map((slot) => originalNames.get(slot.node)).find(Boolean);
    if (supportName) names.set(node, supportName);
    const existing = restraints[carrier.ptr.restraint - 1];
    if (!existing) carrier.ptr.restraint = link.ptr.restraint;
    else {
      const index = restraints.length + 1;
      restraints.push({ index, slots: [...existing.slots, ...restraints[link.ptr.restraint - 1].slots] });
      carrier.ptr.restraint = index;
    }
  }
}

/** Join only exact, zero-length plain links in the qualified PSI profile. */
export function projectPsi2014CoincidentLinks(model) {
  const links = model.elements.filter(isCoincident);
  if (!links.length || model.issues.some((issue) => issue.severity === 'error')) return { model, links: [] };
  const issues = [...model.issues];
  for (const link of links) {
    const error = unrepresentableLink(link, model);
    if (error) issues.push({ severity: 'error', code: 'CII_PSI2014_COINCIDENT_LINK', element: link.index, message: `${describe(link)} has zero length and ${error}` });
  }
  if (issues.some((issue) => issue.severity === 'error')) return { model: { ...model, issues }, links: [] };

  const nodeOf = representativeNodes(links);
  const atNode = (entry) => ({ ...entry, node: nodeOf(entry.node) });
  const mapSlots = (record) => ({ ...record, slots: record.slots.map(atNode) });
  const originalNames = sourceNodeNames(model);
  const names = new Map();
  for (const [node, name] of originalNames) if (!names.has(nodeOf(node))) names.set(nodeOf(node), name);
  const elements = model.elements.filter((e) => !isCoincident(e)).map((e) => ({ ...e, from: nodeOf(e.from), to: nodeOf(e.to), ptr: { ...e.ptr } }));
  if (!elements.length || elements.some((e) => e.from === e.to)) {
    issues.push({ severity: 'error', code: 'CII_PSI2014_COINCIDENT_ROUTE', message: 'The coincident PSI links leave no valid route or collapse the ends of a nonzero member.' });
    return { model: { ...model, issues }, links: [] };
  }
  const restraints = model.restraints.map(mapSlots);
  moveRestraints(links, elements, model.restraints, restraints, names, originalNames, nodeOf, issues);
  if (issues.some((issue) => issue.severity === 'error')) return { model: { ...model, issues }, links: [] };
  issues.push({ severity: 'warning', code: 'CII_PSI2014_COINCIDENT_NODES', message: `${links.length} exactly coincident plain links share their endpoint nodes in UXML. The audit lists the original node pairs and names.` });
  return {
    model: { ...model, issues, elements, restraints, nodeNames: names, coords: model.coords.map(atNode),
      sifs: model.sifs.map(mapSlots), bends: model.bends.map((bend) => ({ ...bend, points: bend.points.map(atNode) })) },
    links: links.map((e) => ({ element: e.index, from: e.from, to: e.to, node: nodeOf(e.from),
      fromName: originalNames.get(e.from) || '', toName: originalNames.get(e.to) || '', restraint: e.ptr.restraint || null })),
  };
}
