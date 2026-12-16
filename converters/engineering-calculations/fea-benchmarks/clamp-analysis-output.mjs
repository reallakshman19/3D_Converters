import {el} from './ring-input-view.mjs';
import {installationFigure} from './installation-figure.mjs';
import {fmt} from './dimension-canvas.mjs';

const splitLabels={left:['Left cut-face force','N'],right:['Right cut-face force','N'],fy:['Upper-half guide Y reaction','N'],moment:['Upper-half guide Z moment','N·mm']};
const contactLabels={normal:['Integrated normal force','N'],left:['Left bolt spring force','N'],right:['Right bolt spring force','N'],leftRight:['Left minus right spring force','N'],openForce:['Largest force at open contact','N'],penetration:['Maximum penalty penetration','mm']};
function rows(host,results,labels){
  const table=el(host,'table');const header=el(el(table,'thead'),'tr');
  for(const name of ['Quantity','Calculated','Unit'])el(header,'th',name).scope='col';
  const body=el(table,'tbody');
  for(const [key,[label,unit]] of Object.entries(labels)){
    const value=results[key];if(!Number.isFinite(value))continue;
    const tr=el(body,'tr');for(const v of [label,fmt(value),unit])el(tr,'td',v);
  }
}
export function renderClampOutput(host,result,stale){
  host.replaceChildren();
  if(!result){el(host,'p','No result yet. Enter the required inputs and run this case.');return;}
  const {kind,input,data}=result;
  if(stale)el(host,'p','Out of date: results use the previous run’s inputs.').className='ring-stale';
  if(data.warning)el(host,'p','Unresolved · diagnostics only: '+data.warning).className='ring-stale';
  if(data.mesh)host.append(installationFigure(host.ownerDocument,input,data));
  rows(host,data.values,kind==='cl-normal'?contactLabels:splitLabels);
  if(data.independentPipe){
    el(host,'h4','Independent pipe pressure trial');
    rows(host,data.independentPipe,{inner:['Inner radial displacement','mm'],outer:['Outer radial displacement','mm'],peak:['Peak integration-point von Mises','MPa']});
    for(const message of data.independentPipe.warnings)el(host,'p',message);
  }
  el(host,'p',data.diagnostics.scope);
  const details=el(host,'details');el(details,'summary','Solver diagnostics');
  const body=el(details,'pre',JSON.stringify(data.diagnostics,null,2));body.className='clamp-diagnostics';
}
