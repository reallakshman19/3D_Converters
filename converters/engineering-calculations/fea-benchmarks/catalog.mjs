import {structureCases} from './cl-structure-cases.mjs';
import {slipCases} from './cl-slip-cases.mjs';
import {installationCases} from './cl-installation-cases.mjs';
// Frozen published readings plus the existing declared research-trial baseline.
export const CATALOG_VERSION = '2026-12-16.4';
const castSource = "https://www.govinfo.gov/content/pkg/SERIALSET-06627_00_00-002-0404-0000/pdf/SERIALSET-06627_00_00-002-0404-0000.pdf";
const referenceBaselineLbf = 1000;
const series = [
  {
    "id": "A",
    "trial": {
      "ri": 85.6996,
      "ro": 136.4996,
      "B": 101.5492,
      "E": 167299.25784893817,
      "nu": 0.3,
      "nr": 24,
      "nt": 96,
      "mode": "plane-stress",
      "P": 1000,
      "patch_deg": 5,
      "pressure": 0
    },
    "rows": [
      [
        10000,
        0.002,
        0.0025,
        0.002,
        0.0014
      ],
      [
        20000,
        0.0043,
        0.003,
        0.0039,
        0.0031
      ],
      [
        30000,
        0.0082,
        0.004,
        0.0062,
        0.005
      ]
    ],
    "note": "Selected ascending rows before first unloading."
  },
  {
    "id": "B",
    "trial": {
      "ri": 73.0123,
      "ro": 136.4996,
      "B": 101.6,
      "E": 167299.25784893817,
      "nu": 0.3,
      "nr": 24,
      "nt": 96,
      "mode": "plane-stress",
      "P": 1000,
      "patch_deg": 5,
      "pressure": 0
    },
    "rows": [
      [
        25000,
        0.0048,
        0.0025,
        0.0023,
        0.0018
      ],
      [
        50000,
        0.0098,
        0.0045,
        0.0051,
        0.0038
      ],
      [
        75000,
        0.014,
        0.0065,
        0.0077,
        0.0054
      ]
    ],
    "note": "75,000 lbf follows unloading to 1,000 lbf; recorded external set compression 0.0002 in and extension 0.0015 in. Retain published values; alternate offset not assumed."
  }
];
const baseline = {ri:75, ro:100, E:210000, nu:0.3, pi:0, po:3, nt:96, nr:12, mode:'stress'};
const lame = {
  id:'CL-LAME-EXTERNAL', module:'annulus', solver:'cl-pressure',
  title:'CL-A1 · Uniform external pressure', evidence:'Analytical verification',
  input:baseline, source:'../supports/cl-a1/index.html',
  scope:'Controlled plane-stress Lamé verification. No split, contact or preload.',
  references:[
    {key:'inner',title:'Inner radial displacement',value:-0.004897959183673469,unit:'mm'},
    {key:'outer',title:'Outer radial displacement',value:-0.004673469387755102,unit:'mm'},
  ],
};
function castCase(ring, row) {
  const [appliedLbf, outerCompression, outerExtension, innerCompression, innerExtension] = row;
  return {
    id:`CAST-${ring.id}-${appliedLbf}`, module:'annulus', solver:'pu-platen',
    title:`PU-A1 · Ring ${ring.id} · ${appliedLbf.toLocaleString('en-US')} lbf`,
    evidence:'Conditional physical comparison', source:castSource+'#page='+(ring.id==='A'?105:106),
    scope:'Cast-steel ring, not the full PU-A1 assembly. Platen footprint, Poisson ratio and out-of-plane restraint are unverified. '+(ring.id==='A'||appliedLbf===ring.rows.at(-1)[0] ? ring.note : 'Selected loading row before unloading.'),
    input:{...ring.trial,P:(appliedLbf-referenceBaselineLbf)*4.4482216152605},
    sourceReading:{appliedLbf, baselineLbf:referenceBaselineLbf, outerCompression, outerExtension, innerCompression, innerExtension, lengthUnit:'in', forceUnit:'lbf'},
    references:[
      {key:'outer',title:'Outer diameter spread change',value:(outerCompression+outerExtension)*25.4,unit:'mm'},
      {key:'inner',title:'Inner diameter spread change',value:(innerCompression+innerExtension)*25.4,unit:'mm'},
    ],
  };
}
export function builtInCases() {
  return structuredClone([lame,...series.flatMap(ring=>ring.rows.map(row=>castCase(ring,row))),...installationCases(),...slipCases(),...structureCases()]);
}
