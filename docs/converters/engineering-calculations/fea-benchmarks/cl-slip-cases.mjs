// The installation inputs are shared with the existing normal-contact fixtures.
import {installationCases} from './cl-installation-cases.mjs';
const ref=(key,title,unit,value=null)=>({key,title,unit,value});
const rotational=[0,.0002,.001,0,-.001,0];
const axial=[[0,0],[0,.02],[0,.06],[0,-.06],[0,0]];
const mixed=[[0,0],[.0002,.015],[.0006,.05],[0,.02],[-.0005,-.04],[0,0]];
function data(module,id,title,path,options={}){
  const vector=module==='combined';
  const install=installationCases().find(c=>c.id===(options.install??(options.open?'CL-NORMAL-OPEN':'CL-NORMAL-SYMMETRIC')));
  const {integration,...parameters}=install.input;
  const input={...parameters,mu:options.zero?0:.3,kt:100,capTolerance:1e-6,...(vector?{path}:{history:path})};
  return {
    id,title,module,solver:vector?'cl-combined':'cl-rotation',evidence:'Controlled friction verification',
    source:'../supports/cl-a1/index.html', installationCase:install.id,
    scope:'Controlled R19-derived fixture. The production solver independently re-solves the selected nodal installation case before prescribed service motion. The UI does not transfer a saved stress/contact state. No physical slip validation or capacity rating.',
    input,references:[
      ref('installed','Installed normal contact force','N',options.open?0:null),
      ref('accepted','Accepted signed-history increments','count',options.open?0:options.mayStop?null:path.length),
      ref('peakTorque','Peak absolute torque','N·mm',options.zero?0:null),
      ...(vector?[ref('peakAxial','Peak axial interface force magnitude','N',options.zero?0:null)]:[]),
      ref('openTraction','Largest traction on open contact','N',options.install?0:null),
      ref('capExcess','Largest positive Coulomb cap excess','N',options.open?null:0),
      ref('dissipation','Final cumulative friction work','N·mm',options.zero?0:null),
    ],
  };
}
export function slipCases(){
  return [
    data('rotation','CL-ROT-REVERSE','CL-A1 · Rotational reversal',rotational),
    data('rotation','CL-ROT-ZERO-MU','CL-A1 · Rotational reversal · friction off',rotational,{zero:true}),
    data('rotation','CL-ROT-PARTIAL','CL-A1 · Rotation with open contact points',mixed.map(x=>x[0]),{install:'CL-NORMAL-PARTIAL'}),
    data('rotation','CL-ROT-LOW-CLOSURE','CL-A1 · Low closure · incomplete rotation witness',mixed.map(x=>x[0]),{install:'CL-NORMAL-LOW-CLOSURE',mayStop:true}),
    data('rotation','CL-ROT-OPEN','CL-A1 · Rotation requested on open split',rotational,{open:true}),
    data('combined','CL-COMB-ROTATION','CL-A1 · Combined solver · rotation only',rotational.map(x=>[x,0])),
    data('combined','CL-COMB-AXIAL','CL-A1 · Combined solver · axial only',axial),
    data('combined','CL-COMB-MIXED','CL-A1 · Combined solver · mixed reversal',mixed),
    data('combined','CL-COMB-PARTIAL','CL-A1 · Mixed reversal with open contact points',mixed,{install:'CL-NORMAL-PARTIAL'}),
    data('combined','CL-COMB-OPEN','CL-A1 · Combined motion requested on open split',mixed,{open:true}),
  ];
}
