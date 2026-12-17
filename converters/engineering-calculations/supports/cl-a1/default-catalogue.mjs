// The existing public master supplies nominal designations only. Its OD
// columns are not the CL-A1 authority and are deliberately not consumed.
export const DEFAULT_LIBRARY_KEY='3d-converters.cl-a1.default-source.v1';
export function readNominalSizes(text){
 const [header,...lines]=text.trim().split(/\r?\n/);
 if(header.split('\t')[0]!=='INCH')throw Error('Nominal size master is not readable.');
 const sizes=lines.map(line=>line.split('\t')[0]).map(s=>/^\d+(?:\.\d+)?$/.test(s)?Number(s):NaN);
 if(!sizes.length||sizes.some(n=>!Number.isFinite(n)||n<=0)||new Set(sizes).size!==sizes.length)throw Error('Invalid nominal size master.');
 return sizes.sort((a,b)=>a-b);
}
export async function loadNominalSizes(fetcher=fetch){
 const response=await fetcher(new URL('../../../../docs/Masters/NPS_OD_BORE_SCHEDULE_MASTER.tsv',import.meta.url));
 if(!response.ok)throw Error('Nominal size master is unavailable.');
 return readNominalSizes(await response.text());
}
export function loadDefaultLibrary(storage,parse){
 const raw=storage?.getItem(DEFAULT_LIBRARY_KEY);
 return raw?parse(raw):null;
}
export function saveDefaultLibrary(storage,library){
 if(!storage||!library)throw Error('Load a private source catalogue first.');
 storage.setItem(DEFAULT_LIBRARY_KEY,JSON.stringify(library));
}
export function forgetDefaultLibrary(storage){storage?.removeItem(DEFAULT_LIBRARY_KEY);}
