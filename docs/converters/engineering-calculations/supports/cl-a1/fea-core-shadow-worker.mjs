// Module worker for the fea-core shadow check: one CL-A1 case on fea-core's CL-A1 adapter.
import {FeaCoreClA1} from './fea-core-shadow-engine.mjs';
self.onmessage=e=>{
 const {solver,input}=e.data;
 try{self.postMessage({result:FeaCoreClA1.runClA1(solver,input),bundle:FeaCoreClA1.BUNDLE});}
 catch(err){self.postMessage({error:err.message,bundle:FeaCoreClA1.BUNDLE});}
};
