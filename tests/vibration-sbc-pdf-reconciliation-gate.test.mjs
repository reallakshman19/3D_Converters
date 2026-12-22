import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  SBC_CONTROLLED_PDF_RECONCILIATION,
  SBC_CONTROLLED_PDF_RECONCILIATION_STATUS,
} from '../converters/vibration/sbc/controlled-pdf-reconciliation.js';
import {
  SBC_CONTROLLED_ARTIFACTS,
  SBC_TYPE_IMPLEMENTATION_SLOTS,
} from '../converters/vibration/sbc/vertical-manifest.js';

test('controlled PDF identity is pinned and page/vector review is reconciled', () => {
  const gate = SBC_CONTROLLED_PDF_RECONCILIATION;
  assert.equal(SBC_CONTROLLED_PDF_RECONCILIATION_STATUS, 'CONTROLLED_PDF_RECONCILED_SCREENING_QUALIFIED');
  assert.equal(gate.controlledPdf.blob, '9d3eccc56429411e17c07a579bdebbd13cb0bdc5');
  assert.equal(gate.controlledPdf.identityVerified, true);
  assert.equal(gate.controlledPdfPageReview.status, 'RECONCILED_CONTROLLED_PDF_PAGES_AND_VECTOR_CURVES');
  assert.equal(gate.controlledPdfPageReview.screenshotReviewPerformed, true);
  assert.equal(gate.controlledPdfPageReview.governingRulesReconciled, true);
});

test('structured references retain non-independent custody provenance', () => {
  const refs = SBC_CONTROLLED_PDF_RECONCILIATION.structuredReferences;
  assert.equal(refs.length, 4);
  assert.deepEqual(refs.map((item) => item.blob), [
    'c050cd90802c27241c510c6f0ac43bfaf7a89e9d',
    '5312c9e2cf86af9e940ba722fcbee64702aeccd3',
    '51bca43473be8018d4ce48fb440ee4d7bd0abc82',
    '24ecf4cba407effad5bd2a5cc39db592fe7c67fe',
  ]);
  for (const item of refs) assert.equal(item.independentEngineeringSource, false);
});

test('Flowchart T3-1 forbids automatic classification while numerical conversion policy is frozen', () => {
  const gate = SBC_CONTROLLED_PDF_RECONCILIATION;
  assert.equal(gate.typeSelection.governingArtifact, 'FLOWCHART_T3_1');
  assert.equal(gate.typeSelection.governingArtifactTranscriptionLocated, true);
  assert.equal(gate.typeSelection.controlledPdfReconciled, true);
  assert.equal(gate.typeSelection.automaticClassificationAllowed, false);
  assert.equal(gate.numericalUnitConversionPolicy.status, 'FROZEN_SI_IMPERIAL_EXACT');
  assert.equal(gate.numericalUnitConversionPolicy.conversionConstantsFrozen, true);
  assert.equal(gate.numericalUnitConversionPolicy.normalizationExecutionAllowed, true);
  assert.equal(gate.independentEngineeringReview.status, 'QUALIFIED_BOUNDED_T3_SCREENING');
});

test('vertical manifest clears blockers and enables bounded Type 1-4 screening slots', () => {
  assert.equal(
    SBC_CONTROLLED_ARTIFACTS.CONTROLLED_PDF_RECONCILIATION.status,
    SBC_CONTROLLED_PDF_RECONCILIATION_STATUS,
  );
  for (const slot of Object.values(SBC_TYPE_IMPLEMENTATION_SLOTS)) {
    assert.equal(slot.executionAllowed, true);
    assert.deepEqual(slot.blockedBy, []);
  }
});

test('reconciliation documentation records completed review and non-automatic classification boundary', async () => {
  const text = await readFile(
    new URL('../docs/vibration/SBC-Controlled-PDF-Reconciliation-v1.md', import.meta.url),
    'utf8',
  );
  assert.match(text, /controlledPdfPageReview\s+= RECONCILED_CONTROLLED_PDF_PAGES_AND_VECTOR_CURVES/u);
  assert.match(text, /automaticClassificationAllowed\s+= false/u);
  assert.match(text, /numericalUnitConversionPolicy\s+= FROZEN_SI_IMPERIAL_EXACT/u);
  assert.match(text, /numericalExecutionAllowed\s+= true/u);
});
