// Exact kinematic elimination of guided pipe bore ports. Both generalized DOFs
// are in mm: axial displacement and circumferential displacement R*rotation.
export function forcePortMap(m,offset,pipe,axialPorts,R,n){
 const map=Array.from({length:n},(_,i)=>m.fixed.has(i)?null:[i,1]);
 const p=new Set(axialPorts);
 for(const i of m.fixed){if(p.has(i))map[i]=[n,1];else if(i<offset&&(i>>1)>=pipe.nodeFirst&&(i>>1)<pipe.nodeFirst+pipe.nodeCount){const [x,y]=m.nodes[i>>1];map[i]=[n+1,(i%2?x:-y)/R];}}
 return {map,n,fixed:new Set(m.fixed)};
}
// P^T R and P^T K P with external generalized load in N. Fixed-cap Newton
// matrix is symmetric; no claim of a monolithic normal/friction Jacobian.
export function reduceForcePorts(ev,u,p,load){
 const {map,n}=p,r=new Float64Array(n+2),rows=ev.rows?Array.from({length:n+2},()=>new Map()):null;
 for(let i=0;i<n;i++){const a=map[i];if(!a)continue;r[a[0]]+=a[1]*ev.r[i];if(rows)for(const [j,v] of ev.rows[i]){const b=map[j];if(b)rows[a[0]].set(b[0],(rows[a[0]].get(b[0])||0)+a[1]*v*b[1]);}}
 r[n]-=load[0];r[n+1]-=load[1];
 const d=portMotion(u,p);
 return {r,rows,energy:ev.energy-load[0]*d[0]-load[1]*d[1]};
}
export function portMotion(u,p){const {map,n}=p,d=[0,0],w=[0,0];for(let i=0;i<n;i++){const a=map[i];if(a&&a[0]>=n){const j=a[0]-n;d[j]+=a[1]*u[i];w[j]+=a[1]**2;}}return d.map((x,i)=>x/w[i]);}
export function expandForceStep(d,p){return Float64Array.from(p.map,a=>a?a[1]*d[a[0]]:0);}
// Condense fixed-cap tangent by solving the two unit-port displacement cases.
// Positive eigenvalues are only a frozen-multiplier stiffness diagnostic.
export function portStiffness(rows,p,contactCG){const {n,fixed}=p,hold=new Set([...fixed,n,n+1]),S=[[0,0],[0,0]];for(let j=0;j<2;j++){const rhs=Float64Array.from({length:n+2},(_,i)=>hold.has(i)?0:-(rows[i].get(n+j)||0)),x=contactCG(rows,rhs,hold);x[n+j]=1;for(let a=0;a<2;a++)for(const [i,k] of rows[n+a])S[a][j]+=k*x[i];}const a=S[0][0],b=(S[0][1]+S[1][0])/2,d=S[1][1],q=Math.hypot(a-d,2*b);return {matrix:S,eigenvalues:[(a+d-q)/2,(a+d+q)/2],asymmetry:Math.abs(S[0][1]-S[1][0])};}
