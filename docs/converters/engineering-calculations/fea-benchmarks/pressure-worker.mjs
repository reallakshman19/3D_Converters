import {solveAnnulus} from '../supports/cl-a1/continuum-fea.mjs';
self.onmessage = ({data}) => {
  try {
    const r=solveAnnulus(data);
    self.postMessage({values:{inner:r.innerDisplacement,outer:r.outerDisplacement}, diagnostics:{elements:r.elements.length,residual:r.residual,reactions:r.reactions}});
  } catch(error) { self.postMessage({error:error.message}); }
};
