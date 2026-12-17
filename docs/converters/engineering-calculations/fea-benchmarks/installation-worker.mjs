import {solveSplit} from '../supports/cl-a1/split-continuum.mjs';
import {solveContact} from '../supports/cl-a1/contact-continuum.mjs';
import {splitResult,normalResult} from './installation-result.mjs';
self.onmessage=({data:{kind,input}})=>{
  try{
    if(kind==='cl-split')self.postMessage(splitResult(solveSplit(input)));
    else if(kind==='cl-normal')self.postMessage(normalResult(solveContact(input)));
    else throw Error('Unknown installation benchmark solver.');
  }catch(e){self.postMessage({error:e.message});}
};
