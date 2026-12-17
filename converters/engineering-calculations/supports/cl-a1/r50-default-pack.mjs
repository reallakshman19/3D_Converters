// Store the three validated data blocks, not the standalone HTML or live design.
const databaseName='3d-converters.cl-a1.r50-data';
const storeName='defaults', key='active-r50-v1';
function openStore(indexedDB){
 return new Promise((resolve,reject)=>{
  if(!indexedDB){reject(Error('Browser storage is unavailable.'));return;}
  const request=indexedDB.open(databaseName,1);
  request.onupgradeneeded=()=>request.result.createObjectStore(storeName);
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(Error('Another tab is holding the R50 data store open.'));
 });
}
async function operate(indexedDB,mode,start){
 const db=await openStore(indexedDB);
 try{
  return await new Promise((resolve,reject)=>{
   const transaction=db.transaction(storeName,mode);
   const request=start(transaction.objectStore(storeName));
   transaction.oncomplete=()=>resolve(request.result);
   transaction.onabort=transaction.onerror=()=>reject(transaction.error??request.error??Error('Could not access saved R50 data.'));
  });
 }finally{db.close();}
}
export const readR50Default=indexedDB=>operate(indexedDB,'readonly',s=>s.get(key));
export const writeR50Default=(indexedDB,packets)=>operate(indexedDB,'readwrite',s=>s.put({version:1,packets},key));
export const forgetR50Default=indexedDB=>operate(indexedDB,'readwrite',s=>s.delete(key));
