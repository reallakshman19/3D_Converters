// CL-A1 Design state built from the page's own catalogue, with the installation values typed as a user would.
// TYPED holds invented round numbers for the tests only. They come from no calculation and are not a recommendation.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const dir=new URL('../../converters/engineering-calculations/supports/cl-a1/',import.meta.url);
const {applyAllHistory}=await import(new URL('historical-preset.mjs',dir));
const {parseSource}=await import(new URL('source-data.mjs',dir));
const {markManual,refreshLinkedBand}=await import(new URL('linked-inputs.mjs',dir));

export const TYPED=Object.freeze({mu:.35,pmin:1.2,pmax:2.5,pinstall:5,K:.22,allow:310});
export const html=await readFile(new URL('index.html',dir),'utf8');
export const block=id=>html.match(new RegExp(`<script type="application/json" id="${id}">([\\s\\S]*?)</script>`))[1];
export const db=parseSource(block('embedded-source-library'));
export const blankBand=()=>({sourcePopulationPending:true,geometry:{},installation:{mode:'closure'},mu:null,splits:[[{}],[{}]]});
export const emptyDesign=()=>({schema:'CL-A1.R02',serviceModel:'empirical',inputPopulationMode:'trial',assemblyBasis:'drawing',source:{},bands:[blankBand()],loads:{},offset:[null,null,null],section:{},welds:[],weldAllow:null});

function typeInto(band,typed){
 const set=(path,value,write)=>{if(value===undefined)return;write(value);markManual(band,path,value);};
 set('mu',typed.mu,v=>{band.mu=v;});
 for(const k of ['pmin','pmax','pinstall'])set('empirical.'+k,typed[k],v=>{band.empirical[k]=v;});
 for(const [i,q] of band.empirical.groups.entries())for(const k of ['K','allow'])set(`empirical.groups.${i}.${k}`,typed[k],v=>{q[k]=v;});
 refreshLinkedBand(band,db);
}

/** A Design state for one size from the built-in catalogue; typed values go into every band. */
export function typedDesign(nps,typed=TYPED){
 const s=emptyDesign();
 assert.equal(applyAllHistory(s,db,{nps,blankBand}).ok,true);
 for(const b of s.bands)typeInto(b,typed);
 return s;
}
