// Preserve signed endpoints exactly, including reversal and repeated targets.
export function subdivideSignedPath(path,n){
 if(!Number.isInteger(n)||n<1||!Array.isArray(path)||!path.length||path.length*n>100||!path.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))throw Error('Enter a positive integer subdivisions count with 1–100 total valid signed targets');
 let start=[0,0],out=[];for(const end of path){for(let j=1;j<=n;j++)out.push(j===n?end.slice():start.map((v,k)=>v+(end[k]-v)*j/n));start=end;}return out;
}
