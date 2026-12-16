import {diagram} from './model-diagram.mjs';
import {plotField} from './structure-figure.mjs';
import {choice,el} from './ring-input-view.mjs';
const fmt=v=>Number.isFinite(v)?String(Number(v.toPrecision(7))):'—';
const pressureRows=[['inner','Inner radial displacement','mm'],['outer','Outer radial displacement','mm'],['peak','Peak von Mises at integration points','MPa']];
const platenRows=[['outerLoaded','Outer loaded diameter change','mm'],['outerTransverse','Outer transverse diameter change','mm'],['outer','Outer diameter spread change','mm'],['innerLoaded','Inner loaded diameter change','mm'],['innerTransverse','Inner transverse diameter change','mm'],['inner','Inner diameter spread change','mm']];
function numbers(host,result){
  const table=el(host,'table');const head=el(el(table,'thead'),'tr');
  for(const label of ['Quantity','Calculated','Units'])el(head,'th',label).scope='col';
  const body=el(table,'tbody');
  for(const [key,label,unit] of (result.kind==='cl-pressure'?pressureRows:platenRows)){
    const tr=el(body,'tr');for(const v of [label,fmt(result.data.values[key]),unit])el(tr,'td',v);
  }
}
function radial(host,data){
  if(!data.radialProfile)return;
  const details=el(host,'details');el(details,'summary','Through-wall stress profile');
  const table=el(details,'table');const head=el(el(table,'thead'),'tr');
  for(const n of ['Mean radius (mm)','Hoop stress (MPa)','Radial stress (MPa)'])el(head,'th',n).scope='col';
  const body=el(table,'tbody');
  for(const p of data.radialProfile){const row=el(body,'tr');for(const k of ['radius','hoop','radial'])el(row,'td',fmt(p[k]));}
}
export function ringOutput(host,model,c,result,stale){
  host.replaceChildren();model.replaceChildren();
  const doc=model.ownerDocument,x=c.input;
  const ring=result?.input??{ri:x.od/2-x.wall,ro:x.od/2,pi:x.pi,po:x.po,patch_deg:x.patch,P:x.load,pressure:x.pi};
  const kind=result?.kind??(x.loadType==='platen'?'pu-platen':'cl-pressure');
  if(result?.data.shape){
    const field=el(model,'div');let mode='mesh';
    const controls=el(model,'div');model.prepend(controls);
    const draw=()=>{const {root,note}=plotField(doc,result.data.shape,mode);field.replaceChildren(root);el(field,'p',note);};
    choice(controls,'Field view',[['mesh','Solver mesh'],['displacement','Deformed shape'],['stress','von Mises stress']],mode,v=>{mode=v;draw();});draw();
  }else model.append(diagram(doc,kind,ring));
  if(!result){el(host,'p','No result yet. Complete the required setup and run analysis.');return;}
  if(stale)el(host,'p','Out of date: showing the previous run using its original inputs. Run again before exporting.');
  numbers(host,result);
  const d=result.data.diagnostics;
  el(host,'p','Elements: '+fmt(d.elements)+' · solver residual: '+fmt(d.residual));
  radial(host,result.data);
  if(kind==='pu-platen')el(host,'p','Conditional 2D elastic research model. The current adapter reports diameter changes, not a stress field or a saddle capacity.');
}
