// Prefill the shared FEA inputs from the loaded R50 design, labelling every value's source.
// Drawing and historical values come through the same live-design transfer each check already uses.
// Anything R50 does not hold is either an R50 FEA trial constant (labelled as such) or left blank.
import {liveDesignTransfer} from './fea-live-design.mjs';
import {stdWall,SHOE_HEIGHT,RECTANGULAR_WEB,CONTACT_STIFFNESS} from './fea-master-sourced.mjs';
import {earGeometry,earForceNote,EAR_PLANE_NOTE} from './fea-master-ear.mjs';
import {earBoltForce,earBoltInputs,missingEarInputs,drawingBolt} from './fea-master-ear-bolt.mjs';
export const SOURCE={
 drawing:'R50 drawing',pressure:'Design tab: minimum prescribed service pressure',friction:'Design tab: interface friction',loads:'R50 workbook loads',
 limit:'R50 historical limit (S275), not a project allowable',trial:'R50 FEA trial value, not your actual value',
 ideal:'Ideal balanced cut force p × R × b',view:'Check default'
};
// Constants the R50 FEA evidence trials used (embedded report); none is a measured property.
// The R50 trials used kn = 100 N/mm³; the fill now uses the sourced CONTACT_STIFFNESS instead.
export const R50_TRIAL={
 pipeE:210000,pipeNu:.3,pipePi:0,clampE:210000,clampNu:.3,clampPo:0,profile:'uniform',pipeMode:'free-fit',
 splitGap:3,kLeft:1e5,kRight:1e5,closeLeft:1,closeRight:1,kt:100,capTolerance:1e-4,
 history:[0,.0002,.001,0,-.001,0],path:[[0,0],[.0002,.02],[.001,.1],[0,0],[-.001,-.1],[0,0]],
 localNx:80,localNy:12,jointMesh:8,mode:'stress',annNt:96,annNr:8,splitNt:48,splitNr:8,contactNt:12,contactNr:2,contactPipeNr:2
};
export const TRIAL_WALL=.10; // R50 annulus trials: wall = 10% of the outer radius
// Inputs R50 cannot supply; shown by name so they are never guessed.
export const R50_GAPS=[
 ['pipeRi','Actual pipe wall thickness (STD from ASME B36.10M where it lists the size; otherwise a trial or assumed wall)'],
 ['localLength','Free length of the ear, web or weld strip'],
 ['jointLength','Free length of the joint plate'],['tipDepth','Gusset tip depth (rectangular, from shoe drawings CL-S1/CL-S2 Rev 01)'],
 ['ear','Ear lever, thickness and root width (no R50 ear data)']
];
// Typed on the Design tab; the checks that need them stay not ready until then.
export const TYPED_GAPS=[
 ['pipePo','Service pressure on the pipe and clamp, and the cut forces from it: type the minimum prescribed service pressure on the Design tab (Loads & grip) and fill again'],
 ['mu','Friction coefficient: type it on the Design tab (Loads & grip) and fill again']
];
// Roadmap D-15: CL-S1 and CL-S2 draw these plates for NPS 6 to 24 but give no thickness, so it is typed by hand.
export const STIFFENER_GAP=['stiffener','Shoe stiffener plate thickness (not on drawings CL-S1/CL-S2 for NPS 6 to 24; this fill checks the shoe web, so to check a stiffener type its thickness in Plate thickness b)'];
const ASSUMED='Assumption';
const tryTransfer=(design,kind,options,current)=>{try{return liveDesignTransfer(design,kind,{band:0,...options},current).patch;}catch{return {};}};
const pos=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
const num=v=>typeof v==='number'&&Number.isFinite(v);
function limits(design){
 const c=design?.structuralCriterion;if(!c||!pos(c.fy)||!pos(c.gammaM0))return {};
 const weld=pos(c.fu)&&pos(c.betaW)&&pos(c.gammaM2)?c.fu/(Math.sqrt(3)*c.betaW*c.gammaM2):null;
 return {section:c.fy/c.gammaM0,weld,basis:c.basis};
}
// Ear fill (owner's choice, 22 Dec 2026): the ear root strip and the perforated-ear joint take their sizes from
// clamp drawing -0022. The ear strip takes the bolt force worked from the installation inputs typed on the Design tab;
// that force acts through the ear thickness, so the planar perforated-ear loads stay blank.
function fillEarForce(put,bolt){
 if(!bolt)return;
 put('localFx',0,'Bolt force acts across the ear strip, so no axial force');put('localFy',bolt.force.value,bolt.force.source);
 put('localM',0,'Bolt line at the strip end, so no end moment');
}
function fillEar(put,ear,lim,limitSrc){
 put('localRegion','ear',ear.thickness.source.replace(/^Ear thickness B/,'Ear root strip'));
 put('localLength',ear.lever.value,ear.lever.source);put('localDepth',ear.thickness.value,ear.thickness.source+' (bends through its thickness)');
 put('localWidth',ear.rootWidth.value,ear.rootWidth.source);put('localLimit',lim.section,limitSrc);
 put('jointModel','hole',ear.holeRadius.source.replace(/^Hole G \/ 2 = \S+/,'Perforated ear plate'));
 put('jointLength',ear.plateLength.value,ear.plateLength.source);put('jointDepth',ear.rootWidth.value,ear.rootWidth.source+' (plate width in the ear plane)');
 put('jointWidth',ear.thickness.value,ear.thickness.source);put('holeRadius',ear.holeRadius.value,ear.holeRadius.source);
 put('holeX',ear.holeX.value,ear.holeX.source);put('holeY',0,'Hole centred on the ear width, as drawn in detail 1 of drawing -0022');
 put('jointLimit',lim.section,limitSrc);
}
export function r50Master(design,{strip='web'}={}){
 const values={},sources={},put=(k,v,src)=>{if(v===null||v===undefined||(typeof v==='number'&&!Number.isFinite(v)))return;values[k]=structuredClone(v);sources[k]=src;};
 if(design?.bands?.[0]?.linkedInputs?.nps==null)return {values,sources,gaps:R50_GAPS,ok:false,message:'Choose an R50 pipe size first, so its drawing and historical data can be loaded.'};
 const ann=tryTransfer(design,'fea',{pressure:'pmin'}),split=tryTransfer(design,'fea-split',{pressure:'pmin'}),fric=tryTransfer(design,'fea-friction');
 put('pipeRo',ann.ro,SOURCE.drawing);
 const wall=pos(ann.ro)?stdWall(2*ann.ro):null;
 if(pos(ann.ri))put('pipeRi',ann.ri,SOURCE.drawing);else if(wall)put('pipeRi',ann.ro-wall.wall,wall.source);else if(pos(ann.ro))put('pipeRi',ann.ro*(1-TRIAL_WALL),SOURCE.trial+' (wall 10% of Rₒ)');
 put('pipePo',ann.po,SOURCE.pressure);put('clampPi',split.pi,SOURCE.pressure);
 put('clampRi',split.ri,SOURCE.drawing+' (clamp ID / 2)');put('clampRo',split.ro,SOURCE.drawing+' (clamp ID / 2 + band thickness)');put('width',split.width,SOURCE.drawing);
 put('fLeft',split.fLeft,SOURCE.ideal);put('fRight',split.fRight,SOURCE.ideal);
 for(const [k,mk] of [['E','pipeE'],['nu','pipeNu'],['pi','pipePi']])if(num(ann[k]))put(mk,ann[k],SOURCE.drawing);
 if(num(split.E))put('clampE',split.E,SOURCE.drawing);if(num(split.nu))put('clampNu',split.nu,SOURCE.drawing);
 put('mu',fric.mu,SOURCE.friction);
 const web=tryTransfer(design,'fea-local',{plate:0,axes:'XY'},{region:'web'}),lim=limits(design),limitSrc=lim.basis==='project'?'Your project stress criteria':SOURCE.limit;
 const ear=strip==='ear'?earGeometry(design.bands[0].linkedInputs.nps):null;
 if(strip==='ear'&&!ear)return {values:{},sources:{},gaps:R50_GAPS,ok:false,message:'Drawing -0022 has no ear row for NPS '+design.bands[0].linkedInputs.nps+'.'};
 const typed=ear?earBoltInputs(design.bands[0]):null,bolt=ear?earBoltForce(design.bands[0].linkedInputs.nps,2*ear.holeRadius.value,typed):null;
 if(ear){fillEar(put,ear,lim,limitSrc);fillEarForce(put,bolt);}
 else if(pos(web.depth)){
  put('localRegion','web',SOURCE.drawing+' (shoe web; no R50 ear data)');put('localDepth',web.depth,SOURCE.drawing+' (shoe plate width)');put('localWidth',web.width,SOURCE.drawing+' (shoe plate thickness)');
  for(const k of ['Fx','Fy','M'])put('local'+k,web[k],SOURCE.loads+' (whole assembly at the strip end)');
  put('localLimit',lim.section,limitSrc);
  put('jointModel','gusset',SOURCE.drawing+' (shoe web as gusset)');put('jointDepth',web.depth,SOURCE.drawing+' (shoe plate width)');put('jointWidth',web.width,SOURCE.drawing+' (shoe plate thickness)');
  for(const k of ['Fx','Fy','M'])put('joint'+k,web[k],SOURCE.loads+' (whole assembly at the plate end)');
  put('jointLimit',lim.section,limitSrc);
  put('localLength',SHOE_HEIGHT.value,SHOE_HEIGHT.source);put('jointLength',SHOE_HEIGHT.value,SHOE_HEIGHT.source);put('tipDepth',web.depth,RECTANGULAR_WEB);
 }
 put('integration','segment',SOURCE.view);put('kn',CONTACT_STIFFNESS.value,CONTACT_STIFFNESS.source);
 for(const [k,v] of Object.entries(R50_TRIAL))if(!(k in values))put(k,v,SOURCE.trial);
 const gaps=R50_GAPS.filter(([k])=>(k==='ear'&&!ear)||(k!=='ear'&&(!(k in values)||sources[k].startsWith(SOURCE.trial)||sources[k].startsWith(ASSUMED)))).filter(([k])=>!(ear&&k==='tipDepth'));
 const nps=design.bands[0].linkedInputs.nps;if(!ear&&nps>=6&&nps<=24)gaps.push(STIFFENER_GAP);
 gaps.push(...TYPED_GAPS.filter(([k])=>!(k in values)));
 if(ear&&!bolt)gaps.push(['earForce',earForceNote(drawingBolt(nps)?missingEarInputs(typed):[])]);
 if(ear)gaps.push(['earPlane',EAR_PLANE_NOTE]);
 if(bolt)gaps.push(...bolt.notes);
 const earText=ear?', with the ear sizes from drawing -0022'+(bolt?' and the bolt force on one ear from your installation inputs':''):'';
 return {values,sources,gaps,ok:true,message:'Filled from R50 for NPS '+design.bands[0].linkedInputs.nps+earText+'. Values marked as an R50 FEA trial are not your actual values.'};
}
