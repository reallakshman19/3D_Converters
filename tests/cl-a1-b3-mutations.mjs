// Negative controls on actual production files; require the intended assertion,
// not merely a syntax error or an unrelated failing test.
import {mkdtempSync,cpSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const repo=dirname(dirname(fileURLToPath(import.meta.url))),modulePath='converters/engineering-calculations/supports/cl-a1/';
const mutations=[
 ['B3-NC01','coupled-contact.mjs','const {leg,step,factor,load}=inc,f=zero(m.nd);','const {leg,step,factor,load}=inc,f=zero(m.nd);if(step===1&&leg>1)history=m.patches.map(()=>[0,0]);','B3_ORACLE_HISTORY'],
 ['B3-NC02','mechanics.mjs','transfer(coupled.transferredWrench,c.offset)','transfer(coupled.requestedWrench,c.offset)','B3_ORACLE_ACHIEVED'],
 ['B3-NC03','coupled-contact.mjs','capResidual:sol.capResidual};break}','capResidual:sol.capResidual};continue}','B3_ORACLE_ROLLBACK']
];
const entry='tests/cl-a1-b3-signed-history.test.mjs';
const run=(root,id)=>spawnSync(process.execPath,[join(root,entry),id],{encoding:'utf8',timeout:30000});
for(const [id,file,before,after,expected] of mutations){const initial=run(repo,expected);assert.equal(initial.status,0,initial.stderr||initial.error?.message);const dir=mkdtempSync(join(tmpdir(),'cl-a1-b3-mutant-'));try{
 const target=join(dir,modulePath);mkdirSync(dirname(target),{recursive:true});cpSync(join(repo,modulePath),target,{recursive:true});mkdirSync(join(dir,'tests'));for(const f of ['cl-a1-b3-fixtures.mjs','cl-a1-b3-signed-history.test.mjs'])cpSync(join(repo,'tests',f),join(dir,'tests',f));
 const p=join(target,file),s=readFileSync(p,'utf8');assert.equal(s.split(before).length,2,id+' anchor');writeFileSync(p,s.replace(before,after));const r=run(dir,expected);assert.ok(r.status!==0&&!r.error&&r.stderr.includes(expected),id+' wrong failure: '+r.stderr.slice(0,700));console.log(id+' DETECTED '+expected);
 }finally{rmSync(dir,{recursive:true,force:true});}}
console.log('3/3 B3 targeted mutants detected');
