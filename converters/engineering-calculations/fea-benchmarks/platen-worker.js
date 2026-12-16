/* global solveAnnulus, importScripts */
importScripts('../supports/pu-a1-external/annulus-elasticity.js');
self.onmessage = ({data}) => {
  try {
    const input=data.analysis===true?data.input:data;
    const r=solveAnnulus(input);
    const values={inner:r.inner.spread_mm,outer:r.outer.spread_mm};
    if(data.analysis===true)Object.assign(values,{innerLoaded:r.inner.loadedDiameterChange_mm,innerTransverse:r.inner.transverseDiameterChange_mm,outerLoaded:r.outer.loadedDiameterChange_mm,outerTransverse:r.outer.transverseDiameterChange_mm});
    self.postMessage({values,diagnostics:{elements:r.elements,residual:r.residualRelative,reactions:r.forceBalance_N}});
  } catch(error) { self.postMessage({error:error.message}); }
};
