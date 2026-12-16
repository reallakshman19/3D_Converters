// Actual production carrierAudit replay. Run from repository root with Node.
// Research candidate: no change to immutable validated UI archive.
const fs=require('node:fs'),path=require('node:path');
function investigate(html,data){
 const w=html.match(/<script id="rg-worker-source"[^>]*>([\s\S]*?)<\/script>/)?.[1];
 if(!w)throw Error('Missing production worker');
 const a=w.indexOf('function carrierAudit('),b=w.indexOf('function sectionChecks(',a);
 if(a<0||b<=a)throw Error('Production function boundaries changed');
 const carrierAudit=new Function(w.slice(a,b)+';return carrierAudit')();
 const IN=25.4,LBF=4.4482216152605,PSI=LBF/IN**2;
 const [lo,hi]=data.couponStress_psi;
 const couponE=data.couponStrain.map(c=>({id:c.id,E_psi:(hi-lo)/(c.high-c.low)}));
 const E_psi=couponE.reduce((s,c)=>s+c.E_psi,0)/couponE.length,E=E_psi*PSI,checks=[],rows=[];
 const check=(id,pass)=>checks.push({id,pass:!!pass});
 for(const f of data.fixtures){
  const R=f.outside_in*IN/2,t=(f.outside_in-f.inside_in)*IN/2,B=f.width_in*IN,rm=R-t/2;
  const run=(P,modulus=E,angle=0,harmonics=data.harmonics)=>carrierAudit({geometry:{carrier_od:2*R,carrierWall:t,carrierWidth:B,carrierHarmonics:harmonics,carrierPi:0,carrierPo:0,carrierPressureEnds:'Open ends'},materials:{carrierE:modulus}},[angle,angle+Math.PI].map(a=>({x:R*Math.cos(a),y:R*Math.sin(a),normal:P,tangent:0})));
  for(const [load,ec,ee,ic,ie] of f.rows){
   const id='CAST-'+f.id+'-'+load,P=(load-data.baselineLoad_lbf)*LBF,ref=(ec+ee)*IN,internalRef=(ic+ie)*IN,out=run(P),app=out.local.diameterSpread_mm;
   const analytical=(Math.PI/4-.5)*P*rm**3/(E*B*t**3/12);
   const sensitivity=couponE.map(c=>({coupon:c.id,E_MPa:c.E_psi*PSI,diameterSpread_mm:run(P,c.E_psi*PSI).local.diameterSpread_mm}));
   rows.push({id,kind:'conditional domain investigation',source:data.source.url,locator:data.source.locator,method:'carrierAudit',methodUrl:'https://github.com/reallakshman19/3D_Converters/blob/fe86cd0e9e64758dd0b927da21e2b62d3fba2840/converters/engineering-calculations/supports/pu-a1-r10.html#L1456-L1479',inputs:{specimen:f.id,inside_in:f.inside_in,outside_in:f.outside_in,width_in:f.width_in,baselineLoad_lbf:data.baselineLoad_lbf,appliedLoad_lbf:load,incrementalForce_N:P,E_MPa:E,harmonics:data.harmonics},quantity:'change in external diameter spread',unit:'mm',reference:ref,app,error_pct:100*(app/ref-1),internalReference_mm:internalRef,internalError_pct:100*(app/internalRef-1),externalCompression_in:ec,externalExtension_in:ee,internalCompression_in:ic,internalExtension_in:ie,thinness_t_over_rm:t/rm,couponSensitivity:sensitivity,analyticalReference_mm:analytical,warnings:out.warnings,scope:f.note+' Thick ring; midline bending-only result compared with outer and inner diameter change, no physical acceptance.'});
   check(id+'-force-balance',Math.hypot(...out.force_N)<1e-8&&out.torque_Nmm===0);
   check(id+'-independent-closed-form',Math.abs(app/analytical-1)<1e-5);
   check(id+'-domain-warning',t/rm>.1&&out.warnings.some(x=>x.includes('thin-wall approximation questionable')));
   check(id+'-reference-zero-correction',P>0&&load<f.reportedElasticLimit_lbf&&Math.abs(P/LBF-(load-data.baselineLoad_lbf))<1e-8);
   check(id+'-coupon-independence',Math.abs(app*E-sensitivity[0].diameterSpread_mm*sensitivity[0].E_MPa)<1e-6&&Math.abs(app*E-sensitivity[1].diameterSpread_mm*sensitivity[1].E_MPa)<1e-6);
   check(id+'-rotation',Math.abs(run(P,E,Math.PI/2).local.diameterSpread_mm/app-1)<1e-10);
  }
 }
 check('general-unique-and-finite',new Set(rows.map(r=>r.id)).size===rows.length&&rows.every(r=>Number.isFinite(r.error_pct)&&Number.isFinite(r.internalError_pct)));
 check('general-provenance',rows.every(r=>r.source.startsWith('https://')&&r.locator&&r.methodUrl&&r.scope.includes('no physical acceptance'))&&data.additionalSources.every(s=>s.url.startsWith('https://')&&s.limitation));
 return {schema:'PU-A1-cast-steel-domain-receipt-1',source:data.source,couponE,meanE_MPa:E,rows,additionalSources:data.additionalSources,checks,passed:checks.filter(c=>c.pass).length,total:checks.length,scope:'Source-conditioned comparison outside thin-ring domain; no full-assembly validation.'};
}
if(require.main===module){const data=JSON.parse(fs.readFileSync(path.join(__dirname,'cast-steel-domain-inputs.json'),'utf8')),html=fs.readFileSync(path.join(__dirname,'../pu-a1-r10.html'),'utf8');const result=investigate(html,data);console.log(JSON.stringify(result,null,2));if(result.passed!==result.total)process.exitCode=1;}
module.exports={investigate};
