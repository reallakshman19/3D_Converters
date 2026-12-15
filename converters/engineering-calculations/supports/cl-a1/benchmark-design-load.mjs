// Load compatible source fields only; do not equate historical group area/count with individual split inputs.
export function makeBenchmarkDesign(record,receipt,library){
 const v=k=>record.cells[String(k)]?.value;
 const band={geometry:{},installation:{mode:'closure'},mu:null,splits:[[],[]],empirical:{groups:[{},{}]},sourcePopulationPending:false};
 const state={schema:'CL-A1.R02',serviceModel:'empirical',inputPopulationMode:'manual',assemblyBasis:'independent',source:{reference:`Historical XLSX benchmark: ${record.id}`,variant:'Historical benchmark trial — not actual assembly'},bands:[band],loads:{},offset:[null,null,null],section:{},welds:[],weldAllow:null,benchmarkOrigin:{id:record.id,kind:record.kind,nps:record.nps,sourceId:record.sourceId,sourceSha256:receipt.source.sha256,sheet:record.sheet,notes:[]}};
 if(library)state.sourceLibrary=library;
 if(record.kind==='torque'){
  band.geometry={radius:v(11)/2,width:v(18)};band.mu=v(29);Object.assign(band.empirical,{pmin:v(22),pmax:v(21),pinstall:v(36)});
  state.benchmarkOrigin.notes.push('One equivalent full band reproduces the workbook effective contact area. This is not a statement of installed band count. Individual bolt inputs, actual wall/material/strength and service loads remain blank. Historical group force/area/torque stay in benchmark receipt.');
 }else{
  const l=record.loadRow;
  // The explicit sign/axis convention is a historical trial. Source moment magnitudes are checked in workbook axes separately.
  state.loads={Fx:v('N'+l)*1000,Fy:v('P'+l)*1000,Fz:-v('L'+l)*1000,Mx:0,My:0,Mz:0};state.offset=[0,0,v('K16')];
  state.benchmarkOrigin.notes.push('Factored historical loads mapped longitudinal +X, circumferential +Y, vertical −Z, positive Z lever; no applied couples in this reference trial. Actual section, weld geometry and project limits remain blank. Workbook moment axes are retained in benchmark receipt.');
 }
 return state;
}
