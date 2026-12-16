/* Independent engineering checks on explicit analytical fixtures, not physical tests. */
function verify(m,legacy){
 const checks=[],cases=[],seatCases=[];
 const check=(id,pass,detail)=>checks.push({id,pass:!!pass,detail});
 const close=(a,b,tol)=>Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b));
 const fixtures=[[-.1,0,0,1000,200,0],[-.1,.05,0,1000,200,.3],[-.1,.5,0,1000,200,.3],[-.1,-.5,0,1000,200,.3],[.1,.2,20,1000,200,.3],[0,.2,-20,1000,200,.3],[-.2,.05,10,1000,200,.6],[-.2,-.05,-10,1000,200,.6],[-.2,.4,10,1000,200,.1],[-.2,-.4,-10,1000,200,.1],[-.05,.1,2,3000,500,.5],[-.05,-.1,-2,3000,500,.5]];
 for(const [g,ds,prev,kn,kt,mu] of fixtures){
  const z=m.coulomb(g,ds,prev,kn,kt,mu),p=g<0?-kn*g:0,trial=prev-kt*ds,t=Math.sign(trial)*Math.min(Math.abs(trial),mu*p);
  cases.push({input:{g,ds,prev,kn,kt,mu},result:z,reference:{p,t}});
 }
 check('C1-normal-penalty',cases.every(c=>close(c.result.p,c.reference.p,1e-12)),cases.length);
 check('C2-coulomb-bound-and-zero-friction',cases.every(c=>close(c.result.t,c.reference.t,1e-12)&&Math.abs(c.result.t)<=c.input.mu*c.result.p+1e-12),cases.length);
 check('C3-open-contact',cases.filter(c=>c.input.g>=0).every(c=>c.result.open&&c.result.t===0&&c.result.D===0),2);
 check('C4-signed-reversal-and-dissipation',[[2,3],[6,7],[8,9],[10,11]].every(([i,j])=>close(cases[i].result.t,-cases[j].result.t,1e-12)&&close(cases[i].result.D,cases[j].result.D,1e-12))&&cases.every(c=>c.result.D>=0),4);
 for(const [P,theta,Kf,Kr,k,ri,ro] of [[12000,0,1e6,2e6,100,5,15],[12000,.001,1e6,2e6,100,5,15],[1500,.03,1e6,2e6,100,5,15],[1500,-.03,1e6,2e6,100,5,15],[0,.01,1e6,2e6,100,5,15]]){
  const z=m.transverseSeat(P,theta,Kf,Kr,k,ri,ro),slope=k*Math.abs(z.relativeTilt_rad),offset=z.maxPressure_MPa-slope*ro,n=65536,dx=2*ro/n;
  let F=0,M=0;
  for(let i=0;i<n;i++){const x=-ro+(i+.5)*dx,w=2*(Math.sqrt(Math.max(0,ro*ro-x*x))-Math.sqrt(Math.max(0,ri*ri-x*x))),pressure=Math.max(0,offset+slope*x);F+=pressure*w*dx;M+=x*pressure*w*dx;}
  seatCases.push({input:{P,theta,Kf,Kr,k,ri,ro},result:z,quadrature:{F,M:M*Math.sign(theta)}});
 }
 check('C5-seat-equilibrium-and-lift-off',seatCases.every(c=>close(c.quadrature.F,c.input.P,5e-5)&&close(c.quadrature.M,c.result.moment_Nmm,5e-5)&&c.result.minPressure_MPa>=0&&Math.abs(c.result.angleResidual_rad)<1e-10)&&seatCases[2].result.contactFraction<1&&seatCases[4].result.contactFraction===0,seatCases.map(c=>({fraction:c.result.contactFraction,forceError_N:c.quadrature.F-c.input.P,momentError_Nmm:c.quadrature.M-c.result.moment_Nmm})));
 check('G1-legacy-coulomb-parity',cases.every(c=>JSON.stringify(c.result)===JSON.stringify(legacy.coulomb(...Object.values(c.input)))),'exact baseline implementation');
 check('G2-legacy-seat-parity',seatCases.every(c=>JSON.stringify(c.result)===JSON.stringify(legacy.transverseSeat(...Object.values(c.input)))),'exact baseline implementation');
 return {schema:'common-fea-component-verification-1',scope:'Analytical contact/seat fixtures; no physical accuracy or full assembly claim.',checks,cases,seatCases,passed:checks.filter(c=>c.pass).length,total:checks.length};
}
if(typeof module!=='undefined'&&module.exports)module.exports={verify};
