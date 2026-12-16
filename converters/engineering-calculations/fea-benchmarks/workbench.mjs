import {action,choice,el} from './ring-input-view.mjs';
import {renderRingAnalysis} from './ring-analysis-tab.mjs';
import {renderClampAnalysis} from './clamp-analysis-tab.mjs';
import {renderFEABenchmarksTab} from './tab.mjs';

export function renderFEAWorkbenchTab(container){
  const root=el(container,'section');root.className='fea-benchmarks fea-workbench';
  const css=el(root,'link');css.rel='stylesheet';css.href=new URL('./tab.css',import.meta.url).href;
  el(root,'h2','FEA Workbench');
  el(root,'p','Run an editable engineering case or open Benchmarks to compare a reference case.');
  const tabs=el(root,'div');tabs.className='fea-benchmarks-actions';
  const analysis=el(root,'div');const benchmarks=el(root,'div');benchmarks.hidden=true;
  let closeBench=null;
  const show=mode=>{
    analysis.hidden=mode!=='analysis';benchmarks.hidden=mode!=='benchmark';
    live.setAttribute('aria-pressed',String(mode==='analysis'));
    bench.setAttribute('aria-pressed',String(mode==='benchmark'));
    if(!benchmarks.hidden&&!closeBench)closeBench=renderFEABenchmarksTab(benchmarks);
  };
  const live=action(tabs,'Analysis',()=>show('analysis'));
  const bench=action(tabs,'Benchmarks',()=>show('benchmark'));
  const panes=new Map();
  function module(key){
    if(!panes.has(key)){
      const pane=el(analysis,'div');pane.dataset.editableModule=key;
      const close=key==='ring'?renderRingAnalysis(pane):renderClampAnalysis(pane,key);
      panes.set(key,{pane,close});
    }
    for(const [id,{pane}] of panes)pane.hidden=id!==key;
  }
  choice(analysis,'Editable analysis',[['ring','Pipe Ring'],['split','Split Clamp'],['normal','Normal Contact']],'ring',module);
  module('ring');show('analysis');
  return ()=>{for(const {close} of panes.values())close();closeBench?.();root.remove();};
}
