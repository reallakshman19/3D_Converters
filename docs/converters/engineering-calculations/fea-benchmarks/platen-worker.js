/* global solveAnnulus, importScripts */
importScripts('../supports/pu-a1-external/annulus-elasticity.js');
self.onmessage = ({data}) => {
  try {
    const r=solveAnnulus(data);
    self.postMessage({values:{inner:r.inner.spread_mm,outer:r.outer.spread_mm}, diagnostics:{elements:r.elements,residual:r.residualRelative,reactions:r.forceBalance_N}});
  } catch(error) { self.postMessage({error:error.message}); }
};
