// Solve the actual nonsymmetric Jacobian using the symmetric frozen-cap matrix
// ONLY as a preconditioner. Verify the true coupled linear residual after each
// correction; no stiffness regularization or substitution of a different system.
export function contactCoupledLinear(rows,frozen,rhs,fixed,contactCG){
 const b=Float64Array.from(rhs,(v,i)=>fixed.has(i)?0:v),x=new Float64Array(b.length),norm=a=>Math.sqrt(a.reduce((s,v)=>s+v*v,0)),b0=norm(b);if(!b0)return x;
 const mul=a=>Float64Array.from(rows,(row,i)=>fixed.has(i)?0:[...row].reduce((s,[j,v])=>s+v*a[j],0));let r=b.slice();
 for(let k=0;k<24;k++){
  const d=contactCG(frozen,r,fixed),ad=mul(d),rr=r.reduce((s,v,i)=>s+v*ad[i],0),aa=ad.reduce((s,v)=>s+v*v,0);if(!(aa>0)||!Number.isFinite(rr))break;const a=rr/aa;for(let i=0;i<x.length;i++)x[i]+=a*d[i];r=b.map((v,i)=>v-mulAt(i));function mulAt(i){if(fixed.has(i))return 0;let z=0;for(const [j,v] of rows[i])z+=v*x[j];return z;}if(norm(r)/b0<=1e-10)return x;
 }
 // If single-direction residual minimization stalls, restart with a small
 // Krylov subspace of actual right-preconditioned nonsymmetric products.
 // The accumulated solution is retained; verify the true residual, not Hessenberg estimate.
 const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
 for(let restart=0;restart<2;restart++){
  const beta=norm(r);if(beta/b0<=1e-10)return x;
  const V=[r.map(v=>v/beta)],Z=[],H=Array.from({length:13},()=>new Float64Array(12)),cs=[],sn=[],g=new Float64Array(13);g[0]=beta;let used=0;
  for(let j=0;j<12;j++){
   const z=contactCG(frozen,V[j],fixed);Z.push(z);let w=mul(z);
   for(let pass=0;pass<2;pass++)for(let i=0;i<=j;i++){const a=dot(V[i],w);H[i][j]+=a;for(let k=0;k<w.length;k++)w[k]-=a*V[i][k];}
   H[j+1][j]=norm(w);const nextNorm=H[j+1][j];if(nextNorm>0)V.push(w.map(v=>v/nextNorm));
   for(let i=0;i<j;i++){const a=H[i][j],b=H[i+1][j];H[i][j]=cs[i]*a+sn[i]*b;H[i+1][j]=-sn[i]*a+cs[i]*b;}
   const h=Math.hypot(H[j][j],H[j+1][j]);if(!(h>0))break;cs[j]=H[j][j]/h;sn[j]=H[j+1][j]/h;H[j][j]=h;H[j+1][j]=0;g[j+1]=-sn[j]*g[j];g[j]*=cs[j];used=j+1;if(Math.abs(g[j+1])/b0<=1e-10||nextNorm<=Number.EPSILON*h)break;
  }
  if(!used)break;const y=new Float64Array(used);for(let i=used-1;i>=0;i--){let a=g[i];for(let j=i+1;j<used;j++)a-=H[i][j]*y[j];y[i]=a/H[i][i];}for(let j=0;j<used;j++)for(let i=0;i<x.length;i++)x[i]+=y[j]*Z[j][i];const ax=mul(x);r=b.map((v,i)=>v-ax[i]);if(norm(r)/b0<=1e-10)return x;
 }
 throw Error('Coupled linear residual unresolved with frozen-cap preconditioner');
}
// Normal force follows the current displacement in the inner residual.
// Multiplier iterates remain fixed. Merit is residual norm, not frozen-cap energy.
export function coupledInnerNewton(K,f,m,trial,points,shifted,c,ref,evaluateContact,vectorEval,addCapCoupling,contactCoupledLinear,contactCG,norm){
 const calc=(u,t)=>{const n=evaluateContact(K,f,m,u,false),cap=n.contacts.map(p=>c.mu*p.force),e=vectorEval(K,f,m,u,points,shifted,cap,t);if(t){e.frozen=e.rows.map(row=>new Map(row));addCapCoupling(e.rows,points,e.contacts,e.traction,c,shifted);}return e;};
 let ev,count=0;for(let i=0;i<60;i++){count++;ev=calc(trial,true);const r=norm(ev.free);if(r/ref<1e-8)return {trial,ev,count,ok:true};let du;try{du=contactCoupledLinear(ev.rows,ev.frozen,ev.free.map(x=>-x),m.fixed,contactCG);}catch(e){return {trial,ev,count,ok:false,reason:e.message};}let accepted=false;for(let a=1;a>=2**-25;a/=2){const next=trial.map((x,j)=>x+a*du[j]);if(norm(calc(next,false).free)<=r*(1-1e-4*a)){trial=next;accepted=true;break;}}if(!accepted)return {trial,ev,count,ok:false,reason:'Coupled residual line search unresolved'};}
 return {trial,ev,count,ok:false,reason:'Coupled inner update limit'};
}
