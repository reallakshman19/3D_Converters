import {solveAnnulus} from '../converters/engineering-calculations/supports/cl-a1/continuum-fea.mjs';
import {writeFileSync} from 'node:fs';
const cases=[];for(const [ri,ro] of [[25,30],[70,84.15],[40,80]])for(const [pi,po] of [[8,0],[0,5]])for(const mode of ['stress','strain'])cases.push({ri,ro,pi,po,mode,E:200000,nu:.3});
const exact=(c,r)=>{const {ri:a,ro:b,pi,po,nu,E}=c,A=(pi*a*a-po*b*b)/(b*b-a*a),B=a*a*b*b*(pi-po)/(b*b-a*a),sr=A-B/r**2,st=A+B/r**2;return {sr,st,u:c.mode==='stress'?((1-nu)*A*r+(1+nu)*B/r)/E:(1+nu)*((1-2*nu)*A*r+B/r)/E};};
const rows=[];for(const [idx,c] of cases.entries())for(const [nt,nr] of [[32,2],[64,4],[128,12]]){const v=solveAnnulus({...c,nt,nr}),a=exact(c,c.ri),b=exact(c,c.ro),den=Math.max(...v.samples.map(s=>Math.abs(exact(c,s.r).st)),1e-12),stressErr=Math.sqrt(v.samples.reduce((sum,s)=>sum+(s.st-exact(c,s.r).st)**2+(s.sr-exact(c,s.r).sr)**2,0)/v.samples.length)/den,displacementError=Math.max(Math.abs(v.innerDisplacement-a.u),Math.abs(v.outerDisplacement-b.u))/Math.max(Math.abs(a.u),Math.abs(b.u));rows.push({case:idx+1,...c,nt,nr,elements:nt*nr,stressErr,displacementError,residual:v.residual,energyError:Math.abs(2*v.energy-v.work)/Math.max(Math.abs(v.work),1e-15),maxConstraintReaction:v.maxConstraintReaction,iterations:v.iterations});}
const checks=[];function check(label,ok){checks.push({label,ok});if(!ok)throw Error(label)}
check('C1 36 solves, finite stresses and displacement',rows.length===36&&rows.every(v=>Number.isFinite(v.stressErr)&&Number.isFinite(v.displacementError)));
check('C2 all 12 stress errors decrease across densities',cases.every((_,i)=>rows[i*3].stressErr>rows[i*3+1].stressErr&&rows[i*3+1].stressErr>rows[i*3+2].stressErr));
check('C3 fine displacement <= 1%',rows.filter(v=>v.nr===12).every(v=>v.displacementError<.01));
check('C4 fine stress RMS <= 5%',rows.filter(v=>v.nr===12).every(v=>v.stressErr<.05));
check('C5 equilibrium and energy agreement',rows.every(v=>v.residual<1e-8&&v.energyError<1e-7&&v.maxConstraintReaction<1e-5));
const c={...cases[0],nt:32,nr:2},v=solveAnnulus(c),z=solveAnnulus({...c,pi:0,po:0}),d=solveAnnulus({...c,pi:c.pi*2}),st=solveAnnulus({...c,E:c.E*2});
check('C6 explicit zero pressure gives zero stress/displacement',z.peakVM===0&&z.maxDisp===0);
check('C7 pressure doubling linear response',Math.abs(d.peakVM/v.peakVM-2)<1e-10&&Math.abs(d.maxDisp/v.maxDisp-2)<1e-10);
check('C8 E doubling halves displacement and preserves stress',Math.abs(st.maxDisp/v.maxDisp-.5)<1e-10&&Math.abs(st.peakVM/v.peakVM-1)<1e-10);
let refused=0;for(const k of [{ri:null},{ro:0},{nu:.5},{pi:null},{nt:31},{mode:''}])try{solveAnnulus({...c,...k})}catch{refused++}check('G1 invalid/missing parameters never inferred',refused===6);
check('G2 reproducible exact same input',JSON.stringify(v)===JSON.stringify(solveAnnulus(c)));
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({scope:'Analytical mathematical benchmarks, not actual installation or physical measurements',rows,checks},null,2));console.log(JSON.stringify({checks,maxFineStress:Math.max(...rows.filter(x=>x.nr===12).map(x=>x.stressErr)),maxFineDisplacement:Math.max(...rows.filter(x=>x.nr===12).map(x=>x.displacementError)),maxResidual:Math.max(...rows.map(x=>x.residual))}));
