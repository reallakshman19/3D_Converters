// Read the verified PSI116 structure without changing the source or its namespace.
import { parsePsi116Structure } from '../../vendor/UxmlPsi116SchemaMapper.js';

const NS = new Set(['http://aveva.com/pipeStress116.xsd', 'http://aveva.com/pipestress116.xsd']);
export const local = n => String(n?.name || '').split(':').at(-1);
export const children = (n, name) => (n?.children || []).filter(x => local(x) === name);
export const value = (n, name) => children(n, name)[0]?.text.trim() || '';
export function number(s) {
  return /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(s) && Number.isFinite(Number(s)) ? Number(s) : null;
}
export const num = (n, name) => number(value(n, name));
export const distance = (a, b) => Math.hypot(...a.map((v,i) => v-b[i]));
export const same = (a,b) => distance(a,b) <= 1e-6;
export const point = a => ({x:a[0], y:a[1], z:a[2]});
const aliases = { BEND:'ELBO', ELBOW:'ELBO', REDUCER:'REDU', SUPPORT:'ATTA', ANCI:'ATTA', WELDOLET:'OLET', SOCKOLET:'OLET' };
const typeOf = n => value(n,'ComponentType').toUpperCase();
const factors = { mm:1, cm:10, m:1000, in:25.4, inch:25.4, ft:304.8 };
function unit(n, name, accepted) {
  const raw = value(n,name).toLowerCase();
  if (!Object.hasOwn(accepted, raw)) throw Error('PSI116_UNIT_UNSUPPORTED: '+name+' '+(raw || '(missing)'));
  return accepted[raw];
}
function readUnits(n) {
  return {
    distance:unit(n,'DistanceUnits',factors), bore:unit(n,'BoreUnits',factors),
    wall:unit(n,'WallThicknessUnits',factors), pressure:unit(n,'PressureUnits',{pascal:.001,pa:.001,kpa:1,mpa:1000,bar:100}),
    temperature:unit(n,'TemperatureUnits',{degc:1,c:1}), weight:unit(n,'WeightUnits',{kg:1}),
    force:unit(n,'ForceUnits',{newton:1,n:1}), density:unit(n,'FluidDensityUnits',{'kg/m3':1}),
  };
}
function row(node, i, j, units, xml) {
  const nodeNumber = num(node,'NodeNumber');
  if(value(node,'NodeNumber')&&!Number.isSafeInteger(nodeNumber))throw Error('PSI116_INVALID_NODE_NUMBER: branch '+i+' record '+j);
  const coords = value(node,'Position').split(/\s+/).map(number);
  const p = coords.length === 3 && coords.every(v=>v!==null) ? coords.map(v=>v*units.distance) : null;
  const type = typeOf(node);
  return {key:'B'+i+':N'+(nodeNumber??'none')+':S'+j, branch:i, index:j, nodeNumber,
    type:aliases[type] || type, endpoint:num(node,'Endpoint'), ref:value(node,'ComponentRefNo'),
    connection:value(node,'ConnectionType').toUpperCase(), p, node, rawXml:xml.slice(node.start,node.end),
    name:value(node,'NodeName'), restraints:children(node,'Restraint')};
}
function countNamed(n,name){return (local(n)===name?1:0)+(n.children||[]).reduce((total,c)=>total+countNamed(c,name),0);}
export function readSource(xml, missingLengthUnit) {
  const root=parsePsi116Structure(xml), prefix=root.name.includes(':')?root.name.split(':')[0]:null;
  const ns=root.attributes[prefix?'xmlns:'+prefix:'xmlns'];
  const fragment=!prefix && !ns && children(root,'Branch').length>0 && !children(root,'Pipe').length;
  if(local(root)!=='PipeStressExport'||(!NS.has(ns)&&!(fragment&&missingLengthUnit)))
    throw Error('PSI116_VERIFIED_NAMESPACE_REQUIRED: choose PipeStressExport XML, not InputXML.');
  const declarations=children(root,'Units')[0];
  const factor=Object.hasOwn(factors,missingLengthUnit)?factors[missingLengthUnit]:null;
  const units=!declarations&&factor?{distance:factor,bore:factor,wall:factor,assumed:missingLengthUnit}:readUnits(declarations);
  const records=fragment?children(root,'Branch'):children(root,'Pipe').flatMap(p=>children(p,'Branch'));
  const branches=records.map((node,i)=>({
    index:i, name:value(node,'Branchname'), node, rows:children(node,'Node').map((n,j)=>row(n,i,j,units,xml))
  }));
  if(!branches.length)throw Error('PSI116_NO_BRANCHES');
  if(countNamed(root,'Branch')!==branches.length||countNamed(root,'Node')!==branches.reduce((n,b)=>n+b.rows.length,0))
    throw Error('PSI116_UNSUPPORTED_BRANCH_STRUCTURE: not every source node belongs to a direct Pipe/Branch.');
  if(fragment&&!branches.every(b=>b.rows.length&&b.rows.every(r=>r.p&&r.type&&r.endpoint!==null)))
    throw Error('Unrecognized branch fragment');
  return {root,units,branches,fragment};
}
export function processAttrs(branch,row,units) {
  const attrs = {'PSI116-MATERIAL-NUMBER':value(row.node,'MaterialNumber')||value(branch.node,'MaterialNumber'),SOURCE:'xml-to-uxml'};
  if(units.assumed)return attrs;
  const material=value(row.node,'MaterialName')||value(branch.node,'MaterialName');
  if(material)attrs.MATERIAL=material;
  for(const [field,key,factor] of [['CorrosionAllowance','CORROSION-ALLOWANCE',units.wall],['InsulationThickness','INSULATION-THICKNESS',units.wall],['FluidDensity','FLUID-DENSITY-KG-M3',1],['InsulationDensity','INSULATION-DENSITY-KG-M3',1]]) {
    const n=num(row.node,field)??num(branch.node,field);
    if(n!==null)attrs[key]=n*factor;
  }
  for(const [field,key,factor] of [['Temperature','TEMPERATURE',1],['Pressure','PRESSURE',units.pressure]]) {
    for(let i=1;i<=9;i++){
      const v=num(children(row.node,field)[0],field+i)??num(children(branch.node,field)[0],field+i);
      if(v!==null && !(field==='Temperature'&&v===-100000))attrs[key+'-'+i]=v*factor;
    }
  }
  return attrs;
}
export function section(row,units) {
  const od=num(row.node,'OutsideDiameter'), wall=num(row.node,'WallThickness');
  return {odMm:od===null?null:od*units.bore,wallThicknessMm:wall===null?null:wall*units.wall};
}
