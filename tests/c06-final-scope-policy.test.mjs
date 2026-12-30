import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseC06Scope,evaluateC06Scope,C06_HISTORICAL_BASE} from '../scripts/qualify-c06-final-scope.mjs';
const base='eb9ae8d6b3f86b501eda963e08e9463e734a7e67';
const runtime=['converters/x.js','tabs/x.js','docs/converters/x.js','docs/tabs/x.js'];
const unrelated={eventName:'pull_request',prNumber:'588',headRef:'dot/uxml-cii-native-custody-fr01-07',prBase:base};
test('unrelated runtime PR is regression-only; historic scope is not claimed',()=>{
  const s=chooseC06Scope(unrelated);assert.equal(s.base,base);
  const result=evaluateC06Scope(s,runtime);assert.equal(result.historicalScope,'NOT_APPLICABLE');
  assert.equal(result.ok,true);assert.equal(result.regressionTestsRequired,true);assert.deepEqual(result.runtimePaths,runtime);
});
test('C06 PR identities cannot evade historic scope checks by changing branch names',()=>{
  for(const prNumber of ['906','907','911','912']){
    const s=chooseC06Scope({...unrelated,prNumber});assert.equal(s.base,C06_HISTORICAL_BASE);
    for(const p of runtime)assert.equal(evaluateC06Scope(s,[p]).ok,false,p);
    assert.equal(evaluateC06Scope(s,['tests/xml-cii-c06/witness.js']).historicalScope,'PASS');
  }
});
test('new C06 branch and explicit manual run preserve the original scope guard',()=>{
  for(const s of [chooseC06Scope({...unrelated,headRef:'agent/issue-905-c06-5-final-qualification-20261007'}),
    chooseC06Scope({eventName:'workflow_dispatch'})]){
    assert.equal(s.base,C06_HISTORICAL_BASE);
    assert.equal(evaluateC06Scope(s,runtime).ok,false);assert.equal(evaluateC06Scope(s,[]).historicalScope,'PASS');
  }
});
test('unverified trigger, branch, PR or base fails closed',()=>{
  for(const opts of [{...unrelated,eventName:'push'},{...unrelated,headRef:''},{...unrelated,prNumber:''},{...unrelated,prBase:'main'}])
    assert.throws(()=>chooseC06Scope(opts),/Unverified/);
});

test('actual Git comparison for another PR binds the expected head and emits regression-only receipt',async()=>{
  const {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync}=await import('node:fs');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {execFileSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  const root=mkdtempSync(join(tmpdir(),'c06-scope-'));
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  try{
    git('init','-q');git('config','user.name','Scope Test');git('config','user.email','scope@example.invalid');
    writeFileSync(join(root,'README.md'),'base\n');git('add','.');git('commit','-qm','base');const prBase=git('rev-parse','HEAD');
    mkdirSync(join(root,'converters'));writeFileSync(join(root,'converters','witness.js'),'export const witness=1;\n');
    git('add','.');git('commit','-qm','runtime');const head=git('rev-parse','HEAD');
    const script=fileURLToPath(new URL('../scripts/qualify-c06-final-scope.mjs',import.meta.url));
    const env={...process.env,C06_EVENT_NAME:'pull_request',C06_PR_NUMBER:'588',C06_HEAD_REF:'dot/uxml-cii-native-custody-fr01-07',C06_PR_BASE:prBase,C06_EXPECTED_HEAD:head};
    execFileSync(process.execPath,[script],{cwd:root,env,stdio:['ignore','pipe','pipe']});
    const receipt=JSON.parse(readFileSync(join(root,'c06-scope-receipt.json'),'utf8'));
    assert.equal(receipt.head,head);assert.equal(receipt.base,prBase);assert.equal(receipt.historicalScope,'NOT_APPLICABLE');
    assert.equal(receipt.regressionTestsRequired,true);assert.deepEqual(receipt.runtimePaths,['converters/witness.js']);
    assert.throws(()=>execFileSync(process.execPath,[script],{cwd:root,env:{...env,C06_EXPECTED_HEAD:prBase},stdio:['ignore','pipe','pipe']}));
  }finally{rmSync(root,{recursive:true,force:true});}
});
