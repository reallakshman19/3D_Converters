/**
 * UXML graph -> uxml-topology-v1 XML text, in the layout of the editor's export
 * (GLB-PCF-2.5-Editor formats/engineering/export-uxml.js) that vendor/from-uxml-xml.js reads.
 *
 * Parameters: a graph with schemaVersion, profile, header, units, adapter and the array
 *   sections (sources ... diagnostics).
 * Outputs: the XML text: Header/Units/Adapter as one data attribute each, every array
 *   section as <Item data="{json}"/> rows, JSON escaped for a double-quoted attribute.
 * Fallback: a missing section is written empty; nothing else is filled in.
 */

const SECTIONS = Object.freeze([
  ['sources', 'Sources'], ['mappings', 'Mappings'], ['pipelines', 'Pipelines'], ['components', 'Components'],
  ['anchors', 'Anchors'], ['ports', 'Ports'], ['segments', 'Segments'], ['supports', 'Supports'],
  ['topologyHints', 'TopologyHints'], ['rayEvidence', 'RayEvidence'], ['lossContract', 'LossContract'], ['diagnostics', 'Diagnostics'],
]);

function attr(value) {
  // Legacy UXML readers decode data attributes twice. JSON Unicode escaping
  // protects literal entity text such as &quot; in embedded source snapshots
  // without changing any JSON value after parsing.
  return JSON.stringify(value ?? {}).replace(/&/g, '\\u0026').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function name(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

export function toUxmlXml(graph) {
  const lines = [
    `<UXML schemaVersion="${name(graph.schemaVersion || 'uxml-topology-v1')}" profile="${name(graph.profile || 'UXML-TOPOLOGY-FULL')}">`,
    `  <Header data="${attr(graph.header)}"/>`,
    `  <Units data="${attr(graph.units)}"/>`,
    `  <Adapter data="${attr(graph.adapter)}"/>`,
  ];
  for (const [key, tag] of SECTIONS) {
    lines.push(`  <${tag}>`);
    for (const item of graph[key] || []) lines.push(`    <Item data="${attr(item)}"/>`);
    lines.push(`  </${tag}>`);
  }
  lines.push('</UXML>');
  return `${lines.join('\n')}\n`;
}
