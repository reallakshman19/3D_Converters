import {solveAnnulus} from '../supports/cl-a1/continuum-fea.mjs';
import {pressureResult} from './ring-pressure-result.mjs';
self.onmessage = ({data}) => {
  try {
    const input=data.analysis===true?data.input:data;
    const r=solveAnnulus(input);
    self.postMessage(data.analysis===true?pressureResult(r,input):{values:{inner:r.innerDisplacement,outer:r.outerDisplacement}, diagnostics:{elements:r.elements.length,residual:r.residual,reactions:r.reactions}});
  } catch(error) { self.postMessage({error:error.message}); }
};
