import {mkdtempSync,cpSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root=dirname(dirname(fileURLToPath(import.meta.url))),prefix='converters/engineering-calculations/supports/cl-a1';
if(!process.env.CL_A1_EMP03_SOURCE)throw Error('Private source needed for mutation falsifiers');
const variants=[
 ['pressure-basis','empirical-source-replay.mjs','p.min.normal,h.normalMin','p.max.normal,h.normalMin','E07_HIST'],
 ['false-match','empirical-source-replay.mjs',"Math.abs(computed-original)<=1e-8*Math.max(1,Math.abs(original))?'MATCH':'DIFFERENT'","true?'MATCH':'DIFFERENT'",'E07_MODERN_COMPARE'],
 ['missing-promoted','empirical-source-replay.mjs',"!available?'UNAVAILABLE'","!available?'MATCH'",'E07_MISSING'],
 ['wrong-od-lineage','empirical-source-replay.mjs','db,h.id),p=pressureBand(b)','db,db.historical[1].id),p=pressureBand(b)','E07_HIST'],
 ['modern-error-erasure','empirical-source-replay.mjs','originalResults:r.originalResults??null','originalResults:{AQ:{value:"Safe"}}','E07_ERRORS'],
 ['modern-capacity','empirical-source-replay.mjs','capacity:r.capacity??null','capacity:r.originalCapacity??null','E07_CORRECTED'],
 ['detached-reference','source-authority.mjs',"if(!library)warnings.push('Applied OD source library unavailable; retained actual values used without source verification.');",'', 'E07_DETACH']
];
const results=[];
for(const [name,file,from,to,marker] of variants){const dir=mkdtempSync(join(tmpdir(),'cla1-emp07-'));try{cpSync(join(root,'converters'),join(dir,'converters'),{recursive:true});cpSync(join(root,'tests'),join(dir,'tests'),{recursive:true});const path=join(dir,prefix,file),text=readFileSync(path,'utf8');assert.ok(text.includes(from),name+' replacement missing');writeFileSync(path,text.replace(from,to));const x=spawnSync(process.execPath,['--test','tests/cl-a1-emp07-source-replay.test.mjs'],{cwd:dir,encoding:'utf8',env:process.env});const output=x.stdout+x.stderr;assert.ok(x.status!==0&&output.includes(marker),name+' survived or wrong failure: '+output);results.push({name,marker,detected:true});}finally{rmSync(dir,{recursive:true,force:true})}}
console.log(JSON.stringify({mutants:results.length,detected:results.length,results}));
