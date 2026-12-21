// Owner-supplied benchmark (2026-12-20): EI AVIFF worked examples as stored in the
// Veridian .eit file at reallakshman19/Common@1b31aeb9. The .eit values are
// Veridian results rounded to two decimals; they are an oracle independent of
// this repository's FIT implementation.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { VIBRATION_FIT_ENGINEERING_CALCULATION_DEFINITION as adapter } from '../converters/engineering-calculations/adapters/vibration-fit.js';
import { AIV_EIT_REFERENCE, verifyAivEitV5ReferenceShape } from '../converters/vibration/aiv/aiv-eit-contract.js';
import { parseAivEitImport } from '../converters/vibration/aiv/aiv-eit-import.js';

const OWNER_PIN = Object.freeze({
  repository: 'reallakshman19/Common',
  commit: '1b31aeb9c63bd075465ad696bb8c19cba471cfb6',
  eitBlob: 'aaf3afe262b19f927fe05e0c44f07f08167fbfa0',
});
const bytes = readFileSync(new URL('../Benchmarks/VibrationEIT/Energy-Institute-AVIFF---Worked-Examples.eit', import.meta.url));
const document = JSON.parse(bytes.toString('utf8'));
const ROUNDING = 0.005;

function gitBlob(buffer) {
  return createHash('sha1').update(`blob ${buffer.length}\0`).update(buffer).digest('hex');
}

function fitInput(line) {
  const pipe = document.pipes.find((p) => String(p.pi) === String(line.pi));
  const stream = document.streams.find((s) => String(s.si) === String(line.si));
  const span = Number(JSON.parse(line.fit_data)[0].span);
  const phase = stream.phase.toUpperCase();
  return {
    phase,
    outsideDiameter: Number(pipe.od) / 1000,
    wallThickness: Number(pipe.wt) / 1000,
    maximumUnsupportedSpan: span,
    massFlow: Number(stream.mfr) / 3600,
    density: Number(stream.rho),
    ...(phase === 'GAS' ? { gasDynamicViscosity: Number(stream.dv) } : {}),
    // The .eit stores one aggregate multiphase stream (mass flow + effective density).
    ...(phase === 'MULTIPHASE' ? { multiphaseResolutionMode: 'AGGREGATE_EFFECTIVE' } : {}),
  };
}

test('vendored .eit is byte-identical to the owner pin and the existing AIV pin', () => {
  assert.equal(gitBlob(bytes), OWNER_PIN.eitBlob);
  assert.equal(AIV_EIT_REFERENCE.gitBlobSha1, OWNER_PIN.eitBlob);
  assert.equal(bytes.length, AIV_EIT_REFERENCE.sizeBytes);
  assert.deepEqual(verifyAivEitV5ReferenceShape(document), { lines: 12, pipes: 7, streams: 15, aivLines: 3 });
});

test('FIT: every .eit line with a Veridian FIT value matches within its two-decimal rounding', () => {
  const lines = document.lines.filter((line) => line.fit !== null && line.fit !== undefined);
  assert.equal(lines.length, 10);
  for (const line of lines) {
    const result = adapter.calculate(fitInput(line), { options: { qualificationMode: 'screening' } });
    assert.equal(result.ok, true, `line ${line.rid}: ${JSON.stringify(result.errors)}`);
    const delta = Math.abs(result.outputs.standardLof - Number(line.fit));
    assert.ok(delta <= ROUNDING, `line ${line.rid} ${line.ldesc}: calc ${result.outputs.standardLof} vs Veridian ${line.fit}`);
  }
});

test('AIV: the real .eit imports its three AIV lines as review-only legacy evidence', () => {
  const imported = parseAivEitImport(bytes.toString('utf8'), { sourceName: 'Energy-Institute-AVIFF---Worked-Examples.eit' });
  assert.equal(imported.counts.aivLines, 3);
  const legacy = imported.importedResults.map((item) => [item.rid, item.importedAivLof, item.currentScreeningAuthority]);
  assert.deepEqual(legacy, [['5', 0.29, false], ['6', 0.29, false], ['8', 1.48, false]]);
  assert(imported.importedResults.every((item) => item.requiresRegisteredRerun === true));
});
