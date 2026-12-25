import assert from 'node:assert/strict';
import test from 'node:test';

import {
  AIV_DEFAULT_ASSUMPTION_PROFILE,
  validateAivAssumptionProfile,
} from '../converters/vibration/aiv/aiv-assumption-profile.js';
import { renderAivAssumptionProfileHtml } from '../tabs/vibration-aiv-assumption-view.js';

const LINE_FIELDS = ['mainOutsideDiameter', 'mainInsideDiameter', 'mainWallThickness', 'branchOutsideDiameter'];

test('the default profile holds no example pipe for line data', () => {
  for (const field of LINE_FIELDS) assert.equal(AIV_DEFAULT_ASSUMPTION_PROFILE.assessment[field], '', field);
  assert.equal(AIV_DEFAULT_ASSUMPTION_PROFILE.assessment.duplexState, 'UNRESOLVED');
  for (const field of ['massFlow', 'massFlowUnit', 'upstreamPressure', 'upstreamPressureUnit', 'downstreamPressure', 'downstreamPressureUnit', 'upstreamTemperature', 'upstreamTemperatureUnit', 'molecularWeight', 'molecularWeightUnit', 'lowNoiseTrimReduction']) {
    assert.equal(AIV_DEFAULT_ASSUMPTION_PROFILE.source[field], '', field);
  }
  assert.equal(AIV_DEFAULT_ASSUMPTION_PROFILE.source.sonicState, 'UNRESOLVED');
  assert.equal(AIV_DEFAULT_ASSUMPTION_PROFILE.relationship.physicalDistance, '');
  assert.equal(AIV_DEFAULT_ASSUMPTION_PROFILE.relationship.physicalDistanceUnit, '');
  assert.equal(validateAivAssumptionProfile(AIV_DEFAULT_ASSUMPTION_PROFILE).status, 'PASS');
});

test('D.2.3 reference values are shown read-only and are not wired as editable assumptions', () => {
  const html = renderAivAssumptionProfileHtml({});
  for (const path of ['publishedA', 'publishedS', 'publishedB', 'flm1Published', 'flm1Recalculated', 'flm2', 'lossFactor']) {
    assert.equal(html.includes(`data-aiv-assumption="benchmark.${path}"`), false, path);
    const match = html.match(new RegExp(`<input[^>]*data-aiv-assumption-reference="benchmark\\.${path}"[^>]*>`));
    assert.ok(match, path);
    assert.match(match[0], /\breadonly\b/);
  }
  assert.match(html, /never filled from an example/);
});
