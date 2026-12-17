import {builtInCases} from './catalog.mjs';

const publishedRing='https://www.govinfo.gov/content/pkg/SERIALSET-06627_00_00-002-0404-0000/pdf/SERIALSET-06627_00_00-002-0404-0000.pdf';
const measured='Conditional measured comparison',analytic='Analytical verification',controlled='Controlled numerical verification';
const evidence=[
  {key:'ring',catalog:'annulus',title:'Pipe Ring',paths:[
    {name:'Uniform pressure',basis:analytic,verified:'Lamé bore and outer radial displacement, plus the radial and hoop stress profiles for the controlled annulus.',
      missing:'No matched pressure-test strain or displacement for the editable model.'},
    {name:'Diametral loading',basis:measured,verified:'Inner and outer diameter spread compared with measured values from two cast-steel rings.',
      missing:'Contact footprint, Poisson ratio and through-width restraint are not established. Not an assembly or stress validation.',
      sources:[['Ring A, original test table',publishedRing+'#page=105'],['Ring B, original test table',publishedRing+'#page=106']]},
  ]},
  {key:'split',catalog:'split',title:'Split Clamp',paths:[
    {name:'Prescribed cut loads',basis:analytic,verified:'Signed guide force and moment from equilibrium; optional pipe pressure is a separate annulus calculation.',
      missing:'No measured guide reaction, deformation or stress field under matching cut loads. Does not establish preload.'},
  ]},
  {key:'normal',catalog:'normal',title:'Normal Contact',paths:[
    {name:'Installation seating',basis:controlled,verified:'Open contact carries no normal force; symmetry, signed closure and contact-law checks.',
      missing:'No matched closure-to-bolt-force curve or measured pressure footprint. Magnitudes of installed force are not physically validated.'},
  ]},
  {key:'rotation',catalog:'rotation',title:'Rotational Slip',paths:[
    {name:'Prescribed twist',basis:controlled,verified:'Zero-friction, open-contact, Coulomb cap and reversal controls. Installed values are rebuilt and compared with the installation receipt.',
      missing:'No matched torque–twist curve or measured onset angle; not a holding torque rating.'},
  ]},
  {key:'combined',catalog:'combined',title:'Combined Slip',paths:[
    {name:'Axial movement plus twist',basis:controlled,verified:'One shared vector friction cap, matched pure-twist check, axial-only control and partial-run handling.',
      missing:'No matched paired motion and force/torque history, slip onset or measured spatial slip map.'},
  ]},
  {key:'local',catalog:'local',title:'Local Structure',paths:[
    {name:'Ear and web strips',basis:analytic,verified:'Root reactions against statics and mean tip motion against elementary beam estimates on supported fixtures.',
      missing:'No measured tip motion or strain on matching fixed-root strips. Peak stress and weld capacity are not validated.'},
  ]},
  {key:'joint',catalog:'joint',title:'Joint Geometry',paths:[
    {name:'Prescribed hole bearing',basis:analytic,verified:'Integrated force and eccentric root moment against circular traction and statics.',
      missing:'No measured hole strain or deformation; this path does not solve contact.'},
    {name:'Tapered gusset',basis:analytic,verified:'Root force and moment against statics, and tip motion against a variable-section beam estimate.',
      missing:'No measured tip motion or local strain under matching restraint and loading.'},
    {name:'Travel-controlled pin',basis:controlled,verified:'Separated, engaged and unresolved trials; clearance, contact residuals and equilibrium.',
      missing:'No measured force–travel curve, contact footprint or peak stress.'},
  ]},
];

export function evidenceCoverage(){
  const catalog=builtInCases();
  return evidence.map(({catalog:module,...entry})=>({
    ...entry,cases:catalog.filter(f=>f.module===module).map(f=>({id:f.id,basis:f.evidence})),
    paths:structuredClone(entry.paths),
  }));
}
