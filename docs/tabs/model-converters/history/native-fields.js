// Native element field coordinates are from cii-reader.js (9 reals rows, 6 fields/row).
// CII zero means not set; an explicit zero edit requires a separate unset policy.
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v!==0;
const field=(l,k)=>l.slice(2+13*k,15+13*k);
export function processEdits(before,after){
  const edits=[];
  for(const prefix of ['TEMPERATURE','PRESSURE'])for(let i=1;i<=9;i++){
    const key=prefix+'-'+i,old=before?.[key],value=after?.[key];
    if(old===value)continue;
    if(!valid(value)||(old!==undefined&&!valid(old)))return null;
    edits.push({key,before:old??null,value});
  }
  return edits;
}
function processLocation(index,element,key){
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
  return values;
}
export function processField(index,element,edit){
  if(!valid(edit.value))throw Error('Unverified process field edit');
  const at=processLocation(index,element,edit.key);
  if(!at)throw Error('Unsupported native process units');
  if(at.canonical!==(edit.before??0))throw Error('Native process baseline mismatch '+edit.key);
  return {line:at.line,col:at.col,value:+(edit.value/at.factor).toPrecision(15)};
}
