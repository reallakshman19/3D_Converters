import {solveLocal} from '../supports/cl-a1/local-continuum.mjs';
import {solveJoint} from '../supports/cl-a1/joint-continuum.mjs';
import {structureResult} from './structure-result.mjs';
self.onmessage=({data:{kind,input}})=>{
  try{
    if(kind==='cl-local')self.postMessage(structureResult(solveLocal(input),kind,input));
    else if(kind==='cl-joint')self.postMessage(structureResult(solveJoint(input),kind,input));
    else throw Error('Unknown local structure solver.');
  }catch(e){self.postMessage({error:e.message});}
};
