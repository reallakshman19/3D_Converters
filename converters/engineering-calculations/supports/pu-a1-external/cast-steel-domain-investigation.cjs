// Actual production carrierAudit replay. Run from repository root with Node.
// Research candidate: no change to immutable validated UI archive.
const fs=require('node:fs'),path=require('node:path');
const {investigateWorker}=require('./cast-steel-domain.js');
function investigate(html,data){const w=html.match(/<script id="rg-worker-source"[^>]*>([\s\S]*?)<\/script>/)?.[1];return investigateWorker(w,data);}

if(require.main===module){const data=JSON.parse(fs.readFileSync(path.join(__dirname,'cast-steel-domain-inputs.json'),'utf8')),html=fs.readFileSync(path.join(__dirname,'../pu-a1-r10.html'),'utf8');const result=investigate(html,data);console.log(JSON.stringify(result,null,2));if(result.passed!==result.total)process.exitCode=1;}
module.exports={investigate};
