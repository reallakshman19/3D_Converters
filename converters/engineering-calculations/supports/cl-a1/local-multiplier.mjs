// Force-scaled pointwise fixed-point residual, not measured compliance.
export function localMultiplierResidual(force,previous,relative,committed,cap,k,scale){
 if(![...force,...previous,...relative,...committed,cap,k,scale].every(Number.isFinite)||cap<0||k<=0||scale<=0)throw Error('Invalid local multiplier inputs');
 const trial=force.map((q,i)=>q+k*(relative[i]-committed[i])),n=Math.hypot(...trial),projected=n>cap?trial.map(q=>q*cap/n):trial;
 const update=Math.hypot(...force.map((q,i)=>q-previous[i]));
 const natural=Math.hypot(...force.map((q,i)=>q-projected[i]));
 return {update,natural,ratio:Math.max(update,natural)/scale,scale};
}
