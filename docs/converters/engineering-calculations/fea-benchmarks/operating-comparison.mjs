import {installationSnapshot,slipSummary} from './rotation-case.mjs';

const same=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&
  Object.entries(a).every(([key,value])=>Object.hasOwn(b,key)&&b[key]===value);

export function normalComparison(receipt){
  try{return {status:'complete',installation:installationSnapshot(receipt)};}
  catch(error){return {status:'unavailable',message:error.message};}
}

const peak=(steps,key)=>steps.reduce((max,s)=>Math.max(max,Math.abs(s[key])),0);
export function serviceComparison(run,combined){
  if(!run.verification.matched)return {status:'unavailable',message:'Rebuilt installation did not match. Re-run Normal Contact and transfer it again.'};
  const {accepted,firstSliding,stopped}=slipSummary(run.data);
  const {input,case:c}=run;
  const requested=combined?input.path.length:input.history.length;
  return {
    status:!stopped&&requested===accepted.length?'complete':'partial',
    installation:c.installation,
    settings:{mu:input.mu,kt:input.kt,capTolerance:input.capTolerance},
    motion:combined?input.path:input.history,
    accepted:accepted.length,requested,firstSliding,
    torque:accepted.length?peak(accepted,'torque')/1000:null,
    axial:combined&&accepted.length?peak(accepted,'axialForce'):null,
    steps:accepted.map(s=>({torque:s.torque/1000,axial:s.axialForce})),
  };
}

export function compareOperatingCases({normal,rotation,combined}){
  if([normal,rotation,combined].some(row=>row?.status!=='complete')){
    return {reason:'Run all three checks to completion with current inputs to compare them.'};
  }
  if([rotation,combined].some(row=>!same(row.installation.input,normal.installation.input)||
    !same(row.installation.reference,normal.installation.reference))){
    return {reason:'Different installations. Transfer the current Normal Contact result into both slip checks and run them again.'};
  }
  if(!same(rotation.settings,combined.settings)){
    return {reason:'Different friction inputs. Match μ, tangential stiffness and cap iteration tolerance in the two slip checks.'};
  }
  if(rotation.motion.length!==combined.motion.length||
    !rotation.motion.every((twist,i)=>twist===combined.motion[i][0])){
    return {reason:'Different twist histories. Use the same signed twist at every step, in the same order, for a like-for-like comparison.'};
  }
  return {rows:rotation.motion.map((twist,i)=>({twist,axial:combined.motion[i][1],
    rotationTorque:rotation.steps[i].torque,combinedTorque:combined.steps[i].torque,
    axialForce:combined.steps[i].axial}))};
}

export function matchingTwistCase(combined){
  if(combined?.status!=='complete')return null;
  return {installation:combined.installation,...combined.settings,
    history:combined.motion.map(([twist])=>twist).join('\n')};
}
