import {clampRequest,readClampCase} from './clamp-case.mjs';
import {validateVector} from '../supports/cl-a1/vector-friction.mjs';
import {validateFriction} from '../supports/cl-a1/friction-continuum.mjs';

export const ROTATION_SCHEMA='fea-workbench.rotational-slip/1';
export const COMBINED_SCHEMA='fea-workbench.combined-slip/1';
const fileSchema='fea-workbench.clamp-result/1';
const finite=Number.isFinite;

function reference(values){
  const {normal,left,right}=values??{};
  if(!finite(normal)||normal<=0||![left,right].every(x=>finite(x)&&x>=0))
    throw Error('A resolved Normal Contact run with positive contact force is required.');
  return {normal,left,right};
}
function exactInputs(expected,applied){
  return applied&&Object.keys(applied).length===Object.keys(expected).length&&
    Object.entries(expected).every(([key,value])=>Object.hasOwn(applied,key)&&applied[key]===value);
}
function snapshot(raw){
  const c=readClampCase(raw?.case,'normal'),{input}=clampRequest(c);
  if(input.integration!=='nodal'){
    throw Error('Slip analysis requires nodal installation. Switch Normal Contact to Nodal and run it again; Segment is not converted automatically.');
  }
  if(!exactInputs(input,raw?.input))throw Error('Normal Contact input receipt does not match its editable case.');
  return {case:c,input,reference:reference(raw?.reference)};
}
export function installationSnapshot(raw){
  if(raw?.schema!==fileSchema||raw.kind!=='cl-normal'||raw.resolution!=='calculated'||
    raw.diagnostics?.converged!==true||raw.diagnostics.warning)
    throw Error('Use a resolved Normal Contact result, not a draft, an open-clamp diagnostic or a Split Clamp run.');
  if(raw.diagnostics.integration!==raw.input?.integration)throw Error('Inconsistent installation integration receipt.');
  return snapshot({case:raw.case,input:raw.input,reference:raw.values});
}
export function newRotationCase(installation=null,combined=false){
  return {schema:combined?COMBINED_SCHEMA:ROTATION_SCHEMA,installation,mu:null,kt:null,capTolerance:null,history:''};
}
export function readRotationCase(raw,combined=false){
  const chosen=combined?COMBINED_SCHEMA:ROTATION_SCHEMA;
  if(raw?.schema!==chosen||typeof raw.history!=='string'||raw.history.length>5000)
    throw Error('Select an editable '+(combined?'Combined Slip':'Rotational Slip')+' case.');
  const c=newRotationCase(raw.installation==null?null:snapshot(raw.installation),combined);
  for(const k of ['mu','kt','capTolerance']){
    if(raw[k]!=null&&!finite(raw[k]))throw Error('Invalid friction input: '+k);
    c[k]=raw[k]??null;
  }
  c.history=raw.history;return c;
}
const signedNumber=/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i;
export function signedHistory(text){
  const raw=String(text).trim();
  if(!raw)throw Error('Enter the signed rotation history in radians.');
  const rows=raw.split(/[,\n]/).map(s=>s.trim());
  if(rows.length>100||rows.some(s=>!signedNumber.test(s)))
    throw Error('Enter 1–100 signed numbers, one per line or separated by commas.');
  return rows.map(Number);
}
export function pairedHistory(text){
  const raw=String(text).trim();
  if(!raw)throw Error('Enter paired pipe motion: twist in rad, axial movement in mm.');
  const rows=raw.split(/\r?\n/).map(line=>line.split(/[,\t]/).map(v=>v.trim()));
  if(rows.length>100||rows.some(row=>row.length!==2||row.some(v=>!signedNumber.test(v)||!finite(Number(v)))))
    throw Error('Enter 1–100 rows, each with exactly two signed numbers: twist (rad), axial movement (mm).');
  return rows.map(row=>row.map(Number));
}
export function rotationRequest(raw,combined=false){
  const c=readRotationCase(raw,combined);
  if(!c.installation)throw Error('Start from a resolved nodal Normal Contact result.');
  const path=combined?{path:pairedHistory(c.history)}:{history:signedHistory(c.history)};
  const input={...c.installation.input,mu:c.mu,kt:c.kt,capTolerance:c.capTolerance,...path};
  const issues=(combined?validateVector:validateFriction)(input);
  if(issues.length)throw Error(issues.join(' '));
  return {kind:combined?'cl-combined':'cl-rotation',input,case:c};
}
export function combinedFrictionUse(accepted){
  let peak=null,excess=0;
  for(const {traction} of accepted)for(const point of traction){
    if(!Array.isArray(point.force)||point.force.length!==2||!point.force.every(finite)||!finite(point.cap)||point.cap<0)
      throw Error('Combined solver did not return a valid two-direction friction result.');
    const demand=Math.hypot(...point.force);
    excess=Math.max(excess,demand-point.cap);
    if(point.cap>0){const ratio=demand/point.cap;peak=peak===null?ratio:Math.max(peak,ratio);}
  }
  return {peak,excess};
}
const compare=(expected,actual)=>finite(actual)&&Math.abs(actual-expected)<=1e-6+1e-9*Math.abs(expected);
export function checkRebuiltInstallation(referenceValues,data){
  const diag=data?.diagnostics;
  const spring=side=>diag?.installationSprings?.find(b=>String(b.name).toLowerCase()===side)?.force;
  const actual={normal:data?.values?.installed,left:spring('left'),right:spring('right')};
  const matched=diag?.installationConverged===true&&!diag.installationWarning&&
    Object.entries(referenceValues).every(([k,v])=>compare(v,actual[k]));
  return {matched,expected:referenceValues,actual};
}
export function slipSummary(result){
  const firstStop=result.history.findIndex(s=>!s.accepted);
  const accepted=firstStop<0?result.history:result.history.slice(0,firstStop);
  const index=accepted.findIndex(s=>s.sliding>0);
  return {accepted,firstSliding:index<0?null:{index,step:accepted[index]},stopped:firstStop>=0||!!result.warning};
}
