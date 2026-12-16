/* Resolution sensitivity of the existing source-conditioned physical comparisons. */
const fs=require('node:fs'),path=require('node:path');
const base=path.join(__dirname,'../supports/pu-a1-external'),html=fs.readFileSync('converters/engineering-calculations/supports/pu-a1-r10.html','utf8'),w=html.match(/<script id="rg-worker-source"[^>]*>([\s\S]*?)<\/script>/)[1],cast=require(path.join(base,'cast-steel-domain.js')),data=JSON.parse(fs.readFileSync(path.join(base,'cast-steel-domain-inputs.json'),'utf8')),source=fs.readFileSync(path.join(base,'accuracy-reconciliation.js'),'utf8');
const rows=[];
for(const harmonics of [32,64,128]){
 const modified=source.replace('function steelAudit(w){','function steelAudit(w,harmonics){').replace('carrierHarmonics:128','carrierHarmonics:harmonics');
 const steel=new Function(modified+'\nreturn PUAccuracy;')().steelAudit(w,harmonics),c=cast.investigateWorker(w,{...data,harmonics});
 const gauges=steel.rows.flatMap(r=>r.gauges.map(g=>({id:r.id+'-'+g.gauge,reference:g.reference_microstrain,app:g.app_microstrain,error_pct:g.error_pct})));
 const surfaces=c.rows.flatMap(r=>[{id:r.id+'-outer',reference:r.reference,app:r.app,error_pct:r.error_pct},{id:r.id+'-inner',reference:r.internalReference_mm,app:r.app,error_pct:r.internalError_pct}]);
 rows.push({harmonics,gauges,surfaces,steelChecks:[steel.passed,steel.total],castChecks:[c.passed,c.total]});
}
const tally=a=>({count:a.length,within10:a.filter(r=>Math.abs(r.error_pct)<=10).length,meanAbsolute_pct:a.reduce((s,r)=>s+Math.abs(r.error_pct),0)/a.length});
console.log(JSON.stringify({scope:'Actual existing reduced ring with three numerical resolutions; source geometry/E unchanged; cast midline is not independent outer/inner continuum displacement. No fit or physical validation claim.',rows,summary:rows.map(r=>({harmonics:r.harmonics,gauges:tally(r.gauges),surfaces:tally(r.surfaces)}))},null,2));
