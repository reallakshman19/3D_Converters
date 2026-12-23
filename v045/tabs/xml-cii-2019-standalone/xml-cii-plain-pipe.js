// Plain pipe is pipe in the CII (Owner 23 Dec 2026): names the app's own weights to the CII engine, so that a rigid piece
// without a component can become pipe (cii2019_plain_pipe.py). With the switch off the job is not touched.
import { plainPipeIsOn } from '../../converters/xml-cii2019-core/plain-pipe-option.js';
import { runWeightEnds } from '../../converters/xml-cii2019-core/run-weight-ends.js';
import { matchedByApp } from './xml-cii-connection-weights.js';

export const PLAIN_PIPE_WEIGHTS_KEY = 'plainPipeMatchedWeights';

// Read before gasket removal and short-node merging. Transfer only occupied
// intervals, never weights. Component ownership stays with the recovery audit.
export function originalRigidSpans(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const children = (el, tag) => [...el.childNodes].filter(n => n.nodeType === 1 && n.nodeName.split(':').pop() === tag);
  const read = (el, tag) => children(el, tag)[0]?.textContent?.trim() || '';
  return [...doc.getElementsByTagName('Branch')].flatMap(branch => {
    const name = read(branch, 'Branchname').split('|')[0];
    const { occupied } = runWeightEnds(children(branch, 'Node'), read);
    return occupied.map(({ before, end, parts }) => ({
      branch: name, start: before.number, end: end.number, from: before.at, to: end.at,
      parts: parts.map(p => [p.type, p.ref].filter(Boolean).join(' ')).join(', '),
    }));
  });
}

/** The engine's job with the app's own matches; `config` is the Run's support config, whose switch the engine reads. */
export function withPlainPipe(job, sourceText, preparedText, config) {
  if (!plainPipeIsOn(config)) return job;
  const matched = matchedByApp(sourceText, preparedText, config).map(({ branch, nodeNumber, weight }) => ({ branch, nodeNumber, weight }));
  const engineConfig = JSON.parse(String(job.supportConfigJson || '') || '{}');
  delete engineConfig.originalRigidSpans;
  if (typeof DOMParser !== 'undefined') {
    const spans = originalRigidSpans(sourceText);
    if (spans.length) engineConfig.originalRigidSpans = spans;
  }
  return { ...job, supportConfigJson: JSON.stringify({ ...engineConfig, [PLAIN_PIPE_WEIGHTS_KEY]: matched }, null, 2) };
}
