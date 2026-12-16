// Controlled CL-A1 benchmark inputs, never adopted as design defaults.
const modulePath='../supports/cl-a1/index.html';
const inheritedTrial={ri:84.3,ro:96.3,width:65,E:210000,nu:.3,pipeRi:78,pipeRo:84.15,pipeE:200000,pipeNu:.3,pipePi:0,splitGap:3,kn:100,kLeft:100000,kRight:100000,closeLeft:1,closeRight:1,nt:12,nr:2,pipeNr:2,mode:'stress',integration:'nodal'};
const ref=(key,title,unit,value=null)=>({key,title,unit,value});
function split(id,title,factors){
  const ri=inheritedTrial.ri,ro=inheritedTrial.ro,width=inheritedTrial.width,pi=3;
  const force=pi*ri*width,[fLeft,fRight]=factors.map(v=>v*force);
  return {id,title,module:'split',solver:'cl-split',source:modulePath,evidence:'Analytical equilibrium verification',
    scope:'Controlled prescribed pressure and cut-face tractions; no installed contact or bolt compatibility. Upper-half reactions use +Y upward and +Mz counterclockwise.',
    input:{ri,ro,width,E:210000,nu:.3,pi,po:0,fRight,fLeft,nt:48,nr:8,mode:'stress',profile:'uniform',pipeMode:'free-fit'},
    references:[
      ref('left','Applied left cut-face force','N',fLeft),
      ref('right','Applied right cut-face force','N',fRight),
      ref('fy','Upper-half guide resultant Y','N', fLeft+fRight-2*pi*ri*width),
      ref('moment','Upper-half guide moment Z','N·mm',(fRight-fLeft)*(ri+ro)/2),
    ],
  };
}
function normal(id,title,patch={},checks={}){
  return {id,title,module:'normal',solver:'cl-normal',source:modulePath,evidence:'Controlled contact verification',
    scope:'Guided 2D frictionless installation from CL-A1’s public R19 trial inputs. Closure is prescribed; bolt reactions are calculated. No measured preload, field rating or slip validation.',
    input:{...inheritedTrial,...patch},
    references:[
      ref('normal','Integrated normal contact force','N',checks.open?0:null),
      ref('left','Left spring force','N',checks.open?0:null),
      ref('right','Right spring force','N',checks.open?0:null),
      ref('leftRight','Left minus right spring force','N',checks.symmetric||checks.open?0:null),
      ref('openForce','Largest force at an open contact point','N',0),
      ref('penetration','Maximum penalty penetration','mm',checks.open?0:null),
    ],
  };
}
export function installationCases(){
  return [
    split('CL-SPLIT-BALANCED','CL-A1 · Symmetric prescribed cut loads',[1,1]),
    split('CL-SPLIT-UNEQUAL','CL-A1 · Unequal prescribed cut loads',[.7,1.1]),
    normal('CL-NORMAL-SYMMETRIC','CL-A1 · Symmetric closure',{}, {symmetric:true}),
    normal('CL-NORMAL-UNEQUAL','CL-A1 · Unequal closure',{closeLeft:1.1,closeRight:.9}),
    normal('CL-NORMAL-OPEN','CL-A1 · Unloaded open split',{closeLeft:0,closeRight:0},{open:true}),
    normal('CL-NORMAL-PARTIAL','CL-A1 · Partial closure for slip replay',{closeLeft:.5,closeRight:.5},{symmetric:true}),
    normal('CL-NORMAL-LOW-CLOSURE','CL-A1 · Low closure for slip replay',{closeLeft:.25,closeRight:.25},{symmetric:true}),
    normal('CL-NORMAL-SEGMENT','CL-A1 · Symmetric closure · segment integration',{integration:'segment'},{symmetric:true}),
  ];
}
