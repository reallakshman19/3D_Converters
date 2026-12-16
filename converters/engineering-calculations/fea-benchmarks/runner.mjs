import {checkInputs} from './comparison.mjs';
export function createRunner(onResult) {
  let worker=null;
  const cancel=()=>{worker?.terminate();worker=null;};
  function run(kind,input,{analysis=false}={}) {
    cancel();
    checkInputs(kind,input);
    const install=['cl-split','cl-normal'].includes(kind);
    const slip=['cl-rotation','cl-combined'].includes(kind);
    const structure=['cl-local','cl-joint'].includes(kind);
    const w=structure ? new Worker(new URL('./structure-worker.mjs',import.meta.url),{type:'module'}) : slip ? new Worker(new URL('./slip-worker.mjs',import.meta.url),{type:'module'}) : install ? new Worker(new URL('./installation-worker.mjs',import.meta.url),{type:'module'}) : kind==='cl-pressure'
      ? new Worker(new URL('./pressure-worker.mjs',import.meta.url),{type:'module'})
      : new Worker(new URL('./platen-worker.js',import.meta.url));
    worker=w;
    const finish=data=>{if(worker===w){cancel();onResult(data);}};
    w.onmessage=e=>finish(e.data);
    w.onerror=()=>finish({error:'Benchmark worker could not execute the selected case.'});
    w.postMessage((install||slip||structure)?{kind,input}:analysis?{analysis,input}:input);
  }
  return {cancel,run};
}
