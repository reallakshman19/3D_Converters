// CL-A1 to fea-core shadow comparison: pure functions, no solver and no DOM.
// Authority: CL-A1's own solver stays the result of record. fea-core's CL-A1 adapter
// (Advanced_Analysis packages/fea-core/adapters/cl-a1, ported from these same solvers)
// solves the same case and every output value is compared. Agreement shows the two
// codes give the same numbers; it is not physical validation.
export const SHADOW_SCHEMA='CL-A1-fea-core-shadow-parity.v1';
export const SHADOW_AUTHORITY='CL-A1\'s own solver remains the result of record; fea-core is a shadow comparison only.';
// All inputs check id -> fea-core runClA1 solver id (same ids as the FEA Benchmark Workbench).
export const FEA_CORE_SOLVER=Object.freeze({annulus:'cl-pressure',split:'cl-split',normal:'cl-normal',friction:'cl-rotation',vector:'cl-combined',local:'cl-local',joint:'cl-joint'});
// Same limits as fea-core's own CL-A1 parity test (Advanced_Analysis test/cl-a1-workbench-parity.test.js):
// values within 1e-7 of their scale; Newton and cap counts are the solution path, not the result,
// and may differ by up to 2 iterations; a stopping residual must stay under CL-A1's own limit.
// A count that differs by more than 2 while every result value agrees is reported on its own
// (verdict PATH_DIFFERS), so a different Newton path is never hidden and never called a different result.
// A quantity that is zero to the case's precision in both codes (its whole stream, in both, within
// 1e-7 of the case's largest value, as fea-core's own test scales by the installed force) may differ
// in that round-off; such a case is reported on its own (verdict NEAR_ZERO), never as IDENTICAL or PASS.
// When either code reports converged: false, the case is NOT_CONVERGED whatever the values say: a solve
// that stops is not a result, and two Newton solves that stop can stop in different places.
export const REL=1e-7;
const COUNTS=new Set(['steps[].innerCount','steps[].outer']);
const RESIDUAL_LIMIT={'steps[].capResidual':1e-7,'steps[].residual':1e-8};
const MAX_LISTED=10;

function collect(value,path,numbers,other){
 if(typeof value==='number')(numbers[path]??=[]).push(value);
 else if(typeof value==='string'||typeof value==='boolean'||value===null)(other[path]??=[]).push(value);
 else if(ArrayBuffer.isView(value)||Array.isArray(value))for(const v of value)collect(v,path+'[]',numbers,other);
 else if(typeof value==='object')for(const [k,v] of Object.entries(value))if(v!==undefined&&typeof v!=='function')collect(v,path?path+'.'+k:k,numbers,other);
}
/** Every number, and every string, boolean or null, of a result by its path (`[]` for an array index). */
export function flatten(result){const numbers={},other={};collect(result,'',numbers,other);return {numbers,other};}

function accumulator(){
 const acc={values:0,identical:0,mismatches:0,pathDifferences:0,nearZero:0,listed:[],maxRel:0,maxRelPath:null,caseScale:1};
 acc.miss=m=>{acc.mismatches++;if(acc.listed.length<MAX_LISTED)acc.listed.push(m);};
 acc.path=m=>{acc.pathDifferences++;if(acc.listed.length<MAX_LISTED)acc.listed.push(m);};
 acc.zero=m=>{acc.nearZero++;if(acc.listed.length<MAX_LISTED)acc.listed.push(m);};
 return acc;
}
const same=(a,b)=>Object.is(a,b)||a===b;
function compareStream(acc,path,a,b){
 if(a.length!==b.length){acc.miss({path,clA1:a.length,feaCore:b.length,limit:'same length'});return;}
 const scale=Math.max(1,...a.map(Math.abs).filter(Number.isFinite));
 const zero=REL*acc.caseScale,isZero=a.concat(b).every(v=>Math.abs(v)<=zero);
 a.forEach((x,i)=>{
  const y=b[i],where=a.length<2?path:path.indexOf('[]')===path.length-2?`${path.slice(0,-2)}[${i}]`:`${path}[${i}]`;acc.values++;
  if(same(x,y)){acc.identical++;return;}
  if(COUNTS.has(path)){if(!(Math.abs(x-y)<=2))acc.path({path:where,clA1:x,feaCore:y,limit:'within 2 iterations'});return;}
  const lim=RESIDUAL_LIMIT[path];
  if(lim!==undefined&&x<lim){if(!(y<lim))acc.miss({path:where,clA1:x,feaCore:y,limit:'below '+lim});return;}
  const d=Math.abs(x-y),limit=REL*Math.max(Math.abs(x),Math.abs(y),scale),rel=Number.isFinite(d)?d/Math.max(Math.abs(x),Math.abs(y),scale):Infinity;
  if(rel>acc.maxRel){acc.maxRel=rel;acc.maxRelPath=where;}
  if(d<=limit)return;
  if(isZero)acc.zero({path:where,clA1:x,feaCore:y,difference:d,limit:'zero to the case: within '+zero.toExponential(1)});
  else acc.miss({path:where,clA1:x,feaCore:y,difference:d,limit});
 });
}
// Converged flag and accepted steps of one result, for the NOT_CONVERGED text.
function progress(r){const steps=Array.isArray(r?.steps)?r.steps:null;return {converged:r?.converged!==false,accepted:steps?steps.filter(s=>s.accepted!==false).length:null,steps:steps?steps.length:null};}
// The case's largest value (CL-A1's own result, counts and residuals left out): fea-core's test uses the installed force.
function caseScale(numbers){let m=1;for(const [k,v] of Object.entries(numbers))if(!COUNTS.has(k)&&!(k in RESIDUAL_LIMIT))for(const x of v)if(Number.isFinite(x)&&Math.abs(x)>m)m=Math.abs(x);return m;}
function compareLabels(acc,path,a,b){
 acc.values++;
 if(JSON.stringify(a)===JSON.stringify(b)){acc.identical++;return;}
 acc.miss({path,clA1:a.length>1?a.length+' values':a[0],feaCore:b.length>1?b.length+' values':b[0],limit:'exact'});
}
function compareKeys(acc,kind,a,b){
 const ka=Object.keys(a),kb=new Set(Object.keys(b)),extra=[...kb].filter(k=>!(k in a));
 for(const k of ka)if(!kb.has(k))acc.miss({path:k,clA1:kind,feaCore:'missing',limit:'same outputs'});
 for(const k of extra)acc.miss({path:k,clA1:'missing',feaCore:kind,limit:'same outputs'});
 return ka.filter(k=>kb.has(k));
}
/** Compares CL-A1's result with fea-core's for one check. Verdict IDENTICAL, PASS, NEAR_ZERO, PATH_DIFFERS, NOT_CONVERGED or FAIL. */
export function compareResults(clA1,feaCore){
 const a=flatten(clA1),b=flatten(feaCore),acc=accumulator();
 acc.caseScale=caseScale(a.numbers);
 for(const k of compareKeys(acc,'number',a.numbers,b.numbers))compareStream(acc,k,a.numbers[k],b.numbers[k]);
 for(const k of compareKeys(acc,'text',a.other,b.other))compareLabels(acc,k,a.other[k],b.other[k]);
 const stopped=clA1?.converged===false||feaCore?.converged===false;
 const verdict=stopped?'NOT_CONVERGED':acc.mismatches?'FAIL':acc.pathDifferences?'PATH_DIFFERS':acc.nearZero?'NEAR_ZERO':acc.identical===acc.values?'IDENTICAL':'PASS';
 return {verdict,convergence:{clA1:progress(clA1),feaCore:progress(feaCore)},values:acc.values,identical:acc.identical,mismatches:acc.mismatches,pathDifferences:acc.pathDifferences,nearZero:acc.nearZero,caseScale:acc.caseScale,maxRelativeDifference:acc.maxRel,maxAt:acc.maxRelPath,listed:acc.listed};
}
/** One shadow record: the case, both outcomes and the comparison. */
export function shadowRecord(check,input,clA1,feaCore,bundle){
 const base={schema:SHADOW_SCHEMA,authority:SHADOW_AUTHORITY,check,solver:FEA_CORE_SOLVER[check]??null,engine:bundle??null,input};
 if(feaCore?.error)return {...base,verdict:clA1?.error?'BOTH_REFUSED':'FEA_CORE_ERROR',feaCoreError:feaCore.error};
 return {...base,...compareResults(clA1,feaCore)};
}
/** Plain words for a record's verdict, for the status table. */
export function verdictText(r){
 if(!r)return 'Not run';
 if(r.verdict==='IDENTICAL')return `Same: all ${r.values} values identical`;
 if(r.verdict==='PASS')return `Same within round-off: ${r.identical} of ${r.values} values identical, largest relative difference ${r.maxRelativeDifference.toExponential(1)}`;
 if(r.verdict==='PATH_DIFFERS')return `Same results (largest relative difference ${r.maxRelativeDifference.toExponential(1)}); the Newton path differs: ${r.pathDifferences} iteration count(s) differ by more than 2 (first: ${r.listed[0]?.path})`;
 if(r.verdict==='NEAR_ZERO')return `Same results; ${r.nearZero} value(s) that are zero in both codes differ in round-off below ${(REL*r.caseScale).toExponential(1)} (first: ${r.listed[0]?.path})`;
 if(r.verdict==='NOT_CONVERGED'){
  const a=r.convergence.clA1,b=r.convergence.feaCore,at=x=>x.steps?` (${x.accepted} of ${x.steps} steps accepted)`:'';
  const who=!a.converged&&!b.converged?`Neither code converged: CL-A1${at(a)}, fea-core${at(b)}`:!a.converged?`Only fea-core converged; CL-A1 stopped${at(a)}`:`Only CL-A1 converged; fea-core stopped${at(b)}`;
  return who+(r.mismatches?'. The results differ.':'. What both solved agrees.');
 }
 if(r.verdict==='FAIL')return `Different: ${r.mismatches} of ${r.values} values outside the limit (first: ${r.listed[0]?.path})`;
 if(r.verdict==='FEA_CORE_ERROR')return 'fea-core could not solve it: '+r.feaCoreError;
 return r.verdict;
}
