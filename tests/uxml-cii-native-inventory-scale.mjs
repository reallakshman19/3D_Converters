import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {auditNativeReferences} from '../tabs/model-converters/history/native-reference-inventory.js';
import {initialNativeLineage,nextNativeLineage} from '../tabs/model-converters/history/native-lineage.js';
const row=(...v)=>'  '+v.map(x=>String(x).padStart(13,' ')).join('');
const zeros=(n=6)=>row(...Array(n).fill(0));
const project='a'.repeat(64);
function fixture(n){
  const lines=['#$ VERSION','    5.00000      14.0000        1234','#$ CONTROL',row(n,0,0,0,0,0),zeros(),zeros(),row(0),'#$ ELEMENTS'];
  for(let i=1;i<=n;i++)lines.push(row(i,i+1,100,0,0,114),...Array(8).fill(zeros()),'TEXT','LINE',row(-1,-1),zeros(),zeros(),zeros(3));
  lines.push('#$ AUX_DATA','#$ MISCEL_1');
  for(let j=0;j<n;j+=6)lines.push(row(...Array(Math.min(6,n-j)).fill(106)));
  lines.push(...Array(4).fill(zeros()),'#$ UNITS','METRIC','#$ COORDS',row(1),row(1,0,0,0));
  return lines.join('\r\n');
}
for(const n of [1000,10000,50000]){
  globalThis.gc?.();
  const raw=fixture(n),start=performance.now(),inventory=auditNativeReferences(raw),inventoryMs=performance.now()-start;
  assert.equal(inventory.ok,true,JSON.stringify(inventory.errors));assert.equal(inventory.opaque.length,0);
  assert.equal(inventory.elements.length,n);assert.equal(inventory.reservedNodeIds.length,n+1);
  const t=performance.now(),r0=initialNativeLineage(project,inventory.elements),r1=nextNativeLineage(r0,inventory.elements,inventory.elements,'R1',{changes:[{kind:'wall',record:1}]});
  assert.equal(r1.records.length,n);assert.equal(r1.nodes.length,n+1);
  assert.equal(r1.records.at(-1).uid,r0.records.at(-1).uid);
  console.log(JSON.stringify({elements:n,inputBytes:Buffer.byteLength(raw),inventoryMs:Math.round(inventoryMs),lineageMs:Math.round(performance.now()-t),rssMiB:Math.round(process.memoryUsage().rss/1024/1024),status:'REFERENCE_REVIEW_REQUIRED',note:'synthetic read-only native inventory and scalar lineage; not solver or full UXML transport'}));
}
