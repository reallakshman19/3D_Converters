/* Desktop-first SVG explanations. Geometry and labels are read from immutable benchmark records.
 * No solver, inferred fixture dimensions, or physical acceptance decision in this module. */
const PURecordDiagram=(()=>{
'use strict';
const NS='http://www.w3.org/2000/svg',C={ink:'#203247',muted:'#506479',steel:'#dbe5ee',edge:'#536a80',load:'#bb3428',measure:'#087e82',ghost:'#a3b2c0',paper:'#f8fafc'};
const num=(x,n=4)=>Number.isFinite(x)?Number(x.toPrecision(n)).toString():'Not assessed';
const node=(tag,attrs={},text)=>{const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e;};
function family(r){if(r.kind==='observation')return 'observation';if(r.kind!=='mechanism')return r.kind;return r.id.split('-')[0].toLowerCase();}
function diagram(r,receipt){
 const i=r.inputs||{},f=family(r),svg=node('svg',{viewBox:'0 0 500 350',role:'img','aria-label':r.id+' engineering explanation','data-record-id':r.id,'data-family':f,width:'100%',xmlns:NS});
 const title=node('title',{},r.id+' — '+r.quantity),desc=node('desc',{},r.explanation);svg.append(title,desc);
 const put=(tag,a,t)=>{const e=node(tag,a,t);svg.append(e);return e;};
 const line=(x1,y1,x2,y2,stroke=C.edge,extra={})=>put('line',{x1,y1,x2,y2,stroke,'stroke-width':1.7,...extra});
 const path=(d,stroke=C.edge,fill='none',extra={})=>put('path',{d,stroke,fill,'stroke-width':1.8,'stroke-linejoin':'round','stroke-linecap':'round',...extra});
 const rect=(x,y,w,h,fill=C.steel,extra={})=>put('rect',{x,y,width:w,height:h,rx:2,fill,stroke:C.edge,'stroke-width':1.5,...extra});
 const circle=(cx,cy,r,fill='none',extra={})=>put('circle',{cx,cy,r,fill,stroke:C.edge,'stroke-width':1.5,...extra});
 const txt=(x,y,t,extra={})=>put('text',{x,y,fill:C.ink,'font-family':'system-ui,sans-serif','font-size':12,...extra},t);
 const center=(x,y,t,extra={})=>txt(x,y,t,{'text-anchor':'middle',...extra});
 const small=(x,y,t,extra={})=>txt(x,y,t,{'font-size':10.5,fill:C.muted,...extra});
 const arrow=(x1,y1,x2,y2,color=C.load)=>{line(x1,y1,x2,y2,color,{'stroke-width':2.4});const a=Math.atan2(y2-y1,x2-x1),l=9;path('M '+(x2-l*Math.cos(a-.48))+' '+(y2-l*Math.sin(a-.48))+' L '+x2+' '+y2+' L '+(x2-l*Math.cos(a+.48))+' '+(y2-l*Math.sin(a+.48)),color);};
 const dim=(x1,y1,x2,y2,label,tx,ty)=>{line(x1,y1,x2,y2,C.measure,{'stroke-dasharray':'3 3'});const a=Math.atan2(y2-y1,x2-x1)+Math.PI/2;for(const [x,y] of [[x1,y1],[x2,y2]])line(x-5*Math.cos(a),y-5*Math.sin(a),x+5*Math.cos(a),y+5*Math.sin(a),C.measure);center(tx,ty,label,{fill:C.measure,'font-size':11});};
 const heading=t=>txt(20,23,t,{'font-weight':650,'font-size':15});
 const footer=t=>small(20,338,t);
 const loadText=(x,y,t)=>txt(x,y,t,{fill:C.load,'font-weight':600});
 const metric=(x,y,t)=>txt(x,y,t,{fill:C.measure,'font-weight':600});
 let caption='';
 put('rect',{x:0,y:0,width:500,height:350,rx:8,fill:C.paper});
 if(f==='preload'){
  heading('Straight-bolt torque / tension');
  rect(92,117,220,43);rect(92,164,220,43);rect(189,75,26,164,'#a6bacb');
  rect(174,67,56,22,'#91a8bd');rect(174,232,56,24,'#91a8bd');
  for(let y=211;y<232;y+=5)line(189,y,215,y+4,C.edge);
  path('M 168 65 A 40 27 0 1 1 231 51',C.load);arrow(231,51,239,65);loadText(269,62,'T = '+num(i.torque_Nm)+' N·m');
  arrow(202,116,202,92);arrow(202,208,202,230);
  arrow(145,100,145,116,C.measure);arrow(145,225,145,208,C.measure);
  dim(189,271,215,271,'d = '+num(i.d_mm)+' mm',202,288);metric(335,130,'K = '+num(i.K));
  small(331,158,'Bolt tension');small(331,175,'Joint compression');line(310,155,330,155,C.load);line(310,171,330,171,C.measure);
  footer('Schematic straight bolt; joint dimensions not inferred.');
  caption='Torque acts on the fastener; axial preload is the predicted response. Opposing joint compression balances the tension. The source torque interpretations stay separate.';
 }else if(f==='slip'){
  heading('C01 — equivalent friction moment');
  circle(187,173,76,C.steel);circle(187,173,4,C.ink);
  const contact=263;rect(contact,159,14,28,'#9bb0c2');
  arrow(316,173,277,173);loadText(304,159,'C');arrow(263,173,263,115,C.measure);metric(277,110,'μC');
  path('M 130 107 A 85 85 0 0 1 254 125',C.load);arrow(254,125,260,141);loadText(72,91,'Applied M');
  dim(187,193,263,193,'source lever',225,215);
  metric(300,215,num(i.width_in)+' in');small(300,234,'n = '+num(i.bolts)+' U-bolt(s)');small(300,251,'Pleg = '+num(12*i.torque_lbft/(i.K*i.rod_in))+' lbf');small(300,268,'μ = '+num(i.mu));
  footer('Equivalent moment arm only; carrier radius is not established.');
  caption='The source lever multiplies the friction resultant, not an independently established carrier radius. The drawing is an algebraic free-body abstraction, not the actual clamp geometry.';
 }else if(f==='pressure'){
  heading('Carrier — thick-cylinder pressure');
  const cx=187,cy=174,R=100,ri=R*i.inner_in/i.outer_in;
  circle(cx,cy,R,C.steel);circle(cx,cy,ri,C.paper);
  for(let j=0;j<8;j++){const a=j*Math.PI/4,ux=Math.cos(a),uy=Math.sin(a);
   if(i.internal_psi>0)arrow(cx+(ri-23)*ux,cy+(ri-23)*uy,cx+ri*ux,cy+ri*uy);
   if(i.external_psi>0)arrow(cx+(R+25)*ux,cy+(R+25)*uy,cx+R*ux,cy+R*uy);}
  circle(cx+ri,cy,4,C.measure,{stroke:C.measure});line(cx+ri,cy,320,cy,C.measure);metric(325,169,'Inner hoop');small(325,186,'stress location');
  metric(318,76,'pᵢ = '+num(i.internal_psi)+' psi');metric(318,95,'pₒ = '+num(i.external_psi)+' psi');
  small(318,124,'a = '+num(i.inner_in)+' in');small(318,141,'b = '+num(i.outer_in)+' in');
  dim(cx,cy,cx-R,cy,'b',cx-R/2,cy-8);
  footer('Open ends; pressure arrows only for nonzero source pressure.');
  caption='Internal pressure acts outward on the bore; external pressure acts inward on the outside. The marked inner fibre is the Lamé hoop-stress comparison location. No contact or buckling load is represented.';
 }else if(['ring','cornell','steel','cast'].includes(f)){
  heading(f==='cast'?'Cast-steel ring — thick section':f==='steel'?'Steel ring — measured inner hoop strain':f==='cornell'?'Composite ring — loaded diameter stiffness':'Elastic ring — diametral displacement');
  const R=f==='cast'?i.outside_in/2:f==='steel'?i.outerRadius_mm:f==='cornell'?(i.D_in+i.wall_in)/2:i.R;
  const wall=f==='cast'?(i.outside_in-i.inside_in)/2:f==='steel'?i.outerRadius_mm-i.innerRadius_mm:f==='cornell'?i.wall_in:i.t;
  const width=f==='cast'?i.width_in:f==='steel'?i.width_mm:f==='cornell'?i.width_in:i.B;
  const unit=['cornell','cast'].includes(f)?'in':'mm',P=f==='cast'?i.incrementalForce_N:f==='steel'?i.P_N:f==='cornell'?i.force_lbf:i.P,pu=f==='cornell'?'lbf':'N';
  const cx=168,cy=177,rad=100,inner=rad*(1-wall/R);
  circle(cx,cy,rad,C.steel);circle(cx,cy,inner,C.paper);
  arrow(cx,39,cx,cy-rad);arrow(cx,315,cx,cy+rad);loadText(cx+13,49,'P = '+num(P)+' '+pu);loadText(cx+13,313,'P');
  dim(cx-rad,cy,cx+rad,cy,'OD = '+num(2*R)+' '+unit,cx,cy-7);
  line(cx+inner,cy+10,cx+rad,cy+10,C.measure);small(296,102,'Wall = '+num(wall)+' '+unit);small(296,120,'Width = '+num(width)+' '+unit);
  if(f==='cast'){circle(cx,cy-inner,3,C.measure,{stroke:C.measure});circle(cx,cy-rad,3,C.load,{stroke:C.load});line(cx+rad,cy,290,cy,C.measure);small(296,151,'Outer / inner distinct');small(296,169,'t/Rm = '+num(r.recordedDetails.thinness_t_over_rm));small(296,190,'E = '+num(i.E_MPa/1000)+' GPa');small(296,211,'Thick-ring warning');}
  else if(f==='steel'){circle(cx,cy-inner,4,C.measure,{stroke:C.measure});path('M '+(cx+4)+' '+(cy-inner)+' L 285 73 L 294 73',C.measure);metric(296,76,'Inner hoop gauge');small(296,149,'Ring '+i.ring+' · '+i.mp);small(296,168,'E = '+num(i.E_MPa/1000)+' GPa');}
  else{put('ellipse',{cx,cy,rx:rad+9,ry:rad-9,fill:'none',stroke:C.measure,'stroke-width':1.6,'stroke-dasharray':'6 4'});small(296,76,'Dashed: illustrative');small(296,91,'deformation, exaggerated');if(f==='cornell'){small(296,151,'Mean-D assumption');small(296,169,'E = '+num(i.supplier_E_ksi)+' ksi');}else{small(296,151,'E = '+num(i.E/1000)+' GPa');small(296,169,'Harmonics = '+i.harmonics);}}
  footer(f==='cast'?'Incremental compression from 1,000 lbf baseline; outer / inner measured.':f==='cornell'?'Uniform equivalent ring; actual composite wall is nonuniform.':'Section view; diametral loads and zero pressure.');
  caption=f==='cast'?'Actual dimensions and independent coupon E. Red/teal points identify outer and inner load-axis fibres; separate surface measurements are retained. The reduced ring gives a midline spread, not distinct surface displacement.':f==='steel'?'Two equal opposed forces compress the ring; the gauge is rotated onto the load axis for each reading. The highlighted point is the inner hoop fibre used by the benchmark.':f==='cornell'?'The model uses the explicit mean-diameter interpretation and supplier modulus. The dashed shape is only a qualitative illustration; measured stiffness is not fitted.':'The vertical diameter contracts and the transverse diameter expands. The dashed ellipse is exaggerated, not a numerical deformed shape.';
 }else if(f==='seat'){
  heading('Nut-seat — unilateral pressure');
  const d=receipt?.calculation?.detail?.production||r.recordedDetails?.production;
  const cx=115,cy=140,ro=77,ri=ro*i.ri/i.ro;
  circle(cx,cy,ro,C.steel);circle(cx,cy,ri,C.paper);
  if(d){const slope=i.k*d.relativeTilt_rad,peak=d.maxPressure_MPa;
   const pAt=x=>Math.max(0,peak+slope*(x-i.ro));
   // Bands use the signed analytical pressure law, clipped to the physical annulus.
   const clipId='pu-seat-annulus';const defs=put('defs',{}),clip=node('clipPath',{id:clipId});clip.append(node('path',{d:'M '+(cx-ro)+' '+cy+' a '+ro+' '+ro+' 0 1 0 '+(2*ro)+' 0 a '+ro+' '+ro+' 0 1 0 '+(-2*ro)+' 0 M '+(cx-ri)+' '+cy+' a '+ri+' '+ri+' 0 1 0 '+(2*ri)+' 0 a '+ri+' '+ri+' 0 1 0 '+(-2*ri)+' 0','clip-rule':'evenodd','fill-rule':'evenodd'}));defs.append(clip);
   for(let j=0;j<48;j++){const x=-i.ro+(j+.5)*2*i.ro/48,p=pAt(x);if(p>0)put('rect',{x:cx-ro+j*2*ro/48,y:cy-ro,width:2*ro/48+.2,height:2*ro,fill:C.measure,'fill-opacity':.12+.72*p/peak,'clip-path':'url(#'+clipId+')'});}
   const x0=258,x1=470,y0=215,y1=70,points=[];for(let j=0;j<=80;j++){const x=-i.ro+j*2*i.ro/80;points.push([x0+(x+i.ro)/(2*i.ro)*(x1-x0),y0-pAt(x)/peak*(y0-y1)]);}
   line(x0,y0,x1,y0);line(x0,y0,x0,y1-12);path('M '+x0+' '+y0+' L '+points.map(p=>p.join(' ')).join(' L ')+' L '+x1+' '+y0+' Z',C.measure,'#c5e3e3');path('M '+points.map(p=>p.join(' ')).join(' L '),C.measure);
   small(251,57,'p (MPa)');small(x1-55,y1-6,'pmax '+num(peak));small(x0-8,y0+15,'−ro');small(x1-16,y0+15,'+ro');small(338,y0+30,'x across annulus');
   metric(37,246,'Contact = '+num(100*d.contactFraction,5)+'%');small(37,265,d.fullContact?'Full contact':'Partial contact / lift-off');small(257,267,'θ = '+num(i.theta)+' rad');
  }
  dim(cx,cy,cx+ro,cy,'ro '+num(i.ro)+' mm',cx+ro/2,cy-8);small(37,285,'ri = '+num(i.ri)+' mm');loadText(37,304,'P = '+num(i.P)+' N');
  footer('Pressure bands and line use recorded/live production result.');
  caption='The annulus and pressure profile illustrate the unilateral law. Zero-pressure regions carry no tensile contact. The profile is reconstructed from the actual peak pressure and relative tilt, not a measured pressure map.';
 }else if(f==='section'){
  heading(r.id==='SECTION-1'?'C03 — curved crown section':r.id==='SECTION-2'?'C03 — straight shank section':'C03 — thread-root nominal section');
  const curved=r.id==='SECTION-1',thread=r.id==='SECTION-3';
  if(curved){path('M 85 230 A 102 102 0 0 1 289 230',C.edge,'none',{'stroke-width':24});path('M 85 230 A 102 102 0 0 1 289 230',C.steel,'none',{'stroke-width':19});line(187,230,187,128,C.measure,{'stroke-dasharray':'4 3'});metric(194,174,'r = '+num(i.r)+' mm');arrow(85,233,85,284);arrow(289,233,289,284);small(105,112,'Crown fibre envelope');}
  else{rect(68,145,243,30);if(thread){for(let x=190;x<311;x+=12)path('M '+x+' 145 l 5 -5 l 5 5 M '+x+' 175 l 5 5 l 5 -5',C.edge);line(190,151,311,151,C.measure,{'stroke-dasharray':'3 3'});line(190,169,311,169,C.measure,{'stroke-dasharray':'3 3'});}arrow(67,160,25,160);arrow(311,160,353,160);arrow(311,175,311,213);path('M 332 110 A 30 30 0 0 1 358 137',C.load);arrow(358,137,358,145);dim(108,145,108,175,'d',126,164);}
  circle(407,93,32,C.steel);line(375,93,439,93,C.measure);center(407,139,'d = '+num(i.d)+' mm',{'font-size':11,fill:C.measure});
  loadText(331,220,'N = '+num(i.N)+' N');loadText(331,239,'V = '+num(i.V)+' N');loadText(331,258,'M = '+num(i.M)+' N·mm');
  footer('Prescribed section actions; nominal elastic stress, not fracture.');
  caption='Axial force, shear and moment are prescribed section actions. The highlighted section is the crown, gross shank or reduced thread root as selected. This is not an assembly-derived force path or notch stress.';
 }else if(f==='m1'){
  heading('C02 — elastic cantilever');
  rect(50,98,19,166,'#a5b4c3');for(let y=105;y<260;y+=14)line(35,y+8,50,y);
  rect(69,160,336,21);line(69,170,405,170,C.ghost,{'stroke-dasharray':'5 4'});
  path('M 69 170 C 181 170 291 180 405 211',C.measure,'none',{'stroke-dasharray':'6 4','stroke-width':2.6});
  arrow(405,110,405,158);loadText(320,99,'F = '+num(i.F)+' N');
  dim(69,242,405,242,'L = '+num(i.L)+' mm',237,260);
  dim(429,170,429,211,'δ',447,195);small(86,282,'δ = '+num(i.delta,6)+' mm');small(86,299,'θ = '+num(i.theta,6)+' rad');small(295,282,'b × h = '+i.b+' × '+i.h+' mm');
  footer('Dashed deflected shape exaggerated; prescribed displacement/rotation.');
  caption='The beam is fixed at one end; the source hand calculation prescribes the free-end displacement and rotation. The production routine checks the resulting tip force and root moment.';
 }else{
  heading('Evidence scope — no matched fixture');
  for(const [y,head,sub] of [[48,'1 · Published observation','Original source and locator shown beside the record'],[142,'2 · Applicability assessment','Load path / material / measured input limitations'],[236,'3 · No comparable app prediction','Missing equivalent physical inputs retained explicitly']]){
   rect(32,y,436,62,'#e7eef4');txt(48,y+23,head,{'font-size':13,'font-weight':650});small(48,y+43,sub);}
  arrow(250,110,250,142,C.muted);arrow(250,204,250,236,C.muted);footer('Evidence diagram only — no invented test geometry or forces.');
  caption='An observation-only record explains the missing equivalence. The diagram intentionally does not reconstruct an unknown specimen or assign a numerical result.';
 }
 return {svg,caption,family:f};
}
function mount(r,receipt){
 const {svg,caption,family:f}=diagram(r,receipt),figure=document.createElement('figure');
 figure.className='pu-record-figure';figure.dataset.family=f;figure.dataset.recordId=r.id;figure.append(svg);
 const cap=document.createElement('figcaption');cap.textContent=caption;figure.append(cap);
 if(r.kind!=='observation'){
  const bar=document.createElement('div');bar.className='pu-diagram-key';bar.textContent='Red: applied load / action · Teal: measurement / response · Schematic, not to scale.';figure.append(bar);
 }
 return figure;
}
return {family,diagram,mount};
})();
