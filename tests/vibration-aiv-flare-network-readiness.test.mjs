import assert from 'node:assert/strict';
import test from 'node:test';

import {
  AIV_DEFAULT_ASSUMPTION_PROFILE,
  resolveAivWorkingTablesWithAssumptions,
} from '../converters/vibration/aiv/aiv-assumption-profile.js';
import { createAivFlareNetwork } from '../converters/vibration/aiv/aiv-flare-network.js';
import { generateAivInputTablesFromFlareNetwork } from '../converters/vibration/aiv/aiv-flare-network-table-generator.js';
import { buildAivFlareNetworkTopologyExchange } from '../converters/vibration/aiv/aiv-flare-network-topology.js';
import {
  AIV_TOPOLOGY_INPUT_FORMAT,
  buildAivReadinessFromTables,
} from '../converters/vibration/aiv/aiv-readiness-tables.js';
import { serializeVibrationCsvRows } from '../converters/vibration/tabular/csv.js';
import { projectAivFlareNetworkIntoWorkspace } from '../tabs/vibration-aiv-flare-network-state.js';
import { assertAivRequiredInputsEntered } from '../tabs/vibration-aiv-execution.js';

// The line's own data: ASME B36.10M NPS 8 Sch 40 main (219.1 x 8.18 mm) with an NPS 2 branch.
const LINE_DATA = Object.freeze({
  assessmentType: 'WELDOLET',
  mainOutsideDiameter: { value: 219.1, unit: 'mm' },
  mainInsideDiameter: { value: 202.74, unit: 'mm' },
  mainWallThickness: { value: 8.18, unit: 'mm' },
  branchOutsideDiameter: { value: 60.3, unit: 'mm' },
  duplexState: 'NO',
});

// The source's own operating data, entered by the user (test values).
const SOURCE_DATA = Object.freeze({
  caseId: 'RELIEF',
  massFlow: { value: 12, unit: 'kg/s' },
  upstreamPressure: { value: 4, unit: 'MPa', basis: 'ABSOLUTE' },
  downstreamPressure: { value: 0.8, unit: 'MPa', basis: 'ABSOLUTE' },
  upstreamTemperature: { value: 320, unit: 'K' },
  molecularWeight: { value: 22, unit: 'g/mol' },
  sonicState: 'NON_SONIC',
});

function simpleNetwork(assessmentInput = LINE_DATA, sourceInput = SOURCE_DATA) {
  return createAivFlareNetwork({
    networkId: 'FLARE-READY', revision: 'R1', source: 'AIV_FLARE_NETWORK_UI', sourceRevision: 'R1',
    nodes: [
      { canonicalId: 'PSV-101', kind: 'SOURCE', tag: 'PSV-101', line: 'FL-100', sourceInput, presentation: { x: 100, y: 100 } },
      { canonicalId: 'WO-101', kind: 'ASSESSMENT', tag: 'WO-101', line: 'FL-100', assessmentInput, presentation: { x: 600, y: 100 } },
    ],
    segments: [
      { segmentId: 'FL-P-001', fromNodeId: 'PSV-101', toNodeId: 'WO-101', line: 'FL-100', physicalLength: { value: 0.8, unit: 'm' } },
    ],
  });
}

function csv(table) { return serializeVibrationCsvRows([table.header, ...table.rows]); }

test('workspace projection declares FLARE_NETWORK and generated tables reach READY_FOR_QUALIFICATION through assumptions', () => {
  const network = simpleNetwork();
  const projected = projectAivFlareNetworkIntoWorkspace(network);
  assert.equal(projected.topologyInput.format, 'FLARE_NETWORK');
  assert.equal(projected.topology.schema, 'AivFlareNetworkTopologyExchange.v1');
  assert.equal(projected.generatedInputSet.pathEvidence[0].physicalDistanceM, 0.8);

  const resolved = resolveAivWorkingTablesWithAssumptions(projected.tables, AIV_DEFAULT_ASSUMPTION_PROFILE);
  assertAivRequiredInputsEntered(resolved);
  const envelope = buildAivReadinessFromTables({
    topology: {
      format: AIV_TOPOLOGY_INPUT_FORMAT.FLARE_NETWORK,
      data: projected.topology,
      sourceFileName: projected.topology.sourceFileName,
    },
    sourceCsv: csv(resolved.tables.sources),
    assessmentCsv: csv(resolved.tables.assessments),
    sourceAssessmentCsv: csv(resolved.tables.relationships),
  });

  assert.equal(envelope.imports.topologyFormat, 'FLARE_NETWORK');
  assert.equal(envelope.readiness.counts.rows, 1);
  assert.equal(envelope.readiness.counts.readyForQualification, 1);
  assert.equal(envelope.readiness.counts.notReady, 0);
  assert.equal(envelope.readiness.rows[0].topology.pathStatus, 'RESOLVED');
  assert.equal(envelope.readiness.rows[0].physicalDistance.value, 0.8);
  assert.equal(envelope.readiness.rows[0].physicalDistance.unit, 'm');
});

test('blank line geometry is asked for by name and never filled from an example', () => {
  const projected = projectAivFlareNetworkIntoWorkspace(simpleNetwork({}));
  const resolved = resolveAivWorkingTablesWithAssumptions(projected.tables, AIV_DEFAULT_ASSUMPTION_PROFILE);
  assert.deepEqual(resolved.requiredInputs.map((item) => `${item.tableKind}:${item.column}`), [
    'assessments:Main Outside Diameter', 'assessments:Main Outside Diameter Unit',
    'assessments:Main Inside Diameter', 'assessments:Main Inside Diameter Unit',
    'assessments:Main Wall Thickness', 'assessments:Main Wall Thickness Unit',
    'assessments:Branch Outside Diameter', 'assessments:Branch Outside Diameter Unit',
  ]);
  assert.throws(() => assertAivRequiredInputsEntered(resolved), (error) => error.code === 'AIV_REQUIRED_INPUT_BLANK'
    && /Assessments row 1 Main Outside Diameter/.test(error.message) && /no example or placeholder values are used/.test(error.message));
});

test('blank source operating data is asked for by row and column, never a placeholder', () => {
  const projected = projectAivFlareNetworkIntoWorkspace(simpleNetwork(LINE_DATA, { caseId: 'RELIEF' }));
  const resolved = resolveAivWorkingTablesWithAssumptions(projected.tables, AIV_DEFAULT_ASSUMPTION_PROFILE);
  assert.deepEqual(resolved.requiredInputs.map((item) => item.column), [
    'Mass Flow', 'Mass Flow Unit', 'Upstream Pressure', 'Upstream Pressure Unit', 'Downstream Pressure', 'Downstream Pressure Unit',
    'Upstream Temperature', 'Upstream Temperature Unit', 'Molecular Weight', 'Molecular Weight Unit',
  ]);
  assert.ok(resolved.requiredInputs.every((item) => item.tableKind === 'sources' && item.rowIndex === 0));
  const sonicIndex = resolved.tables.sources.header.indexOf('Sonic State');
  assert.equal(resolved.tables.sources.rows[0][sonicIndex], 'UNRESOLVED');
  assert.throws(() => assertAivRequiredInputsEntered(resolved), /Sources row 1 Mass Flow/);
});

test('an unknown sonic state becomes UNRESOLVED and readiness asks for it', () => {
  const { sonicState, ...withoutSonic } = SOURCE_DATA;
  const projected = projectAivFlareNetworkIntoWorkspace(simpleNetwork(LINE_DATA, withoutSonic));
  const resolved = resolveAivWorkingTablesWithAssumptions(projected.tables, AIV_DEFAULT_ASSUMPTION_PROFILE);
  assertAivRequiredInputsEntered(resolved);
  const envelope = buildAivReadinessFromTables({
    topology: { format: AIV_TOPOLOGY_INPUT_FORMAT.FLARE_NETWORK, data: projected.topology, sourceFileName: projected.topology.sourceFileName },
    sourceCsv: csv(resolved.tables.sources),
    assessmentCsv: csv(resolved.tables.assessments),
    sourceAssessmentCsv: csv(resolved.tables.relationships),
  });
  assert.equal(envelope.readiness.counts.notReady, 1);
  assert.ok(envelope.readiness.rows[0].missing.some((item) => item.code === 'AIV_SONIC_STATE_UNRESOLVED'));
});

test('an unknown duplex state becomes UNRESOLVED and readiness asks for it', () => {
  const { duplexState, ...withoutDuplex } = LINE_DATA;
  const projected = projectAivFlareNetworkIntoWorkspace(simpleNetwork(withoutDuplex));
  const resolved = resolveAivWorkingTablesWithAssumptions(projected.tables, AIV_DEFAULT_ASSUMPTION_PROFILE);
  assertAivRequiredInputsEntered(resolved);
  const envelope = buildAivReadinessFromTables({
    topology: { format: AIV_TOPOLOGY_INPUT_FORMAT.FLARE_NETWORK, data: projected.topology, sourceFileName: projected.topology.sourceFileName },
    sourceCsv: csv(resolved.tables.sources),
    assessmentCsv: csv(resolved.tables.assessments),
    sourceAssessmentCsv: csv(resolved.tables.relationships),
  });
  assert.equal(envelope.readiness.counts.notReady, 1);
  assert.ok(envelope.readiness.rows[0].missing.some((item) => item.code === 'AIV_ASSESSMENT_DUPLEX_STATE_UNRESOLVED'));
});

test('authored flare topology never claims SVG presentation as distance authority', () => {
  const topology = buildAivFlareNetworkTopologyExchange(simpleNetwork());
  assert.equal(topology.authority.svgPixelsAuthoritativeForDistance, false);
  assert.equal(topology.authority.physicalDistanceSource, 'EXPLICIT_SEGMENT_ENGINEERING_LENGTH');
});
