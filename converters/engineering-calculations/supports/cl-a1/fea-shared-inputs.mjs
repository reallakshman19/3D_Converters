// Shared physical data entered in the design workspace, not used by analytical kernels.
export function renderFEASharedInputs(host,band,ui,{empirical=false}={}){
 const {el,grid,field,stale}=ui,d=el('details');d.append(el('summary','Shared physical inputs for FEA'));host.append(d);
 d.append(el('p','Enter these once for the live-design pull. No assumed material properties, pressures or installation values. The FEA-only values do not change the analytical calculation.'));
 const g=grid(d);
 if(empirical)for(const [k,l] of [['pipeThickness','Actual pipe wall (mm)'],['pipeE','Pipe Young modulus (MPa)'],['pipeNu','Pipe Poisson ratio'],['bandE','Band Young modulus (MPa)']])field(g,band.geometry,k,l);
 const shared=band.feaShared??{};
 const defs=[['bandNu','Clamp Poisson ratio'],['pipePi','Pipe internal pressure (MPa)'],['splitGap','Free split inner-edge clearance (mm)'],['kLeft','Left effective split stiffness (N/mm)'],['kRight','Right effective split stiffness (N/mm)'],['closeLeft','Left prescribed effective shortening (mm)'],['closeRight','Right prescribed effective shortening (mm)']];
 for(const [k,l] of defs){const input=field(g,shared,k,l);input.addEventListener('input',()=>{band.feaShared=shared;stale();});}
 d.append(el('p','Left/right values are explicit FEA installation inputs; when absent, equivalent analytical parallel spring data can be transferred only for a compatible simultaneous closure. They are not inferred from a torque or pressure target.'));
}
