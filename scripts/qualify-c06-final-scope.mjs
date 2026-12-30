// Scope policy of the historical C06 qualification-only stack. Unrelated PRs
// may run all C06 regression checks, but cannot claim qualification of C06 itself.
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const C06_HISTORICAL_BASE='71d3a1a53b9274f8491704367fe9330d526a8cc9';
const C06_PRS=new Set(['906','907','911','912']);
const C06_BRANCH=/^agent\/issue-90[1-5]-c06-/;
const RUNTIME=/^(tabs\/|converters\/|docs\/tabs\/|docs\/converters\/)/;
const SHA=/^[0-9a-f]{40}$/i;

export function chooseC06Scope({eventName,prNumber,headRef,prBase}){
  if(eventName==='workflow_dispatch')return {mode:'C06_STACK',base:C06_HISTORICAL_BASE,reason:'Explicit manual full-stack qualification'};
  if(eventName!=='pull_request'||!/^\d+$/.test(String(prNumber))||!headRef||!SHA.test(prBase||''))
    throw Error('Unverified workflow scope or PR base');
  if(C06_PRS.has(String(prNumber))||C06_BRANCH.test(headRef))
    return {mode:'C06_STACK',base:C06_HISTORICAL_BASE,reason:'Original C06 workstream identity'};
  return {mode:'REGRESSION_ONLY',base:prBase,reason:'Other PR: C06 tests still required; historical qualification-only boundary not applicable'};
}
export function evaluateC06Scope(scope,paths){
  if(!['C06_STACK','REGRESSION_ONLY'].includes(scope.mode)||!Array.isArray(paths))
    throw Error('Invalid C06 scope evaluation');
  const runtime=paths.filter(p=>RUNTIME.test(p));
  return {...scope,changedFiles:paths.length,runtimePaths:runtime,
    historicalScope:scope.mode==='C06_STACK'?(runtime.length?'FAIL':'PASS'):'NOT_APPLICABLE',
    regressionTestsRequired:true,ok:scope.mode!=='C06_STACK'||runtime.length===0};
}
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:16*1024*1024});
export function executeC06Scope(env=process.env){
  const scope=chooseC06Scope({eventName:env.C06_EVENT_NAME,prNumber:env.C06_PR_NUMBER,
    headRef:env.C06_HEAD_REF,prBase:env.C06_PR_BASE});
  const head=git('rev-parse','HEAD').trim();
  if(!SHA.test(env.C06_EXPECTED_HEAD||'')||head!==env.C06_EXPECTED_HEAD)
    throw Error('Checkout does not match the exact selected head');
  const paths=git('diff','--name-only','--no-renames','-z',scope.base,head).split('\0').filter(Boolean).sort();
  const receipt={...evaluateC06Scope(scope,paths),head};
  writeFileSync('c06-changed-files.txt',paths.join('\n')+'\n');
  writeFileSync('c06-diff-stat.txt',git('diff','--stat','--no-renames',scope.base,head));
  writeFileSync('c06-scope-receipt.json',JSON.stringify(receipt,null,2)+'\n');
  if(!receipt.ok)throw Error('Unexpected C06 runtime/docs-runtime change');
  console.log(JSON.stringify(receipt));
  return receipt;
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)executeC06Scope();
