// The EI AVIFF D.2.3 AIV validation report is built in tabs/vibration-aiv-d23-validation.js (R10.6), so the
// one-click validation panel and the record PDF use the same report. The schematic stays here for the records.

import { buildLoadedAivD23Benchmark } from '../../tabs/vibration-aiv-benchmarks.js';
import { renderAivSourceToFittingSvg } from '../../tabs/engineering-schematics/vibration-schematic.js';

export { buildAivD23ValidationReport } from '../../tabs/vibration-aiv-d23-validation.js';

// The D.2.3 picture, labelled from the benchmark tables (relief source, its run and the weldolet).
export function aivD23Schematic() {
  const { tables } = buildLoadedAivD23Benchmark();
  const pick = (table, name) => table.rows[0][table.header.indexOf(name)];
  const src = tables.sources; const asm = tables.assessments; const rel = tables.relationships;
  return renderAivSourceToFittingSvg({
    source: 'Relief valve',
    flow: `${pick(src, 'Mass Flow')} ${pick(src, 'Mass Flow Unit')}`,
    pressure: `${pick(src, 'Upstream Pressure')} ${pick(src, 'Upstream Pressure Unit')}g`,
    distance: `${pick(rel, 'Physical Distance')} ${pick(rel, 'Physical Distance Unit')}`,
    main: `${pick(asm, 'Main Outside Diameter')} mm`,
    branch: `${pick(asm, 'Branch Outside Diameter')} mm`,
    fitting: 'Weldolet',
  });
}
