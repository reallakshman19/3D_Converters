// Diagnostic only: retain signed work; separate interior-stick residual from sliding.
export function auditInterfaceEnergy(result){
 const st=result.stickTol,ct=result.coneTol;
 if(!Number.isFinite(st)||st<=0||!Number.isFinite(ct)||ct<=0)throw Error('Explicit positive receipt tolerances required');
 const a={points:0,raw:0,stickWork:0,stickBound:0,slipWork:0,transitionWork:0,lowCapWork:0,negativeStick:0,negativeOther:0,violations:0,worst:0,stickCount:0,slipCount:0,transitionCount:0,lowCapCount:0};
 for(const s of result.steps){if(!s.accepted)continue;for(const p of s.traction){const q=Math.hypot(...p.force),d=Math.hypot(...p.slipIncrement),w=p.force.reduce((v,x,i)=>v+x*p.slipIncrement[i],0);if(![q,d,w,p.cap].every(Number.isFinite)||p.cap<0)throw Error('Invalid traction receipt');a.raw+=w;a.points++;a.worst=Math.min(a.worst,w);if(q>p.cap+ct)a.violations++;
 if(p.cap<=ct){a.lowCapWork+=w;a.lowCapCount++;if(w<0)a.negativeOther++;}
 else if(q<p.cap-ct){a.stickCount++;a.stickWork+=w;a.stickBound+=q*st;if(w<0)a.negativeStick++;if(d>st)a.violations++;}
 else if(d>st){a.slipCount++;a.slipWork+=w;if(w<0){a.negativeOther++;a.violations++;}}
 else{a.transitionCount++;a.transitionWork+=w;if(w<0)a.negativeOther++;}
 }}
 return {...a,strictLocalWork:a.worst>=0,limitation:'Raw work retained. Interior sticking residual bounded by |q| times explicit stick tolerance; near-cone small motion indeterminate. Low-cap points need not be geometrically open.'};
}
