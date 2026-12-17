// Frozen-pressure Coulomb disks mapped into coaxial axial-force/torque space.
// This is the ideal freely allocatable traction envelope, not actual band load sharing.
export function coaxialGrip(bands,basis,F,T){
 const R=Math.max(...bands.map(b=>b.radius)),x=Math.abs(F),y=Math.abs(T)/R;
 const rows=bands.map(b=>({C:b[basis].axial,r:b.radius/R,radius:b.radius}));
 const total=rows.reduce((s,b)=>s+b.C,0),demand=Math.hypot(x,y);
 if(!Number.isFinite(total)||!Number.isFinite(demand))throw Error('Grip demand or capacity is outside numerical range.');
 if(!total)return {utilization:x||y?'unbounded':0,allocations:[],axisRadius:R};
 const edge=theta=>{const a=theta===Math.PI/2?0:Math.cos(theta),b=Math.sin(theta);return rows.map(v=>{const h=Math.hypot(a,v.r*b);return {axial:v.C*a/h,tangential:v.C*v.r*b/h,radius:v.radius}})};
 let theta=0;
 if(!x)theta=Math.PI/2;
 else if(y){let lo=0,hi=Math.PI/2;for(let j=0;j<64;j++){const m=(lo+hi)/2,p=edge(m),X=p.reduce((s,v)=>s+v.axial,0),Y=p.reduce((s,v)=>s+v.tangential*v.radius/R,0);if(Y*(x/demand)<X*(y/demand))lo=m;else hi=m;}theta=(lo+hi)/2;}
 const boundary=edge(theta),X=boundary.reduce((s,v)=>s+v.axial,0),Y=boundary.reduce((s,v)=>s+v.tangential*v.radius/R,0);
 const utilization=x===0&&y===0?0:demand/Math.hypot(X,Y);
 const allocations=boundary.map((v,i)=>({band:i+1,axial:Math.sign(F)*utilization*v.axial,tangential:Math.sign(T)*utilization*v.tangential,torque:Math.sign(T)*utilization*v.tangential*v.radius,frictionLimit:rows[i].C}));
 return {utilization,allocations,axisRadius:R};
}
