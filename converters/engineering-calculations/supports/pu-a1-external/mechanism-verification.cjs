// Run from repository root: node converters/engineering-calculations/supports/pu-a1-external/mechanism-verification.cjs
const fs=require("node:fs");
const {benchmark,evidenceRegister}=require("./mechanism-verification.js");
const html=fs.readFileSync("converters/engineering-calculations/supports/pu-a1-r10.html","utf8");
const worker=html.match(/<script id="rg-worker-source"[^>]*>([\s\S]*?)<\/script>/)?.[1];
const result={...benchmark(worker),...evidenceRegister};
console.log(JSON.stringify(result,null,2));if(result.passed!==result.total)process.exitCode=1;
