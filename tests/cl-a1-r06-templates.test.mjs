import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {templatePlates,boundaryWelds,previewTemplate,refreshTemplate,removePlate,clearPlate} from '../converters/engineering-calculations/supports/cl-a1/structural-template.mjs';
import {captureInstallation,applyInstallationProfile,parseInstallationProfile} from '../converters/engineering-calculations/supports/cl-a1/installation-profiles.mjs';
import {normalizeSource} from '../converters/engineering-calculations/supports/cl-a1/source-authority.mjs';
import {changeSelection,refreshLinkedBand} from '../converters/engineering-calculations/supports/cl-a1/linked-inputs.mjs';
import {calculate,weldGroup} from '../converters/engineering-calculations/supports/cl-a1/mechanics.mjs';
import {replayEmpiricalSource} from '../converters/engineering-calculations/supports/cl-a1/empirical-source-replay.mjs';
const db=normalizeSource(JSON.parse(fs.readFileSync(process.env.CL_A1_EMP03_SOURCE,'utf8'))),before=JSON.stringify(db);let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},near=(a,b)=>{assert.ok(Math.abs(a-b)<1e-8*Math.max(1,Math.abs(b)),`${a} != ${b}`);n++};
const base={schema:'CL-A1.R02',serviceModel:'empirical',bands:[],source:{},loads:{Fx:0,Fy:0,Fz:-12000,Mx:0,My:0,Mz:0},offset:[0,0,0],section:{},welds:[]};
test('24 independent section and weld geometry cases and signed solver comparisons',()=>{
 for(const type of ['rectangle','twin','i','box'])for(let j=0;j<6;j++){
 const w=100+20*j+(j%2?.3:0),d=60+10*j+(j%2?.7:0),web=6+j+(j%2?.3:0),flange=8+j+(j%2?.8:0),x=13-j+(j%2?.3:0),y=-17+j+(j%2?.7:0),t={type,x,y,width:w,depth:d,web,flange,composite:true,weldMode:'all',throat:4,weldZ:20};
 const q=previewTemplate(t),p=q.properties;let A,Ix,Iy,L,X;
 if(type==='rectangle'){A=w*d;Ix=w*d**3/12;Iy=d*w**3/12;L=2*(w+d);X=2*w;}
 if(type==='twin'){A=2*w*web;Ix=2*(w*web**3/12+w*web*((d-web)/2)**2);Iy=2*web*w**3/12;L=4*(w+web);X=4*w;}
 if(type==='i'){A=2*flange*d+(w-2*flange)*web;Ix=(2*flange*d**3+(w-2*flange)*web**3)/12;Iy=2*(d*flange**3/12+d*flange*((w-flange)/2)**2)+web*(w-2*flange)**3/12;L=2*w+4*d-2*web;X=2*w;}
 if(type==='box'){A=w*d-(w-2*flange)*(d-2*web);Ix=(w*d**3-(w-2*flange)*(d-2*web)**3)/12;Iy=(d*w**3-(d-2*web)*(w-2*flange)**3)/12;L=2*(w+d)+2*(w-2*flange+d-2*web);X=2*w+2*(w-2*flange);}
 near(p.A,A);near(p.Ix,Ix);near(p.Iy,Iy);near(p.Ixy,0);near(p.cx,x);near(p.cy,y);near(q.welds.reduce((v,r)=>v+Math.hypot(r.x2-r.x1,r.y2-r.y1),0),L);near(boundaryWelds(q.plates,'x',4).reduce((v,r)=>v+r.x2-r.x1,0),X);
 const state={...structuredClone(base),shoeTemplate:t,empiricalPlate:{z:20,allow:200,plates:[]},weldAllow:140};refreshTemplate(state,{apply:true,applyWeld:true});state.offset=[x,y,20];const r=calculate(state);near(r.empiricalDesign.plate.peak,12000/A);near(r.weld.A,4*L);near(r.weld.maximum,12000/(4*L));const reverse=calculate({...state,loads:{...state.loads,Fz:12000}});near(reverse.empiricalDesign.plate.peak,r.empiricalDesign.plate.peak);near(reverse.weld.maximum,r.weld.maximum);eq(JSON.parse(JSON.stringify(state)),state);
 }
 const decimal=previewTemplate({type:'box',x:1.3,y:5.7,width:101.3,depth:60.7,web:6.3,flange:7.8,weldMode:'all',throat:3.5});near(decimal.welds.reduce((v,r)=>v+Math.hypot(r.x2-r.x1,r.y2-r.y1),0),591.6);eq(decimal.welds.length,8);
 const t={type:'twin',x:0,y:0,width:100,depth:60,web:8};assert.throws(()=>templatePlates(t),/fully connected/);assert.throws(()=>boundaryWelds(templatePlates({...t,composite:true}),'all',0),/throat/);
 const s={...structuredClone(base),shoeTemplate:{...t,composite:true,weldMode:'all',weldZ:0,throat:4},empiricalStability:{local:[{plate:1},{plate:2}]}};refreshTemplate(s,{apply:true,applyWeld:true});s.empiricalStability.local=[{plate:1},{plate:2}];s.shoeTemplate.width=120;refreshTemplate(s);eq(s.empiricalStability.local.map(r=>r.plate),[1,2]);s.shoeTemplate.type='rectangle';refreshTemplate(s);eq(s.empiricalStability.local.map(r=>r.plate),[null,null]);s.empiricalPlate.plates[0].width=77;refreshTemplate(s);eq(s.shoeTemplate.linked,false);eq(s.empiricalPlate.plates[0].width,77);eq(s.shoeTemplate.weldLinked,false);
 refreshTemplate(s,{apply:true,applyWeld:true});s.welds[0].throat=7;refreshTemplate(s);eq(s.shoeTemplate.weldLinked,false);eq(s.welds[0].throat,7);s.shoeTemplate.width=null;refreshTemplate(s);eq(s.empiricalPlate.plates,[]);eq(s.welds[0].throat,7);
 const m={empiricalPlate:{plates:[{},{},{}]},empiricalStability:{local:[{plate:1},{plate:2},{plate:3}]}};removePlate(m,1);eq(m.empiricalStability.local.map(r=>r.plate),[1,null,2]);clearPlate(m);eq(m.empiricalStability.local.map(r=>r.plate),[null,null,null]);
 console.log('section assertions',n);
});
test('12 reusable profiles, exact trial/measurement isolation and 43 source replays',()=>{
 for(const d of db.drawing.slice(0,12)){
 const b={geometry:{},empirical:{groups:[{},{}]},actualFit:{},installation:{mode:'closure'},splits:[[],[]]};changeSelection(b,db,'nps',d.nps);changeSelection(b,db,'series','metallic-b36');changeSelection(b,db,'installTrial',true);for(const [i,q] of b.empirical.groups.entries()){q.K=.18+i*.01;q.pitch=1.5;q.areaMode='metric';q.actualTorque=30+i;q.actualForce=123+i;q.allow=200+i;}
 const profile=captureInstallation(b,'Profile '+d.nps);eq(profile.groups.every(g=>!Object.hasOwn(g,'actualTorque')&&!Object.hasOwn(g,'actualForce')),true);const dest=structuredClone(b);dest.empirical.groups[0].actualTorque=99;dest.empirical.groups[1].actualForce=888;applyInstallationProfile(dest,parseInstallationProfile(JSON.parse(JSON.stringify(profile))),db);eq(dest.empirical.groups[0].actualTorque,99);eq(dest.empirical.groups[1].actualForce,888);eq(dest.empirical.groups.map(g=>g.K),profile.groups.map(g=>g.K));eq(dest.empirical.groups.map(g=>g.count),profile.groups.map(g=>g.count));near(dest.empirical.groups[0].area,Math.PI/4*(profile.groups[0].d-.9382*1.5)**2);refreshLinkedBand(dest,db);eq(dest.empirical.groups[0].K,.18);eq(dest.linkedInputs.installTrial,false);eq(dest.linkedInputs.appliedInstallationProfile.name,profile.name);
 }
 const b={geometry:{},installation:{mode:'closure'},splits:[[],[]],actualFit:{},empirical:{groups:[{},{}]}};changeSelection(b,db,'nps',8);changeSelection(b,db,'series','metallic-b36');b.empirical.groups[0].areaMode='metric';b.empirical.groups[0].pitch=1.75;b.empirical.groups[0].area=88;b.linkedInputs.manual['empirical.groups.0.area']=true;const p=captureInstallation(b,'Manual area');eq(p.groups[0].areaMode,'manual');applyInstallationProfile(b,p,db);eq(b.empirical.groups[0].area,88);
 assert.throws(()=>parseInstallationProfile({schema:'CL-A1.installation-profile.v1',name:'bad',groups:[{count:1.5},{}]}),/count/);const r=replayEmpiricalSource(db);eq(r.historical.length+r.legacy.length+r.modern.length,43);eq(r.summary.historical.matchingChecks,180);eq(r.summary.legacy.matchingChecks,126);eq(r.summary.modern.differentChecks,21);eq(JSON.stringify(db),before);console.log('total assertions',n);
});
