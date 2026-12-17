import {mkdtempSync,cpSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const repo=dirname(dirname(fileURLToPath(import.meta.url))),modulePath='converters/engineering-calculations/supports/cl-a1/';
const mutations=[
  [
    "NC01",
    "mechanics.mjs",
    "transfer(c.loads,c.offset)",
    "transfer(c.loads,[0,0,0])"
  ],
  [
    "NC02",
    "mechanics.mjs",
    "Math.abs(l.Mx)/s.Zx+Math.abs(l.My)/s.Zy",
    "Math.max(Math.abs(l.Mx)/s.Zx,Math.abs(l.My)/s.Zy)"
  ],
  [
    "NC03",
    "mechanics.mjs",
    "s.map(b=>boltTarget({...b,mode}))",
    "s.map(b=>boltTarget({...b,mode})/s.length)"
  ],
  [
    "NC04",
    "local-contact.mjs",
    "arm=g.bandThickness/2+b.eccentricity",
    "arm=g.bandThickness/2-b.eccentricity"
  ],
  [
    "NC05",
    "structural-local.mjs",
    "const bending=Math.abs(reaction.Mx)/Zx+Math.abs(reaction.My)/Zy",
    "const bending=0"
  ],
  [
    "NC06",
    "coupled-contact.mjs",
    "history=sol.q.friction.map(a=>a.history)",
    "history=m.patches.map(()=>[0,0])"
  ]
];
const entry='tests/cl-a1-r02-review-oracles.test.mjs';
const run=(root,args=[])=>spawnSync(process.execPath,[join(root,entry),...args],{encoding:'utf8',timeout:120000});
const baseline=run(repo);
assert.equal(baseline.status,0,baseline.stderr||baseline.error?.message);
assert.equal(baseline.stdout.trim().split('\n').length,6,'all six original checks must execute');
for(const [id,file,before,after] of mutations){
 const dir=mkdtempSync(join(tmpdir(),'cl-a1-oracle-'));
 try{
  const target=join(dir,modulePath);mkdirSync(dirname(target),{recursive:true});cpSync(join(repo,modulePath),target,{recursive:true});
  mkdirSync(join(dir,'tests'));for(const f of ['cl-a1-r02-review-oracles.mjs','cl-a1-r02-review-oracles.test.mjs'])cpSync(join(repo,'tests',f),join(dir,'tests',f));
  const path=join(target,file),source=readFileSync(path,'utf8');
  assert.equal(source.split(before).length,2,id+' mutation anchor must occur exactly once; reconcile source changes explicitly');
  writeFileSync(path,source.replace(before,after));
  const r=run(dir,[id]);
  // An unrelated failure, import error or timeout is NOT a detected defect.
  assert.ok(r.status!==0&&!r.error&&r.stderr.includes('ORACLE_REJECT '+id+' '),id+' did not fail at intended assertion: '+r.stdout+' '+r.stderr);
  console.log(id+' DETECTED');
 }finally{rmSync(dir,{recursive:true,force:true});}
}
console.log('6/6 targeted mutations detected');
