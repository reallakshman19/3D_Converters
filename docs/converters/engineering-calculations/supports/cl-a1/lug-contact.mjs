function finite(v){return typeof v==='number'&&Number.isFinite(v)}

function pos(v){return finite(v)&&v>0}

function toePrying(boltForces,g){
 const {rootWidth:w,thickness:t,lever:a,toeLever:b,earE:E,toeGap:gap,toeStiffness:k,allow}=g;
 if(![w,t,a,b,E,k,allow].every(pos)||b<=a||!finite(gap)||!Array.isArray(boltForces)||!boltForces.length||boltForces.some(v=>!finite(v.force)||v.force<0))throw Error('Toe model requires actual ear geometry, toe beyond bolt axis, positive stiffness and signed initial toe gap.');
 const B=boltForces.reduce((s,v)=>s+v.force,0),I=w*t**3/12,Z=w*t**2/6,Cba=a*a*(3*b-a)/(6*E*I),Cbb=b**3/(3*E*I),freeToe=Cba*B;
 const Q=Math.max(0,(freeToe-gap)/(Cbb+1/k)),toeDeflection=freeToe-Cbb*Q;
 const rootShear=B-Q,rootMoment=B*a-Q*b,boltMoment=-Q*(b-a),maxMoment=Math.max(Math.abs(rootMoment),Math.abs(boltMoment));
 const maxShear=Math.max(Math.abs(rootShear),Q),bending=maxMoment/Z,shear=1.5*maxShear/(w*t),equivalent=Math.hypot(bending,Math.sqrt(3)*shear);
 return {boltForce:B,toeReaction:Q,rootShear,rootMoment,boltMoment,toeDeflection,remainingGap:Math.max(0,gap-toeDeflection),toeCompression:Math.max(0,toeDeflection-gap),bending,shear,equivalent,utilization:equivalent/allow,momentBalance:rootMoment+Q*b-B*a,warning:'One elastic cantilever ear with unilateral toe support. Retained bolt force is prescribed from the clamp solver; toe reaction is not fed back into bolt elongation or opposed-ear compatibility. Confirm actual closing direction and geometry.'};
}

function ligamentChecks(g){
 const {rootWidth:w,thickness:t,holeDiameter:d,netHoles:n,edgeDistance:e,shearForce:F,tensionForce:T,netAllow,bearingAllow,shearAllow}=g;
 if(![w,t,d,e,netAllow,bearingAllow,shearAllow].every(pos)||!Number.isInteger(n)||n<1||w<=n*d||e<=d/2||![F,T].every(finite))throw Error('Enter actual net section width, holes on failure plane, loaded edge distance, signed in-plane force per fastener, net tension and stress limits.');
 const netArea=(w-n*d)*t,tearArea=2*(e-d/2)*t,bearingArea=d*t,netStress=Math.max(0,T)/netArea,bearingStress=Math.abs(F)/bearingArea,tearStress=Math.abs(F)/tearArea;
 return {netArea,tearArea,bearingArea,netStress,bearingStress,tearStress,netUtilization:netStress/netAllow,bearingUtilization:bearingStress/bearingAllow,tearUtilization:tearStress/shearAllow,warning:'Nominal in-plane ligament, bearing and two-plane tear-out screens, using explicit in-plane demand; not a bolt tension-to-bearing assumption or code-specific joint capacity.'};
}
export { toePrying, ligamentChecks };
