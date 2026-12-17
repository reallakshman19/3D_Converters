import {solveFriction} from '../supports/cl-a1/friction-continuum.mjs';
import {solveVector} from '../supports/cl-a1/vector-friction.mjs';
import {slipResult} from './slip-result.mjs';
self.onmessage=({data:{kind,input}})=>{
  try{
    if(kind==='cl-rotation')self.postMessage(slipResult(solveFriction(input),kind));
    else if(kind==='cl-combined')self.postMessage(slipResult(solveVector(input),kind));
    else throw Error('Unknown slip solver.');
  }catch(e){self.postMessage({error:e.message});}
};
