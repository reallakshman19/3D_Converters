// Explicit rectangular section cuts normal to global Z, in the stated load path.
// Saint-Venant torsion of a rectangle, signed same-point normal and shear recovery.
const finite=v=>typeof v==='number'&&Number.isFinite(v),pos=v=>finite(v)&&v>0;
const keys=['Fx','Fy','Fz','Mx','My','Mz'];
export function rectangleTorsion(width,depth,terms){
 const a=Math.max(width,depth)/2,b=Math.min(width,depth)/2;let sum=0;
 for(let j=0;j<terms;j++){const n=2*j+1;sum+=Math.tanh(n*Math.PI*a/(2*b))/n**5}
 const J=16*a*b**3/3*(1-192*b/(Math.PI**5*a)*sum);
 const ratios=(k,x)=>{const z=Math.abs(x),d=Math.exp(-2*k*a),v=Math.exp(k*(z-a));return [v*(1+Math.exp(-2*k*z))/(1+d),Math.sign(x)*v*(1-Math.exp(-2*k*z))/(1+d)]};
 return {J,shear(x,y,T){const swap=width<depth,X=swap?y:x,Y=swap?-x:y;let tx=-2*Y,ty=0;
 for(let j=0;j<terms;j++){const n=2*j+1,k=n*Math.PI/(2*b),c=32*b*b/Math.PI**3*(-1)**j/n**3,[ch,sh]=ratios(k,X);tx+=c*k*ch*Math.sin(k*Y);ty+=c*k*sh*Math.cos(k*Y)}
 const scale=T/J;return swap?[-ty*scale,tx*scale]:[tx*scale,ty*scale];}};
}
export function cutBasis(c){
 const {width,depth,allow,samples,terms}=c;
 if(![width,depth,allow].every(pos)||!Number.isInteger(samples)||samples<2||samples%2||samples>80||!Number.isInteger(terms)||terms<5||terms>150)throw Error('Cut requires positive rectangular dimensions and stress limit, even grid 2–80, torsion terms 5–150, and an explicit numerical resolution.');
 const A=width*depth,Ix=width*depth**3/12,Iy=depth*width**3/12,t=rectangleTorsion(width,depth,terms),points=[];
 for(let i=0;i<=samples;i++)for(let j=0;j<=samples;j++){const x=width*(i/samples-.5),y=depth*(j/samples-.5),[torsionX,torsionY]=t.shear(x,y,1);points.push({x,y,torsionX,torsionY,vx:1.5/A*(1-(2*x/width)**2),vy:1.5/A*(1-(2*y/depth)**2)})}
 return {A,Ix,Iy,J:t.J,points,allow};
}
export function evaluateCut(l,b){
 if(!l||!keys.every(k=>finite(l[k])))throw Error('Enter six finite signed loads.');
 const {A,Ix,Iy,J,points,allow}=b;let peak=null,lo=Infinity,hi=-Infinity;
 for(const p of points){const {x,y}=p,normal=l.Fz/A+l.Mx*y/Ix-l.My*x/Iy,tx=l.Fx*p.vx+l.Mz*p.torsionX,ty=l.Fy*p.vy+l.Mz*p.torsionY,equivalent=Math.hypot(normal,Math.sqrt(3)*Math.hypot(tx,ty));lo=Math.min(lo,normal);hi=Math.max(hi,normal);if(!peak||equivalent>peak.equivalent)peak={x,y,normal,tx,ty,equivalent};}
 return {A,Ix,Iy,J,peak,utilization:peak.equivalent/allow,normalRange:[lo,hi],warning:'Rectangular beam cut, signed same-point elastic stress; sampled peak, Saint-Venant torsion and parabolic transverse shear. No local plate/gusset buckling, joint flexibility, weld or load sharing authority.'};
}
export function sectionCut(l,c){return evaluateCut(l,cutBasis(c));}
export function recoverCuts(c,coupled,reactions,transfer){
 if(c.shoeCuts==null)return null;
 if(!Array.isArray(c.shoeCuts))return [{name:'Shoe cuts',warning:'Invalid cut collection; re-enter explicit geometry.'}];
 if(!c.shoeCuts.length)return null;
 return c.shoeCuts.map((value,index)=>{const cut=value&&typeof value==='object'&&!Array.isArray(value)?value:{},out={index,name:cut.name||'Cut '+(index+1),scope:cut.scope};try{
 if(!['all','band1','band2'].includes(cut.scope)||![cut.x,cut.y,cut.z].every(finite)||!Array.isArray(c.offset)||!c.offset.every(finite))throw Error('Specify cut scope and centroid offsets from shoe check origin.');
 const d=c.offset.map((v,i)=>v-[cut.x,cut.y,cut.z][i]),basis=cutBasis(cut),evalAt=w=>{const wrench=transfer(w,d);return {wrench,...evaluateCut(wrench,basis)}};
 const pick=row=>cut.scope==='all'?row.transferredWrench:row.stationWrenches?.find(v=>v.x===c.bands?.[Number(cut.scope.slice(-1))-1]?.local?.stationX)?.wrench;
 const records=coupled?.path??[],available=records.filter(r=>pick(r));
 if(available.length){out.achieved=evalAt(pick(available.at(-1)));out.achievedEnvelope=available.reduce((a,r)=>{const value=evalAt(pick(r)),v={leg:r.leg,step:r.step,...value};return !a||v.peak.equivalent>a.peak.equivalent?v:a},null)}
 if(cut.scope==='all'){const demand=coupled?.requestedWrench??(!coupled?c.loads:null);if(demand)out.requested=evalAt(demand);const legs=coupled?.requestedLegs??[];if(legs.length)out.requestedEnvelope=legs.reduce((a,r,j)=>{const v={leg:j+1,step:r.steps,...evalAt(r.wrench)};return !a||v.peak.equivalent>a.peak.equivalent?v:a},null)}
 if(!out.achieved&&cut.scope!=='all')out.warning='No achieved station wrench available; no invented split of requested load.';
 if(!out.achieved&&!out.requested&&!out.warning)out.warning='No equilibrated or requested wrench available.';
 }catch(e){out.warning=e.message}return out});
}
