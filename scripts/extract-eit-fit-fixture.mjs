#!/usr/bin/env node
// Extracts the FIT benchmark cases from the owner's Veridian .eit file (EI AVIFF worked examples) into the
// validation fixture tests/fixtures/ei-aviff-veridian-fit-cases.json. The file is checked against its pinned
// git blob before anything is read, so the fixture always traces to reallakshman19/Common@1b31aeb9.
//   node scripts/extract-eit-fit-fixture.mjs <path to Energy-Institute-AVIFF---Worked-Examples.eit>

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PIN = Object.freeze({
  repository: 'reallakshman19/Common',
  commit: '1b31aeb9c63bd075465ad696bb8c19cba471cfb6',
  file: 'Energy-Institute-AVIFF---Worked-Examples.eit',
  gitBlobSha1: 'aaf3afe262b19f927fe05e0c44f07f08167fbfa0',
});

// EI AVIFF 2nd edition, Appendix D.2.1 (Flow induced turbulence), Step 5 results table, printed page 180 of
// 'EI - AVIFF Guidelines 2nd Edition_Examples.pdf' (same Common commit). Columns map to .eit lines 1 to 8 in order:
// streams 4, 5, 6, 7, recycle discharge, recycle suction, relief upstream of PSV, relief downstream of PSV.
const EI_D21_STEP5 = Object.freeze({
  1: { rhoV2: 1909, fvf: 0.141, fv: 19061, lof: 0.014 },
  2: { rhoV2: 1321, fvf: 0.1, fv: 19061, lof: 0.007 },
  3: { rhoV2: 1213, fvf: 0.1, fv: 19061, lof: 0.006 },
  4: { rhoV2: 5191, fvf: 0.141, fv: 38483, lof: 0.019 },
  5: { rhoV2: 5191, fvf: 0.141, fv: 38483, lof: 0.019 },
  6: { rhoV2: 35294, fvf: 0.141, fv: 18022, lof: 0.276 },
  7: { rhoV2: 80203, fvf: 0.141, fv: 33433, lof: 0.338 },
  8: { rhoV2: 158823, fvf: 0.1, fv: 18022, lof: 0.881 },
});

const gitBlob = (buffer) => createHash('sha1').update(`blob ${buffer.length}\0`).update(buffer).digest('hex');

function caseOf(doc, line) {
  const pipe = doc.pipes.find((item) => String(item.pi) === String(line.pi));
  const stream = doc.streams.find((item) => String(item.si) === String(line.si));
  const phase = String(stream.phase).toUpperCase();
  const inputs = {
    phase,
    outsideDiameter: Number(pipe.od),
    wallThickness: Number(pipe.wt),
    maximumUnsupportedSpan: Number(JSON.parse(line.fit_data)[0].span),
    massFlow: Number(stream.mfr),
    density: Number(stream.rho),
    ...(phase === 'GAS' ? { gasDynamicViscosity: Number(stream.dv) } : {}),
    // The .eit holds one aggregate multiphase stream (mass flow and effective density).
    ...(phase === 'MULTIPHASE' ? { multiphaseResolutionMode: 'AGGREGATE_EFFECTIVE' } : {}),
  };
  return {
    id: `EIT_LINE_${line.rid}`,
    rid: String(line.rid),
    figure: line.pnid,
    description: line.ldesc,
    stream: stream.desc,
    pipe: `${pipe.nb} ${pipe.sch}`,
    inputs,
    inputUnits: { outsideDiameter: 'mm', wallThickness: 'mm', maximumUnsupportedSpan: 'm', massFlow: 'kg/h', density: 'kg/m3', ...(phase === 'GAS' ? { gasDynamicViscosity: 'Pa*s' } : {}) },
    expected: { veridianFitLof: Number(line.fit), eiPublished: EI_D21_STEP5[line.rid] ?? null },
  };
}

function main() {
  const source = process.argv[2];
  if (!source) throw new Error('Pass the path to the .eit file.');
  const bytes = fs.readFileSync(source);
  if (gitBlob(bytes) !== PIN.gitBlobSha1) throw new Error('The .eit file does not match the pinned blob; refusing to extract.');
  const doc = JSON.parse(bytes.toString('utf8'));
  const cases = doc.lines.filter((line) => line.fit !== null && line.fit !== undefined && line.fit !== '').map((line) => caseOf(doc, line));
  const fixture = {
    schema: 'EiAviffVeridianFitCases.v1',
    source: PIN,
    rounding: 'Veridian stores FIT LOF to two decimals; a case passes when the app is within half a unit of the last decimal (0.005).',
    eiPublishedSource: 'EI AVIFF Guidelines 2nd edition, Appendix D.2.1 Step 5 table, printed page 180 (EI - AVIFF Guidelines 2nd Edition_Examples.pdf).',
    cases,
  };
  fs.writeFileSync(path.join(ROOT, 'tests/fixtures/ei-aviff-veridian-fit-cases.json'), `${JSON.stringify(fixture, null, 2)}\n`);
  console.log(`${cases.length} FIT cases written`);
}

main();
