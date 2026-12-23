// Normalize known PSI116 spellings on the conversion copy. Leave foreign
// extensions, comments, the original upload and all engineering values intact.
const tags = new Map(('PipeStressExport CleanXML Pipe Branch Branchname Node NodeNumber NodeName '
  + 'Endpoint Position ComponentType ComponentRefNo Rigid Weight OutsideDiameter WallThickness '
  + 'Pressure Temperature Pressure1 Temperature1 FluidDensity HydroPressure')
  .split(' ').map(name => [name.toLowerCase(), name]));

export function normalizePsiSpelling(source) {
  const unchanged = { source, changes: [] };
  if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') return unchanged;
  const text = String(source ?? '');
  const clean = text.replace(/^[\s\uFEFF]+(?=<\?xml\s)/, '');
  const doc = new DOMParser().parseFromString(clean, 'application/xml');
  const root = doc.documentElement;
  if (!root || !['pipestressexport', 'cleanxml'].includes(root.localName?.toLowerCase())) return unchanged;
  const changes = new Set(clean === text ? [] : ['leading space before XML declaration']);
  const nodes = Array.from(doc.getElementsByTagName('*'));
  for (const el of nodes) {
    if (el.namespaceURI !== root.namespaceURI || !el.localName) continue;
    const name = tags.get(el.localName.toLowerCase());
    if (!name || name === el.localName || !el.parentNode?.replaceChild) continue;
    const corrected = doc.createElementNS(el.namespaceURI, el.prefix ? el.prefix + ':' + name : name);
    for (const attr of Array.from(el.attributes)) corrected.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
    while (el.firstChild) corrected.appendChild(el.firstChild);
    el.parentNode.replaceChild(corrected, el);
    changes.add(el.localName + ' → ' + name);
  }
  // Some PSI exports have Branch directly below PipeStressExport. Only
  // supply the structural container, without inventing any line properties.
  const parent = doc.documentElement;
  if (parent.localName === 'PipeStressExport') {
    const children = Array.from(parent.childNodes || []).filter(n => n.namespaceURI === parent.namespaceURI);
    const flat = children.filter(n => n.localName === 'Branch');
    if (flat.length && !children.some(n => n.localName === 'Pipe')) {
      const pipe = doc.createElementNS(parent.namespaceURI, parent.prefix ? parent.prefix + ':Pipe' : 'Pipe');
      parent.insertBefore(pipe, flat[0]);
      for (const branch of flat) pipe.appendChild(branch);
      changes.add('Added missing Pipe container for ' + flat.length + ' branches');
    }
  }
  const processGaps = sourceProcessGaps(doc);
  if (!changes.size) return { ...unchanged, processGaps };
  return { source: changes.size === 1 && clean !== text ? clean : new XMLSerializer().serializeToString(doc),
    processGaps, changes: [...changes] };
}

// The preparation stage can populate blank fields. Preserve the source gaps
// separately so those values cannot be mistaken for supplied process data.
function sourceProcessGaps(doc) {
  const gaps = [];
  for (const branch of Array.from(doc.getElementsByTagName('Branch'))) {
    const child = (el, tag) => Array.from(el?.children || []).find(node => node.localName === tag);
    const missing = ['Pressure', 'Temperature'].filter(tag => {
      const value = child(child(branch, tag), tag + '1')?.textContent?.trim();
      return !value || !Number.isFinite(Number(value)) || (tag === 'Temperature' && Number(value) === -100000);
    });
    if (missing.length) gaps.push((child(branch, 'Branchname')?.textContent || '(unnamed branch)') + ' ' + missing.join('/'));
  }
  return gaps;
}
