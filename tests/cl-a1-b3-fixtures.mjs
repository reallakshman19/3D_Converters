import {buildRadialModel,solveLocalBand,solveScaledSPD} from '../converters/engineering-calculations/supports/cl-a1/local-contact.mjs';
export const keys=['Fx','Fy','Fz','Mx','My','Mz'],z={Fx:0,Fy:0,Fz:0,Mx:0,My:0,Mz:0};
const g={radius:100,width:50,bandThickness:8,bandE:200000,pipeThickness:10,pipeE:200000,pipeNu:.3,lugCompliance:0},bolt={k:100000,area:100,loss:0,eccentricity:0,delta:.15,force:10000},install={mode:'closure',gap:0,serviceGapChange:0,tolerance:1e-5};
export const settings={referenceX:0,pipeG:77000,steps:4,maxNewton:120,maxOuter:100,forceTolerance:.01,relaxation:.65};
const local={splitAngleDeg:0,shoeAngleDeg:270,shoeHalfWidthDeg:0,foundationStiffness:100,tangentStiffness:30,forceTolerance:1e-5,maxIterations:150,serviceMode:'displacement',serviceY:0,serviceZ:0};
const ear={width:50,thickness:10,E:200000},pair={upper:ear,lower:ear,toeLever:35,toeGap:0,toeStiffness:100000};
export const dep={radialModel:buildRadialModel,radialSolve:solveLocalBand,target:v=>v.force,spd:solveScaledSPD};
export const bands=(n,opposed=false,mu=.3)=>[-250,250].map(stationX=>({geometry:g,splits:[[opposed?{...bolt,eccentricity:16}:bolt],[opposed?{...bolt,eccentricity:16}:bolt]],installation:install,contactModel:'local',local:{...local,stationX,segmentsPerHalf:n,...(opposed?{earModel:'opposed',earPairs:[pair,pair]}:{})},mu}));
export const leg=(w,steps=4)=>({...z,...w,steps});
export const paths=[
 ['axial-cycle',false,[leg({Fx:23000}),leg({}),leg({Fx:-20000}),leg({Fx:12000})]],
 ['torsion-cycle',false,[leg({Mx:2000000}),leg({Mx:-1800000}),leg({})]],
 ['rotating-vector',false,[leg({Fx:14000,Mx:1400000}),leg({Fx:-14000,Mx:1400000}),leg({Fx:-14000,Mx:-1400000}),leg({})]],
 ['mixed-six',false,[leg({Fx:13000,Fy:500,Fz:-1500,Mx:1300000,My:30000,Mz:-40000}),leg({Fx:0,Fy:-500,Fz:1000,Mx:-1300000,My:-30000,Mz:40000}),leg({})]],
 ['opposed-axial',true,[leg({Fx:11000}),leg({}),leg({Fx:-10000}),leg({Fx:6000})]],
 ['opposed-torsion',true,[leg({Mx:1000000}),leg({Mx:-900000}),leg({})]],
 ['opposed-vector',true,[leg({Fx:8000,Mx:800000}),leg({Fx:-8000,Mx:800000}),leg({Fx:-8000,Mx:-800000}),leg({})]],
 ['opposed-six',true,[leg({Fx:7000,Fy:300,Fz:-500,Mx:700000,My:15000,Mz:-20000}),leg({Fx:-7000,Fy:-300,Fz:500,Mx:-700000,My:-15000,Mz:20000}),leg({})]]
];

export {g};
