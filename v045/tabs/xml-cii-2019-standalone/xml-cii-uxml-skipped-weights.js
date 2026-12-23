// UXML route: the vendored supports stage (vendor/uxml-v2, pinned) fills blank weights from the weight master and does not
// know the weight review's skips. Its result is corrected here: a part skipped as 0 kg is 0 kg in every sub-stage XML, so
// the UXML document, the Run record and the CII engine all get the same value.
import { childText, childrenByName, elementsByName, firstChild, parsePlainXml, serializePlainXml, setChildText } from '../../../vendor/uxml-v2/supports/PlainDom.js';

const readText = (node, name) => (firstChild(node, name) ? childText(node, name) : '');

/** One XML with the skipped parts' weights put back to 0; `rows` are those nodes' places in document order. */
export function zeroSkippedWeights(xmlText, parts) {
  const doc = parsePlainXml(xmlText);
  const rows = new Set();
  let row = -1;
  for (const branch of elementsByName(doc.root, 'Branch')) {
    const branchName = childText(branch, 'Branchname');
    for (const node of childrenByName(branch, 'Node')) {
      row += 1;
      if (!(Number(readText(node, 'Weight')) > 0) || !parts.has(branchName, node, readText)) continue;
      setChildText(node, 'Weight', '0');
      rows.add(row);
    }
  }
  return { xmlText: rows.size ? serializePlainXml(doc) : xmlText, rows };
}

/** The stage's "where each value came from" list without the weights that were not kept. */
function provenanceWithout(provenance, rows) {
  if (!provenance?.rows) return provenance;
  const gone = provenance.rows.filter((r) => r.scope === 'node' && r.field === 'Weight' && rows.has(r.row));
  const counts = { ...provenance.counts, bySrc: { ...provenance.counts.bySrc }, byStep: { ...provenance.counts.byStep }, byField: { ...provenance.counts.byField } };
  for (const r of gone) {
    counts.values -= 1;
    counts.unchanged += 1;
    counts.bySrc[r.src] -= 1;
    counts.byStep[r.step] -= 1;
    counts.byField[r.field] -= 1;
  }
  return { rows: provenance.rows.filter((r) => !gone.includes(r)), counts };
}

/** The supports stage's result with the skipped parts at 0 kg (the same object when nothing was skipped). */
export function keepSkippedWeightsAtZero(result, parts) {
  if (!parts.size) return result;
  const done = new Map();
  const fix = (xmlText) => {
    if (typeof xmlText !== 'string' || !xmlText) return xmlText;
    if (!done.has(xmlText)) done.set(xmlText, zeroSkippedWeights(xmlText, parts));
    return done.get(xmlText).xmlText;
  };
  const fixAll = (stages) => Object.fromEntries(Object.entries(stages).map(([name, xmlText]) => [name, fix(xmlText)]));
  const xmlText = fix(result.xmlText);
  const { rows } = done.get(result.xmlText);
  return { ...result, xmlText, stages: fixAll(result.stages),
    engineeringProvenance: provenanceWithout(result.engineeringProvenance, rows),
    diagnostics: [...(result.diagnostics || []), skippedWeightDiagnostic(rows.size)].filter(Boolean),
    ...(result.restraintAudit ? { restraintAudit: { ...result.restraintAudit, stages: fixAll(result.restraintAudit.stages) } } : {}) };
}

function skippedWeightDiagnostic(count) {
  if (!count) return null;
  return { type: 'rigid-weight-skip-kept', severity: 'info', count,
    message: `${count} node(s) take no automatic weight, because the weight review answers their part (0 kg, or a weight typed for its other end).` };
}
