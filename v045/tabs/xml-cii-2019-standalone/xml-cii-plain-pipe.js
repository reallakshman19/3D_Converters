// Plain pipe is pipe in the CII (Owner 23 Dec 2026): names the app's own weights to the CII engine, so that a rigid piece
// without a component can become pipe (cii2019_plain_pipe.py). With the switch off the job is not touched.
import { plainPipeIsOn } from '../../converters/xml-cii2019-core/plain-pipe-option.js';
import { matchedByApp } from './xml-cii-connection-weights.js';

export const PLAIN_PIPE_WEIGHTS_KEY = 'plainPipeMatchedWeights';

/** The engine's job with the app's own matches; `config` is the Run's support config, whose switch the engine reads. */
export function withPlainPipe(job, sourceText, preparedText, config) {
  if (!plainPipeIsOn(config)) return job;
  const matched = matchedByApp(sourceText, preparedText, config).map(({ branch, nodeNumber, weight }) => ({ branch, nodeNumber, weight }));
  const engineConfig = JSON.parse(String(job.supportConfigJson || '') || '{}');
  return { ...job, supportConfigJson: JSON.stringify({ ...engineConfig, [PLAIN_PIPE_WEIGHTS_KEY]: matched }, null, 2) };
}
