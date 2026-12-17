// Distribute a failed increment by observed angular travel of actual contact traction.
// This is an event-localization heuristic, not a new material law or a coupled Jacobian.
export function directionalSplit(trace,settings,coneTol){
 const m=settings.minSplitFraction,threshold=settings.directionShare;
 if(!Number.isFinite(m)||m<=0||m>=.5||!Number.isFinite(threshold)||threshold<0||threshold>1)throw Error('Explicit directional split fraction (0–0.5) and directional share (0–1) required');
 const ordinary={fraction:.5,reason:'midpoint',firstTurn:0,secondTurn:0};
 if(!trace||!(trace.forceDifference.directionFraction>=threshold))return ordinary;
 const {start,mid,fine}=trace,angle=(a,b)=>Math.abs(Math.atan2(a[0]*b[1]-a[1]*b[0],a[0]*b[0]+a[1]*b[1]));
 if(![start,mid,fine].every(p=>p.cap>coneTol&&Math.hypot(...p.force)>coneTol))return ordinary;
 if(![mid,fine].some(p=>Math.hypot(...p.force)>=p.cap-coneTol))return ordinary;
 const a=angle(start.force,mid.force),b=angle(mid.force,fine.force),total=a+b;
 if(total<=Number.EPSILON)return ordinary;
 // Piecewise linear angular-travel interpolation over the two measured half steps.
 const raw=a>=b?.25*total/a:.5+.25*(b-a)/b;
 return {fraction:Math.max(m,Math.min(1-m,raw)),reason:'angular travel',firstTurn:a,secondTurn:b};
}
