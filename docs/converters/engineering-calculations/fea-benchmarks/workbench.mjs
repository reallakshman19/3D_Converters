import {action,el} from './ring-input-view.mjs';
import {renderRingAnalysis} from './ring-analysis-tab.mjs';
import {renderFEABenchmarksTab} from './tab.mjs';

export function renderFEAWorkbenchTab(container){
  const root=el(container,'section');root.className='fea-benchmarks fea-workbench';
  const css=el(root,'link');css.rel='stylesheet';css.href=new URL('./tab.css',import.meta.url).href;
  el(root,'h2','FEA Workbench');
  el(root,'p','Run an editable Pipe Ring analysis. Reference cases for all seven modules remain available under Benchmarks.');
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
  const closeAnalysis=renderRingAnalysis(analysis);show('analysis');
  return ()=>{closeAnalysis();closeBench?.();root.remove();};
}
