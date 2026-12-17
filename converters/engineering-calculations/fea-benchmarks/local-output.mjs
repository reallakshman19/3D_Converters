import {fmt} from './dimension-canvas.mjs';
import {el} from './ring-input-view.mjs';
import {structureFigure} from './structure-figure.mjs';

export function localChecks(input){
  const {Fx,Fy,M,length:L,width:b,depth:h,E,mode}=input;
  const I=b*h**3/12;
  return {rx:-Fx,ry:-Fy,mz:-(M+L*Fy),
    ux:mode==='stress'?Fx*L/(b*h*E):null,
    uy:mode==='stress'?(Fy*L**3/3+M*L**2/2)/(E*I):null};
}
function reportTable(host,data,checks){
  const labels=['Quantity','Calculated','Independent reference','Calculated − reference'];
  const t=el(host,'table');const tr=el(el(t,'thead'),'tr');
  for(const label of labels)el(tr,'th',label).scope='col';
  const b=el(t,'tbody');
  for(const [key,name,unit] of [['rx','Root reaction X','N'],['ry','Root reaction Y','N'],
    ['mz','Root reaction Mz','N·mm'],['ux','Mean tip movement X','mm'],['uy','Mean tip movement Y','mm'],['peak','Peak integration-point von Mises','MPa']]){
    const actual=data.values[key],ref=checks[key],row=el(b,'tr');
    const show=n=>Number.isFinite(n)?fmt(n)+' '+unit:'—';
    const cells=[name,show(actual),show(ref),show(ref==null?null:actual-ref)];
    cells.forEach((v,i)=>{
      const td=el(row,'td');
      const heading=el(td,'span',labels[i]);heading.className='fea-mobile-value-label';heading.setAttribute('aria-hidden','true');
      el(td,'span',v);
    });
  }
}
export function showLocalOutput(host,run,stale){
  host.replaceChildren();
  if(!run){el(host,'p','No result yet. Enter the required inputs and run the strip check.');return;}
  if(stale)el(host,'p','Out of date: this is the previous run.').className='ring-stale';
  const {input,data,checks}=run;
  el(host,'h4','Root reactions, tip movement and local stress');
  reportTable(host,data,checks);
  const hand=el(host,'details');el(hand,'summary','How the hand checks are calculated');
  el(hand,'p','Fixed-root equilibrium: Rx = −Fx, Ry = −Fy, and root Mz = −(end Mz + Fy × length).');
  el(hand,'p','Plane-stress beam estimates: tip X = Fx × L/(E × A); tip Y = (Fy × L³/3 + end Mz × L²/2)/(E × I). A = width × depth, I = width × depth³/12. No shear deflection or detailed root restraint effects.');
  el(host,'p','Relative solver residual: '+data.diagnostics.residual.toExponential(2)+'.');
  host.append(structureFigure(host.ownerDocument,input,data));
  el(host,'p','Peak stress is mesh-sensitive near the fixed root and corners. Not a bolt-hole, curved-ear, weld or full-joint capacity check.');
}
