// Native element field coordinates are from cii-reader.js (9 reals rows, 6 fields/row).
// CII zero means not set; an explicit zero edit requires a separate unset policy.
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v!==0;
const field=(l,k)=>l.slice(2+13*k,15+13*k);
const scalar=Object.freeze({
  'INSULATION-THICKNESS':{p:7,unit:21,english:25.4,basis:'length'},
  'CORROSION-ALLOWANCE':{p:8,unit:21,english:25.4,basis:'length'},
  'INSULATION-DENSITY-KG-M3':{p:30,unit:11,english:27679.9,basis:'density'},
  'FLUID-DENSITY-KG-M3':{p:31,unit:12,english:27679.9,basis:'density'},
});
const lengthUnits={MM:1,CM:10,M:1000,IN:25.4,FT:304.8};
const densityUnits={'KG/CU.CM':1e6,'KG/CU.M':1,'LB/CU.IN':27679.9,'LB/CU.FT':16.0185};
const unitKey=label=>String(label||'').toUpperCase().replace(/\s+/g,'').replace(/\.\//g,'/').replace(/\.+$/,'').replace(/^KG\.(?=CU)/,'KG/');
const validScalar=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const rigidForceKey='CII-RIGID-WEIGHT-N',rigidMassKey='WEIGHT',massKg=newtons=>Math.round(newtons/9.80665*1e6)/1e6;
export const isPipeProperty=key=>Object.hasOwn(scalar,key);
function rigidWeightLocation(index,e){
  const pointer=e?.pointers?.RIGID;
  if(!pointer||index.owners['RIGID/'+pointer]?.length!==1||index.owners['RIGID/'+pointer][0]!==e.record)return null;
  const {lines}=index,u=lines.findIndex(l=>l.trim()==='#$ UNITS')+1,r=lines.findIndex(l=>l.trim()==='#$ RIGID')+1;
  if(!u||!r||pointer>index.control.RIGID)return null;
  const end=lines.findIndex((l,i)=>i>=r&&l.trim().startsWith('#$ '));
  if(end-r!==index.control.RIGID)return null;
  const factor=({N:1,KN:1000,LB:4.44822})[unitKey(lines[u+7])];
  const nativeFactor=Number(field(lines[u],1));
  if(!factor||!Number.isFinite(nativeFactor)||Math.abs(nativeFactor*factor/4.44822-1)>.005)return null;
  const line=r+pointer-1,row=lines[line],raw=Number(field(row,0)),type=Number(field(row,1));
  if(row.length<28||!Number.isFinite(raw)||raw<0||!Number.isInteger(type))return null;
  return {line,col:0,factor,canonical:+(raw*factor).toPrecision(15)};
}
// The source's engineering reader independently maps these four CEL element real slots.
// Keep edits of fitting carriers outside this scope; no auxiliary record is written.
export function scalarPipeEligible(e){
  return e?.type==='PIPE'&&!['BEND','RIGID','EXPJT','OFFSETS','SIF&TEES','REDUCERS','FLANGES','EQUIPMNT'].some(k=>e.pointers?.[k]);
}
export function nativeFieldSlot(key){
  if(Object.hasOwn(scalar,key))return scalar[key].p;
  const m=/^(TEMPERATURE|PRESSURE)-([1-9])$/.exec(key);
  if(!m)throw Error('Unverified process field');
  return (m[1]==='TEMPERATURE'?9:18)+Number(m[2])-1;
}
function nativeScalarFactor(index,spec){
  const {lines}=index,u=lines.findIndex(l=>l.trim()==='#$ UNITS')+1;
  if(!u)throw Error('Missing native unit table');
  const label=unitKey(lines[u+6+spec.unit]);
  const factor=(spec.basis==='length'?lengthUnits:densityUnits)[label];
  const raw=Number(field(lines[u+Math.floor(spec.unit/6)],spec.unit%6));
  if(!factor||!Number.isFinite(raw)||Math.abs(raw*factor/spec.english-1)>.005)return null;
  return factor;
}
function scalarLocation(index,element,key){
  const spec=scalar[key], factor=nativeScalarFactor(index,spec);
  if(!factor)return null;
  const line=element.line+Math.floor(spec.p/6),col=spec.p%6,raw=Number(field(index.lines[line],col));
  if(!Number.isFinite(raw)||raw<0)return null; // preserve opaque/sentinel source unchanged; editing is held
  return {line,col,factor,canonical:+(raw*factor).toPrecision(15)};
}
export function nativeWallAndAllowance(index,e){
  const ca=scalarLocation(index,e,'CORROSION-ALLOWANCE');
  if(!ca)return null;
  const wall=Number(field(index.lines[e.line+1],0))*ca.factor;
  return {wall:+wall.toPrecision(15),allowance:ca.canonical};
}
export function processEdits(before,after){
  const edits=[];
  for(const prefix of ['TEMPERATURE','PRESSURE'])for(let i=1;i<=9;i++){
    const key=prefix+'-'+i,old=before?.[key],value=after?.[key];
    if(old===value)continue;
    if(!valid(value)||(old!==undefined&&!valid(old)))return null;
    edits.push({key,before:old??null,value});
  }
  for(const key of Object.keys(scalar)){
    const old=before?.[key],value=after?.[key];
    if(old===value)continue;
    // Native physical zero is explicit (uninsulated / zero corrosion or density).
    // Missing and negative values are not a numeric edit.
    if(!validScalar(old)||!validScalar(value))return null;
    edits.push({key,before:old,value});
  }
  const beforeN=before?.[rigidForceKey],afterN=after?.[rigidForceKey],beforeKg=before?.[rigidMassKey],afterKg=after?.[rigidMassKey];
  if(beforeN!==afterN||beforeKg!==afterKg){
    // Native force and displayed mass are a coupled authority pair. Do not
    // silently infer one from an independently edited or omitted other lane.
    if(![beforeN,afterN,beforeKg,afterKg].every(validScalar)||beforeN===afterN||
      massKg(beforeN)!==beforeKg||massKg(afterN)!==afterKg)return null;
    edits.push({key:rigidForceKey,before:beforeN,value:afterN});
    if(beforeKg!==afterKg)edits.push({key:rigidMassKey,before:beforeKg,value:afterKg});
  }
  return edits;
}
function processLocation(index,element,key){
  if(Object.hasOwn(scalar,key))return scalarLocation(index,element,key);
  if(key===rigidForceKey||key===rigidMassKey)return rigidWeightLocation(index,element);
  const m=/^(TEMPERATURE|PRESSURE)-([1-9])$/.exec(key);
  if(!m)throw Error('Unverified process field');
  const {lines}=index,u=lines.findIndex(l=>l.trim()==='#$ UNITS')+1;
  const label=i=>lines[u+6+i]?.replace(/[.\s]/g,'').toUpperCase();
  if(!u)throw Error('Missing native unit table');
  const temp=m[1]==='TEMPERATURE';
  // Only Celsius is writable; zero in the native file is a distinguished unset marker.
  const factor=temp?(label(6)==='C'&&label(7)==='C'?1:null):
    ({KPA:1,MPA:1000,BAR:100,BARS:100,PA:.001,PSI:6.89476,'LB/SQIN':6.89476,'KG/SQCM':98.0665})[label(8)];
  if(!factor)return null;
  const p=(temp?9:18)+Number(m[2])-1,line=element.line+Math.floor(p/6),col=p%6;
  const native=Number(field(lines[line],col));
  if(!Number.isFinite(native))throw Error('Unreadable native process value '+key);
  return {line,col,factor,canonical:+(native*factor).toPrecision(15)};
}
export function nativeProcessValues(index,element){
  const values={};
  for(const prefix of ['TEMPERATURE','PRESSURE'])for(let i=1;i<=9;i++){
    const key=prefix+'-'+i,at=processLocation(index,element,key);
    if(at)values[key]=at.canonical===0?null:at.canonical;
  }
  for(const key of Object.keys(scalar)){
    const at=scalarLocation(index,element,key);
    if(at)values[key]=at.canonical;
  }
  const rigid=rigidWeightLocation(index,element);
  if(rigid){values[rigidForceKey]=rigid.canonical;values[rigidMassKey]=massKg(rigid.canonical);}
  return values;
}
export function nativeProcessCoordinate(index,element,key){
  // The kg entry is an alias of the force field, never an additional byte owner.
  if(key===rigidMassKey)return null;
  const at=processLocation(index,element,key);
  if(!at)throw Error('Unverified native field coordinate');
  return {line:at.line,col:at.col};
}
export function processField(index,element,edit){
  if(edit.key===rigidMassKey)return null; // pair validation is in processEdits; readback checks both.
  if(edit.key===rigidForceKey){
    if(!rigidWeightLocation(index,element)||!validScalar(edit.before)||!validScalar(edit.value))throw Error('Unverified unique native RIGID weight owner');
  }else if(Object.hasOwn(scalar,edit.key)){
    if(!scalarPipeEligible(element)||!validScalar(edit.before)||!validScalar(edit.value))throw Error('Unverified native pipe property edit');
    if(edit.key==='CORROSION-ALLOWANCE'){
      const basis=nativeWallAndAllowance(index,element);
      if(!basis||!Number.isFinite(basis.wall)||basis.wall<=0||edit.value>=basis.wall)throw Error('Corrosion allowance must be less than native wall');
    }
  }else if(!valid(edit.value))throw Error('Unverified process field edit');
  const at=processLocation(index,element,edit.key);
  if(!at)throw Error('Unsupported native process units');
  if(at.canonical!==(edit.before??0))throw Error('Native process baseline mismatch '+edit.key);
  return {line:at.line,col:at.col,value:+(edit.value/at.factor).toPrecision(15)};
}
