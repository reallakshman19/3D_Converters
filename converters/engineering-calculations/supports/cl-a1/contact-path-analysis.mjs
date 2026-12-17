// Exact geometric decomposition of two recorded traction vectors, not energy.
export function tractionDifference(a,b){
 if(a.length!==2||b.length!==2||![...a,...b].every(Number.isFinite))throw Error('Two finite 2D traction vectors required');
 const A=Math.hypot(...a),B=Math.hypot(...b),delta=Math.hypot(a[0]-b[0],a[1]-b[1]),radial=(A-B)**2;
 const angle=A>0&&B>0?Math.atan2(a[0]*b[1]-a[1]*b[0],a[0]*b[0]+a[1]*b[1]):null;
 const directional=angle===null?0:4*A*B*Math.sin(angle/2)**2;
 return {deltaN:delta,magnitudeA:A,magnitudeB:B,angleDeg:angle===null?null:angle*180/Math.PI,radialSquared:radial,directionalSquared:directional,directionFraction:delta>0?directional/(delta*delta):null,closureSquared:delta*delta-radial-directional};
}
// Worst point of an actual terminal full-vs-half comparison. No extra solve.
export function traceContactPath(point,base,full,mid,fine){
 const read=p=>({force:p.force.slice(),cap:p.cap,relative:p.relative.slice(),normal:p.normal,rawWork:p.dissipation??null});
 const f=full.traction[point],m=mid.traction[point],z=fine.traction[point];
 if(!f||![f,m,z].every(p=>p&&p.angle===f.angle&&p.side===f.side&&p.area===f.area))throw Error('Trace contact identity mismatch');
 const q0=base.committedQ[point],u0=base.committedRelative[point];
 const start={force:q0.slice(),relative:u0.slice(),cap:base.caps[point],normal:null,rawWork:null};
 const delta=(a,b)=>b.map((v,i)=>v-a[i]);
 const d1=delta(u0,m.relative),d2=delta(m.relative,z.relative),df=delta(u0,f.relative);
 return {point,side:f.side,angle:f.angle,area:f.area,start,full:read(f),mid:read(m),fine:read(z),fullMotion:df,firstHalfMotion:d1,secondHalfMotion:d2,forceDifference:tractionDifference(f.force,z.force),halfMotionTurn:tractionDifference(d1,d2).angleDeg,fullRawWork:f.dissipation,halfRawWork:m.dissipation+z.dissipation};
}
