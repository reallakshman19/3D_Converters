import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseSource,sourceDiagnostics,applyDrawingGeometry} from '../converters/engineering-calculations/supports/cl-a1/source-data.mjs';
const file=process.argv[2];if(!file){console.log('Private R01 HTML path required for source replay.');process.exit(0)}
const db=parseSource(readFileSync(file,'utf8')),d=sourceDiagnostics(db);assert.equal(d.counts.drawing,20);assert.equal(d.counts.historical,18);assert.equal(d.counts.arithmeticMatches,18);assert.equal(d.counts.legacy,9);assert.deepEqual(d.legacy.filter(r=>r.governing.includes('attachment')).map(r=>r.dn),[40,50]);const b={geometry:{radius:123},splits:[[{force:123}],[{force:456}]]},v=applyDrawingGeometry(b,db.drawing[0]);assert.equal(v.geometry.radius,123);assert.deepEqual(v.splits,b.splits);console.log(d.counts);
