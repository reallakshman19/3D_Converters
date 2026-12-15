import {mkdtempSync,cpSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
if(!process.env.CL_A1_B1_SOURCE)throw Error('Actual private source path required.');
const repo=dirname(dirname(fileURLToPath(import.meta.url))),mod='converters/engineering-calculations/supports/cl-a1/',entry='tests/cl-a1-b5-empirical-comparison.test.mjs';
const controls=[['B5-NC01','sourceSeries:sameSchedule','sourceSeries:true','B5_ORACLE_MATCH'],['B5-NC02','width:near(g.width,h.width)','width:true','B5_ORACLE_MATCH'],['B5-NC03','achievedAxial:finite(station?.force?.[0])?station.force[0]:null','achievedAxial:finite(station?.force?.[0])?b.mu*r.normal:null','B5_ORACLE_ACHIEVED']];
const run=root=>spawnSync(process.execPath,[join(root,entry)],{encoding:'utf8',timeout:30000});const base=run(repo);assert.equal(base.status,0,base.stderr);
for(const [id,before,after,expected] of controls){const d=mkdtempSync(join(tmpdir(),'cl-a1-b5-'));try{const dir=join(d,mod);mkdirSync(dirname(dir),{recursive:true});cpSync(join(repo,mod),dir,{recursive:true});mkdirSync(join(d,'tests'));for(const f of ['cl-a1-b3-fixtures.mjs','cl-a1-b5-empirical-comparison.test.mjs'])cpSync(join(repo,'tests',f),join(d,'tests',f));const p=join(dir,'empirical-comparison.mjs'),s=readFileSync(p,'utf8');assert.equal(s.split(before).length,2);writeFileSync(p,s.replace(before,after));const r=run(d);assert.ok(r.status!==0&&!r.error&&r.stderr.includes(expected),id+' wrong failure: '+r.stderr.slice(0,700));console.log(id+' DETECTED '+expected)}finally{rmSync(d,{recursive:true,force:true})}}
console.log('3/3 B5 targeted mutations detected');
