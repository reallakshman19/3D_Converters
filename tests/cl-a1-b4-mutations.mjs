import {mkdtempSync,cpSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const repo=dirname(dirname(fileURLToPath(import.meta.url))),mod='converters/engineering-calculations/supports/cl-a1/';
const cases=[
 ['B4-NC01','local-contact.mjs',',...radialShape(wall,v.theta)','', 'B4_ORACLE_FEEDBACK'],
 ['B4-NC02','coupled-contact.mjs',',...tangentShape(m.wall,v.theta).map(([i,k])=>[map(i),k])','', 'B4_ORACLE_MODAL_BALANCE'],
 ['B4-NC03','shoe-cuts.mjs','l.Fz/A+l.Mx*y/Ix-l.My*x/Iy','l.Fz/A-l.Mx*y/Ix-l.My*x/Iy','B4_ORACLE_SIGNED_POINT'],
 ['B4-NC04','shoe-cuts.mjs',"cut.scope==='all'?row.transferredWrench:row.stationWrenches?.find(v=>v.x===c.bands?.[Number(cut.scope.slice(-1))-1]?.local?.stationX)?.wrench",'row.transferredWrench','B4_ORACLE_STATION']
];
const entry='tests/cl-a1-b4-structure.test.mjs',run=root=>spawnSync(process.execPath,[join(root,entry)],{encoding:'utf8',timeout:30000});
const base=run(repo);assert.equal(base.status,0,base.stderr);
for(const [id,file,before,after,expected] of cases){const d=mkdtempSync(join(tmpdir(),'cl-a1-b4-'));try{const dir=join(d,mod);mkdirSync(dirname(dir),{recursive:true});cpSync(join(repo,mod),dir,{recursive:true});mkdirSync(join(d,'tests'));for(const f of ['cl-a1-b3-fixtures.mjs','cl-a1-b4-structure.test.mjs'])cpSync(join(repo,'tests',f),join(d,'tests',f));const p=join(dir,file),s=readFileSync(p,'utf8');assert.equal(s.split(before).length,2);writeFileSync(p,s.replace(before,after));const r=run(d);assert.ok(r.status!==0&&!r.error&&r.stderr.includes(expected),id+' wrong failure: '+r.stderr.slice(0,700));console.log(id+' DETECTED '+expected)}finally{rmSync(d,{recursive:true,force:true})}}
console.log('4/4 B4 targeted mutants detected');
