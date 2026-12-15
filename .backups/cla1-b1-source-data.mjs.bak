function finite(v){return typeof v==='number'&&Number.isFinite(v)}

function parseSource(text){
 let data;try{data=JSON.parse(text)}catch{const marker='const CL_DATA = ',start=text.indexOf(marker),end=text.indexOf(";\n'use strict';",start);if(start<0||end<0)throw Error('Use CL-A1 R01 original HTML or its extracted JSON data.');data=JSON.parse(text.slice(start+marker.length,end))}
 if(!Array.isArray(data.drawing)||!Array.isArray(data.historical)||!Array.isArray(data.legacy))throw Error('Drawing, historical and legacy arrays are required.');
 if(data.drawing.some(r=>!finite(r.nps)||!finite(r.width)||r.width<=0||!finite(r.thickness)||r.thickness<=0)||data.historical.some(r=>!finite(r.nps)||!finite(r.od)||r.od<=0)||data.legacy.some(r=>![r.dn,r.friction,r.weld,r.attachment].every(finite)))throw Error('Invalid geometry or historical records.');
 if(new Set(data.drawing.map(r=>r.nps)).size!==data.drawing.length)throw Error('Duplicate drawing nominal sizes: retain separate source variants before importing.');
 return data;
}

function reconcile(data){
 return data.drawing.map(d=>{
 const h=data.historical.filter(h=>h.nps===d.nps);
 return {drawing:d,historical:h,flags:[...(h.length===0?['No nominal worksheet match']:[]),...(h.length>1?['Multiple historical records']:[]),...h.flatMap(r=>[...(r.bolt!==d.bolt?['Hardware diameter differs']:[]),...(r.torqueRounded!==d.torque?['Torque values differ; basis unverified']:[]),...(r.width!==d.width?['Band width differs']:[]),...(r.count!==d.boltsPerBand?['Bolt count interpretation differs']:[])]),'Actual OD/series and shoe drawing must be confirmed; nominal match is not geometric equivalence.']};
 });
}

function sourceDiagnostics(data){
 const rows=reconcile(data),hist=data.historical.map(h=>{
 const force=h.od*h.width*h.pinstall,stress=force/h.groupArea,torque=.2*force*h.bolt/1000,friction=Math.PI*h.od*h.width*h.pmin*h.mu;
 return {dn:h.dn,force,stress,torque,friction,arithmeticMatch:[force-h.groupForce,stress-h.stress,torque-h.torqueExact,friction-h.frictionMin].every(v=>finite(v)&&Math.abs(v)<1e-6),aboveHistoricalCriterion:finite(h.stressRounded)&&h.stressRounded>225};
 });
 const legacy=data.legacy.map(r=>{const modes=[['friction',r.friction],['weld',r.weld],['attachment',r.attachment]],minimum=Math.min(...modes.map(v=>v[1]));return {dn:r.dn,minimum,governing:modes.filter(v=>v[1]===minimum).map(v=>v[0])}});
 return {rows,hist,legacy,counts:{drawing:rows.length,historical:hist.length,legacy:legacy.length,arithmeticMatches:hist.filter(r=>r.arithmeticMatch).length,criterionExceedances:hist.filter(r=>r.aboveHistoricalCriterion).length,hardwareDifferences:rows.filter(r=>r.flags.includes('Hardware diameter differs')).length,torqueDifferences:rows.filter(r=>r.flags.includes('Torque values differ; basis unverified')).length}};
}

function applyDrawingGeometry(band,row){
 if(!row||!finite(row.width)||!finite(row.thickness)||row.width<=0||row.thickness<=0)throw Error('Choose a valid drawing row.');
 return {...band,geometry:{...band.geometry,width:row.width,bandThickness:row.thickness},drawingReference:{nps:row.nps,source:row.source,nominalBolt:row.bolt,nominalTorque:row.torque,inferredBoltsPerBand:row.boltsPerBand,shoeDimensions:{C:row.C,D:row.D,E:row.E,F:row.F},note:'Only width and thickness applied; actual radius, bolt installation, shoe geometry and count not inferred.'}};
}
export { parseSource,reconcile,sourceDiagnostics,applyDrawingGeometry };
