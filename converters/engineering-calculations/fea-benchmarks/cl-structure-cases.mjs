// Parameters are the existing controlled CL-A1 R19 fixture families, not field geometry.
const source='../supports/cl-a1/index.html';
const ref=(key,title,unit,value=null)=>({key,title,unit,value});
const common=(id,title,input,scope,basis)=>({id,title,input,scope,source,evidence:basis});
function rootRefs(fx,fy,m){
  return [ref('rx','Root reaction X','N',-fx),ref('ry','Root reaction Y','N',-fy),ref('mz','Root reaction moment Z','N·mm',-m)];
}
function local(i,title,parameters){
  const c={length:100,depth:10,width:65,E:210000,nu:.3,mode:'stress',Fx:0,Fy:1000,M:0,nx:80,ny:12,...parameters};
  const {Fx,Fy,M,length:L,width:b,depth:h,E}=c;
  const I=b*h**3/12;
  return {...common('CL-LOCAL-'+i,title,c,'Fixed-root rectangular strip with signed end actions. Beam references are independent small-deflection approximations, not weld, ear-hole or assembly capacity.','Analytical equilibrium and beam comparison'),
    module:'local',solver:'cl-local',references:[
      ...rootRefs(Fx,Fy,Fy*L+M),
      ref('ux','Mean tip X · EA/L comparison','mm',Fx*L/(E*b*h)),
      ref('uy','Mean tip Y · beam comparison','mm',(Fy*L**3/3+M*L**2/2)/(E*I)),
      ref('peak','Peak integration-point von Mises','MPa'),
    ],
  };
}
function taperedTip(c){
  const n=2048,step=c.length/n;
  const q=x=>{
    const h=c.depth+(c.tipDepth-c.depth)*x/c.length,s=c.length-x;
    return (c.Fy*s+c.M)*s/(c.E*c.width*h**3/12);
  };
  let y=q(0)+q(c.length);
  for(let i=1;i<n;i++)y+=(i%2?4:2)*q(step*i);
  return y*step/3;
}
function joint(i,title,patch){
  const c={length:100,depth:30,width:12,E:210000,nu:.3,mode:'stress',Fx:0,Fy:0,M:0,mesh:8,...patch};
  const a=(c.bearingAngle??0)*Math.PI/180;
  const bearing=c.model==='hole'?Math.PI/2*c.bearingPressure*c.holeRadius*c.width:0;
  const bx=bearing*Math.cos(a),by=bearing*Math.sin(a);
  const L=c.length+(c.model==='fillet'?c.baseThickness:0);
  const moment=c.M+L*c.Fy+(c.holeX??0)*by-(c.holeY??0)*bx;
  const references=rootRefs(c.Fx+bx,c.Fy+by,moment);
  if(c.model==='hole')references.push(ref('bearingX','Prescribed bearing resultant X','N',bx),ref('bearingY','Prescribed bearing resultant Y','N',by));
  if(c.model==='gusset')references.push(ref('uy','Mean tip Y · variable-section beam','mm',taperedTip(c)));
  references.push(ref('peak','Peak integration-point von Mises','MPa'));
  return {...common('CL-JOINT-'+i,title,c,'Explicit 2D trial geometry. Hole pressure is prescribed, not pin contact; fillets are bonded, not a fracture or weld-capacity model. Beam comparisons exclude local notch effects.','Analytical load and equilibrium comparison'),
    module:'joint',solver:'cl-joint',references};
}
export function structureCases(){
  return [
    local(1,'CL-A1 · Ear strip bending',{region:'ear'}),
    local(2,'CL-A1 · Web strip bending',{region:'web',depth:15,Fy:1500}),
    local(3,'CL-A1 · Weld strip axial',{region:'weld',Fx:4000,Fy:0}),
    local(4,'CL-A1 · Signed ear bending',{region:'ear',Fy:-1000,M:-20000}),
    local(5,'CL-A1 · Web strip combined end actions',{region:'web',depth:12,Fx:2000,Fy:600,M:30000}),
    joint(1,'CL-A1 · Centered hole bearing',{model:'hole',holeRadius:5,holeX:50,holeY:0,bearingPressure:20,bearingAngle:0,bearingIntegration:'circular'}),
    joint(2,'CL-A1 · Eccentric hole bearing',{model:'hole',holeRadius:5,holeX:35,holeY:3,bearingPressure:20,bearingAngle:30,bearingIntegration:'circular'}),
    joint(3,'CL-A1 · Tapered gusset',{model:'gusset',tipDepth:15,Fy:500}),
    joint(4,'CL-A1 · Tapered gusset reversal',{model:'gusset',tipDepth:20,Fy:-500,M:-10000}),
    joint(5,'CL-A1 · Bonded fillet junction',{model:'fillet',baseDepth:70,baseThickness:12,leg:8,weldE:210000,weldNu:.3,Fy:100,M:20000}),
  ];
}
