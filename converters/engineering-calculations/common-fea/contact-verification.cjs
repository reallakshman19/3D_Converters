const cp=require('node:child_process');
const m=require('./contact-mechanics.js'),{verify}=require('./contact-verification.js');
const app='converters/engineering-calculations/supports/pu-a1-r10.html';
const old=cp.execFileSync('git',['show','a9ab2b0ea07b10eebfd46f796b298bdde94d11ec:'+app],{encoding:'utf8',maxBuffer:4000000});
const c=old.match(/^ function coulomb\([^\n]+\}$/m)[0],s=old.match(/^function transverseSeat\([^\n]+\n[\s\S]*?^\}/m)[0];
const legacy=new Function('const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));\n'+c+'\n'+s+'\nreturn {coulomb,transverseSeat};')();
const result=verify(m,legacy);
console.log(JSON.stringify(result,null,2));if(result.passed!==result.total)process.exitCode=1;
