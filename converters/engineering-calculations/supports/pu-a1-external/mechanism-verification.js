function benchmark(w){
if(typeof w!=='string'||!w.includes('function carrierAudit('))throw Error('Production worker missing');
const get=(a,b)=>w.slice(w.indexOf("function "+a+"("),w.indexOf("function "+b+"("));
const {carrierAudit,transverseSeat,sectionChecks}=new Function(get("carrierAudit","sectionChecks")+get("transverseSeat","hardwareAudit")+get("sectionChecks","ringFeedback")+";return {carrierAudit,transverseSeat,sectionChecks}")();
const pi=Math.PI,rel=(a,b)=>Math.abs(a-b)/Math.max(Math.abs(b),1e-12),rows=[],checks=[];
const check=(id,pass)=>checks.push({id,pass:!!pass});
// Explicit analytical test fixtures; no default or experimental-input claims.
function ring(R,t,B,E,P,n=128,angle=0){return carrierAudit({geometry:{carrier_od:2*R,carrierWall:t,carrierWidth:B,carrierHarmonics:n,carrierPi:0,carrierPo:0,carrierPressureEnds:"Open ends"},materials:{carrierE:E}},[angle,angle+pi].map(a=>({x:R*Math.cos(a),y:R*Math.sin(a),normal:P,tangent:0})));}
for(const [i,[R,t,B,E,P]] of [[100,4,50,200000,100],[150,6,80,193000,300],[200,8,100,210000,500]].entries()){
const ref=(pi/4-.5)*P*(R-t/2)**3/(E*B*t**3/12),a=ring(R,t,B,E,P),v=a.local.diameterSpread_mm;
rows.push({id:"RING-"+(i+1),method:"carrierAudit",quantity:"diameter spread",unit:"mm",inputs:{R,t,B,E,P,harmonics:128},reference:ref,app:v,error_pct:100*(v/ref-1),basis:"Castigliano analytical"});
check("ring-reference-"+i,rel(v,ref)<1e-5);check("ring-force-"+i,Math.hypot(...a.force_N)<1e-9);check("ring-linearity-"+i,rel(ring(R,t,B,E,P*2).local.diameterSpread_mm,2*v)<1e-10);check("ring-rotation-"+i,rel(ring(R,t,B,E,P,128,pi/2).local.diameterSpread_mm,v)<1e-10);check("ring-convergence-"+i,rel(v,ref)<rel(ring(R,t,B,E,P,8).local.diameterSpread_mm,ref));
}
// Independent strip quadrature; does not use production disk-moment formulas.
function seatReference(P,theta,Kf,Kr,k,ri,ro){
const dx=2*ro/4096,xs=Array.from({length:4096},(_,i)=>-ro+(i+.5)*dx),areas=xs.map(x=>2*(Math.sqrt(Math.max(0,ro*ro-x*x))-Math.sqrt(Math.max(0,ri*ri-x*x)))*dx);
function contact(beta){let lo=-k*beta*ro,hi=P/(pi*(ro*ro-ri*ri))+k*beta*ro;
function integral(p0){let f=0,m=0,a=0;for(let i=0;i<xs.length;i++){const p=Math.max(0,p0+k*beta*xs[i]);f+=p*areas[i];m+=p*areas[i]*xs[i];if(p>0)a+=areas[i];}return {f,m,a,p0};}
for(let j=0;j<45;j++){const mid=(lo+hi)/2;if(integral(mid).f>P)hi=mid;else lo=mid;}return integral((lo+hi)/2);}
let lo=0,hi=Math.abs(theta);for(let j=0;j<45;j++){const b=(lo+hi)/2,v=contact(b);if(b+v.m*(1/Kf+1/Kr)>Math.abs(theta))hi=b;else lo=b;}
const b=(lo+hi)/2,v=contact(b);return {force_N:v.f,moment_Nmm:Math.sign(theta)*v.m,maxPressure_MPa:Math.max(0,v.p0+k*b*ro),contactFraction:v.a/(pi*(ro*ro-ri*ri))};}
const P=10000,Kf=1e8,Kr=2e8,k=1000,ri=8,ro=16;
for(const [i,theta] of [0,.001,.02].entries()){
const a=transverseSeat(P,theta,Kf,Kr,k,ri,ro),b=seatReference(P,theta,Kf,Kr,k,ri,ro);
rows.push({id:"SEAT-"+(i+1),method:"transverseSeat",quantity:"peak pressure",unit:"MPa",inputs:{P,theta,Kf,Kr,k,ri,ro},reference:b.maxPressure_MPa,app:a.maxPressure_MPa,error_pct:100*(a.maxPressure_MPa/b.maxPressure_MPa-1),contactFraction:a.contactFraction,detail:{production:a,independent:b},basis:"independent strip quadrature"});
check("seat-force-"+i,rel(a.force_N,P)<1e-10&&rel(b.force_N,P)<1e-8);check("seat-angle-"+i,Math.abs(a.angleResidual_rad)<1e-10);check("seat-pressure-"+i,rel(a.maxPressure_MPa,b.maxPressure_MPa)<1e-3&&a.minPressure_MPa>=0);check("seat-moment-"+i,Math.abs(a.moment_Nmm-b.moment_Nmm)<Math.max(1,Math.abs(b.moment_Nmm)*1e-3));check("seat-area-"+i,Math.abs(a.contactFraction-b.contactFraction)<.003);}
const s=transverseSeat(P,.02,Kf,Kr,k,ri,ro),rev=transverseSeat(P,-.02,Kf,Kr,k,ri,ro);
check("seat-lift-off",!s.fullContact&&s.contactFraction<1&&s.minPressure_MPa===0);check("seat-reversal",Math.abs(s.moment_Nmm+rev.moment_Nmm)<1e-8&&s.maxPressure_MPa===rev.maxPressure_MPa);check("seat-zero-force",transverseSeat(0,.02,Kf,Kr,k,ri,ro).contactFraction===0);
// Prescribed section actions (not assembly loads); independently integrate the curved neutral axis.
for(const [i,[d,N,V,M,curved]] of [[16,5000,1000,20000,true],[16,5000,2000,30000,false],[12,5000,2000,30000,false]].entries()){
const A=pi*d*d/4,I=pi*d**4/64,r=60,a=d/2,root=12,m={els:[{i:0,j:1,d,A,I}],arc:curved?[0,1]:[],root,r};
const key=curved?"crown":d===root?"thread":"shank",out=sectionChecks({geometry:{sectionData:null},materials:{Sm:150}},m,{},[],[],[{i:0,j:1,N,V,M1:M,M2:M}])[key];
let inv=0,ar=0;const dx=2*a/16384;for(let j=0;j<16384;j++){const x=-a+(j+.5)*dx,dA=2*Math.sqrt(a*a-x*x)*dx;inv+=dA/(r+x);ar+=dA;}
const rn=ar/inv,ec=r-rn,coef=curved?Math.max(Math.abs(rn/(r-a)-1),Math.abs(rn/(r+a)-1))/(A*ec):a/I,ref=Math.hypot(Math.abs(N)/A+Math.abs(M)*coef,Math.sqrt(3)*4*Math.abs(V)/(3*A));
rows.push({id:"SECTION-"+(i+1),method:"sectionChecks",quantity:key+" nominal elastic stress",unit:"MPa",inputs:{d,N,V,M,r,studyStress_MPa:150},reference:ref,app:out.stress_MPa,error_pct:100*(out.stress_MPa/ref-1),basis:"independent nominal section action"});check("section-"+key,rel(out.stress_MPa,ref)<1e-5);}
// C02 member beam: use the real corotational beam law, comparing small-displacement cantilever tip reactions.
const beam=new Function("const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));"+get("beam","coulomb")+";return beam")();
for(const [i,[L,E,b,h,F]] of [[500,200000,40,60,100],[750,193000,50,80,200],[1000,210000,60,100,300]].entries()){
 const A=b*h,I=b*h**3/12,delta=F*L**3/(3*E*I),theta=F*L**2/(2*E*I),a=beam([0,0,0],[L,delta,theta],{L,E,A,I,d:h,phi:0});
 const app=Math.abs(a.f[4]),ref=F;
 rows.push({id:"M1-"+(i+1),method:"RG.beam",quantity:"cantilever tip reaction",unit:"N",inputs:{L,E,b,h,F,delta,theta},reference:ref,app,error_pct:100*(app/ref-1),basis:"Euler–Bernoulli small-displacement comparison",detail:{rootMoment_Nmm:Math.abs(a.m1),referenceMoment_Nmm:F*L,tipMoment_Nmm:a.m2}});
 check("m1-reaction-"+i,rel(app,ref)<.01);check("m1-moment-"+i,rel(Math.abs(a.m1),F*L)<.001);check("m1-tip-moment-"+i,Math.abs(a.m2)/(F*L)<.001);
}
// Published measured composite ring stiffness. Supplier modulus reported by source, NOT fitted Table 8 modulus.
// Source D convention is ambiguous; primary uses reported mean-diameter convention, alternate D as outer.
for(const [i,[specimen,D,t,measured]] of [["1st 2",6.004,.250,172],["1N",5.996,.263,220],["1S",6.007,.272,237]].entries()){
 const inch=25.4,lbf=4.4482216152605,ksi=6.894757293168,E=451*ksi,P=lbf,B=2*inch,wall=t*inch;
 const evalStiffness=od=>{const R=od/2,a=ring(R,wall,B,E,P);return P/(-2*a.local.radialMin_mm)*inch/lbf;};
 const app=evalStiffness((D+t)*inch),alternate=evalStiffness(D*inch);
 rows.push({id:"CORNELL-"+(i+1),method:"carrierAudit",quantity:"loaded diameter stiffness",unit:"lbf/in",inputs:{specimen,D_in:D,wall_in:t,width_in:2,supplier_E_ksi:451,force_lbf:1},reference:measured,app,error_pct:100*(app/measured-1),basis:"Conditional physical comparison — composite, mean-D interpretation",source:"https://bpb-us-w2.wpmucdn.com/sites.coecis.cornell.edu/dist/a/38/files/2019/07/Ring-Comp-Test-9-2-11.pdf",locator:"§1, §5, Tables 6–7",detail:{outerDiameterInterpretation:alternate,unitWidthSensitivity:app/2,scope:"Nonuniform composite wall, reported supplier modulus; source Eq 1 omits specimen width. Explicit 2 inch physical width, 1 inch sensitivity only. Not steel shell or fitted modulus; no accuracy pass."}});
 check("cornell-finite-"+i,Number.isFinite(app)&&app>0&&alternate>app);check("cornell-no-fit-"+i,rows.at(-1).inputs.supplier_E_ksi===451);
}

// Steel-ring physical strain: 2024 calibration experiment, Table 2; use source's
// independently declared nominal E trial (200 GPa), not E inferred from these gauges.
// Read-only instrumentation in this benchmark copy captures the existing signed inner
// surface expression at theta=0. Production worker and its original outputs are unchanged.
const orig=get("carrierAudit","sectionChecks");
const start="function carrierAudit(c,contacts){",anchor="if(out.pressure){const si=",end="return out;\n}";
if(!orig.includes(start)||!orig.includes(anchor)||!orig.includes(end))throw Error("Ring observation anchors changed");
const observed=new Function(orig.replace(start,start+"let gaugeAtLoadAxis=null;").replace(anchor,"if(i===0)gaugeAtLoadAxis=N/ar-M/z;"+anchor).replace(end,"return {...out,gaugeAtLoadAxis};\n}")+";return carrierAudit")();
const steelCases=[["A","MP1",88,119],["A","MP2",88,118],["A","MP3",93.8,127],["B","MP1",94,125],["B","MP2",96,128],["B","MP3",92,122]];
for(const P of [12000,16000]){
 const E=200000,R=600,t=55,B=200,g={geometry:{carrier_od:2*R,carrierWall:t,carrierWidth:B,carrierHarmonics:128,carrierPi:0,carrierPo:0,carrierPressureEnds:"Open ends"},materials:{carrierE:E}};
 const contacts=[{x:R,y:0,normal:P,tangent:0},{x:-R,y:0,normal:P,tangent:0}],raw=carrierAudit(g,contacts),{gaugeAtLoadAxis,...rest}=observed(g,contacts);
 check("steel-read-only-"+P,JSON.stringify(raw)===JSON.stringify(rest));
 const app=gaugeAtLoadAxis/E*1e6;
 check("steel-inner-surface-"+P,app>0&&raw.local.peakAngle_deg===0&&gaugeAtLoadAxis<=raw.local.peakContactHoop_MPa);
 for(const [ring,mp,m12,m16] of steelCases){
  const ref=P===12000?m12:m16;
  rows.push({id:"STEEL-"+ring+"-"+mp+"-"+P/1000,method:"carrierAudit",quantity:"inner hoop strain at load axis",unit:"µε",inputs:{ring,mp,P_N:P,outerRadius_mm:R,innerRadius_mm:R-t,width_mm:B,E_MPa:E,harmonics:128},reference:ref,app,error_pct:100*(app/ref-1),basis:"Conditional physical — steel ring, nominal modulus and bridge assumption",source:"https://dirros.openscience.si/Dokument.php?id=27112&lang=eng",locator:"§2.3, Table 2, Eq. 10–12",detail:{signedInnerHoop_MPa:gaugeAtLoadAxis,sourceNominalE_GPa:200,sourceFEAAt16kN_microstrain:144,sourceAnalyticalAt16kN_microstrain:152,scope:"Two actual rings, three gauges rotated to load axis at two loads. E=200 GPa is source trial, not measured tensile modulus. Source bridge conversion assumes uniaxial hoop strain with transverse Poisson strain. No fit, no saddle or 3D shell capacity."}});
 }
}
check("steel-linear-load",rel(rows.find(r=>r.id==="STEEL-A-MP1-16").app/rows.find(r=>r.id==="STEEL-A-MP1-12").app,16/12)<1e-10);
check("steel-source-no-fit",rows.filter(r=>r.id.startsWith("STEEL-")).every(r=>r.inputs.E_MPa===200000&&r.basis.startsWith("Conditional physical")));

check("general-finite",rows.every(r=>Number.isFinite(r.error_pct)));check("general-unique-ids",new Set(rows.map(r=>r.id)).size===rows.length);
return {schema:"PU-A1-mechanism-verification-1",scope:"Independent component verification plus conditional composite ring comparisons; no physical assembly or fracture validation",rows,checks,passed:checks.filter(c=>c.pass).length,total:checks.length};
}

const evidenceRegister={
  "methods": [
    {
      "mechanism": "C01 analytical slip",
      "method": "frictionReference / empiricalCase",
      "url": "https://github.com/reallakshman19/3D_Converters/blob/fe86cd0e9e64758dd0b927da21e2b62d3fba2840/converters/engineering-calculations/supports/pu-a1-r10.html#L1145-L1182",
      "scope": "Four filed calculations; two configurations; no physical rotational-slip test"
    },
    {
      "mechanism": "C01 nonlinear slip / seat opening",
      "method": "evaluate / coulomb",
      "url": "https://github.com/reallakshman19/3D_Converters/blob/fe86cd0e9e64758dd0b927da21e2b62d3fba2840/converters/engineering-calculations/supports/pu-a1-r10.html#L1545-L1570",
      "scope": "Four measured band-clamp torque-slip configurations; no independently measured normal force/friction or equivalent PU-A1 fixture"
    },
    {
      "mechanism": "C02 M1 bending",
      "method": "RG.beam / empiricalCase",
      "url": "https://github.com/reallakshman19/3D_Converters/blob/fe86cd0e9e64758dd0b927da21e2b62d3fba2840/converters/engineering-calculations/supports/pu-a1-r10.html#L1325-L1330",
      "scope": "Three prescribed elastic cantilever action checks; no matched M1 measurement"
    },
    {
      "mechanism": "C03 crown / shank / thread",
      "method": "sectionChecks",
      "url": "https://github.com/reallakshman19/3D_Converters/blob/fe86cd0e9e64758dd0b927da21e2b62d3fba2840/converters/engineering-calculations/supports/pu-a1-r10.html#L1504-L1509",
      "scope": "Three nominal section action checks; Iowa observed location, not fracture prediction"
    },
    {
      "mechanism": "Hardware and seat",
      "method": "hardwareAudit / transverseSeat",
      "url": "https://github.com/reallakshman19/3D_Converters/blob/fe86cd0e9e64758dd0b927da21e2b62d3fba2840/converters/engineering-calculations/supports/pu-a1-r10.html#L1385-L1441",
      "scope": "Three pressure integrations; no matched annular seat experiment"
    },
    {
      "mechanism": "Carrier local ring",
      "method": "carrierAudit",
      "url": "https://github.com/reallakshman19/3D_Converters/blob/fe86cd0e9e64758dd0b927da21e2b62d3fba2840/converters/engineering-calculations/supports/pu-a1-r10.html#L1456-L1479",
      "scope": "Three closed-form, three composite and twelve conditional steel-ring strain comparisons; no coupled 3D saddle"
    },
    {
      "mechanism": "Carrier pressure",
      "method": "carrierAudit",
      "url": "https://github.com/reallakshman19/3D_Converters/blob/fe86cd0e9e64758dd0b927da21e2b62d3fba2840/converters/engineering-calculations/supports/pu-a1-r10.html#L1442-L1455",
      "scope": "Five published pressure-only FEA rows; no buckling claim"
    }
  ],
  "physical": [
    {
      "id": "IOWA-AH",
      "mechanism": "C03 crown",
      "method": "sectionChecks",
      "source": "https://cdn-wordpress.webspec.cloud/intrans.iastate.edu/uploads/2019/06/U-bolt_connection_loads_in_overhead_sign_supports_w_cvr.pdf",
      "locator": "Fig 12, §3.1.4",
      "observed": "1250–1750 µε installation tension, crown",
      "reason": "Approximate source narrative; retained leg forces not measured; saddle/beam fixture differs.",
      "status": "Observation only"
    },
    {
      "id": "IOWA-AV",
      "mechanism": "C03 crown",
      "method": "sectionChecks",
      "source": "https://cdn-wordpress.webspec.cloud/intrans.iastate.edu/uploads/2019/06/U-bolt_connection_loads_in_overhead_sign_supports_w_cvr.pdf",
      "locator": "Fig 17, §3.1.4",
      "observed": "≈1750 µε installation tension, crown",
      "reason": "Different vertical fixture; no measured retained leg force.",
      "status": "Observation only"
    },
    {
      "id": "IOWA-BH",
      "mechanism": "C03 crown",
      "method": "sectionChecks",
      "source": "https://cdn-wordpress.webspec.cloud/intrans.iastate.edu/uploads/2019/06/U-bolt_connection_loads_in_overhead_sign_supports_w_cvr.pdf",
      "locator": "Fig 27, §3.2.4",
      "observed": "≈1250 µε installation tension, crown",
      "reason": "Angle fixture; no measured retained leg force.",
      "status": "Observation only"
    },
    {
      "id": "IOWA-BH5",
      "mechanism": "C03 thread/shank",
      "method": "sectionChecks",
      "source": "https://cdn-wordpress.webspec.cloud/intrans.iastate.edu/uploads/2019/06/U-bolt_connection_loads_in_overhead_sign_supports_w_cvr.pdf",
      "locator": "Fig 30, §3.2.4",
      "observed": "Significant plastic deformation near 10 kip; ultimate ≈35 kip",
      "reason": "Gauge lost function at range limit; elastic section screen cannot predict plastic fracture.",
      "status": "Observation only"
    },
    {
      "id": "GROUT-1",
      "mechanism": "C01 slip",
      "method": "frictionReference / coulomb",
      "source": "https://www.mdpi.com/2077-1312/8/7/512",
      "locator": "§3.4, Table 3",
      "observed": "11 N·m installation torque; 32 kN axial slip",
      "reason": "Grouted mechanical clamp, 16 bolts, axial force; published effective coefficient inferred from same tests. Not rotational slip, not independent preload.",
      "status": "Observation only"
    },
    {
      "id": "GROUT-2",
      "mechanism": "C01 slip",
      "method": "frictionReference / coulomb",
      "source": "https://www.mdpi.com/2077-1312/8/7/512",
      "locator": "§3.4, Table 3",
      "observed": "13 N·m installation torque; 36 kN axial slip",
      "reason": "Grouted mechanical clamp, 16 bolts, axial force; published effective coefficient inferred from same tests. Not rotational slip, not independent preload.",
      "status": "Observation only"
    },
    {
      "id": "GROUT-3",
      "mechanism": "C01 slip",
      "method": "frictionReference / coulomb",
      "source": "https://www.mdpi.com/2077-1312/8/7/512",
      "locator": "§3.4, Table 3",
      "observed": "15 N·m installation torque; 44 kN axial slip",
      "reason": "Grouted mechanical clamp, 16 bolts, axial force; published effective coefficient inferred from same tests. Not rotational slip, not independent preload.",
      "status": "Observation only"
    },
    {
      "id": "SHEFFIELD-SEAT",
      "mechanism": "Nut-seat pressure",
      "method": "transverseSeat",
      "source": "https://eprints.whiterose.ac.uk/id/eprint/9172/",
      "locator": "§4.3",
      "observed": "172/120 MPa interplate peaks, without/with washer; remote average 41 MPa",
      "reason": "Plate-to-plate interface, not nut bearing face. No same-interface contact field or tilt stiffness.",
      "status": "Observation only"
    },
    {
      "id": "PITCH-BEARING",
      "mechanism": "Nut-seat pressure",
      "method": "transverseSeat",
      "source": "https://www.mdpi.com/2075-4442/13/3/129",
      "locator": "Experimental thin-film pressure sensors",
      "observed": "Published experimental interface-pressure methodology",
      "reason": "Exact comparable measured profiles and seat geometry not extracted; do not assign numeric results.",
      "status": "Source lead"
    },
    {
      "id": "DOE-SADDLE",
      "mechanism": "Carrier local shell",
      "method": "carrierAudit",
      "source": "https://digital.library.unt.edu/ark:/67531/metadc1207460/",
      "locator": "Repository abstract",
      "observed": "Axial shell discontinuity stresses near supports",
      "reason": "No matched numerical shell stress or contact footprint extracted; reduced ring not 3D shell.",
      "status": "Source lead"
    },
    {
      "id": "TORSION-A",
      "mechanism": "C01 rotational slip",
      "method": "frictionReference / coulomb",
      "source": "https://t2r2.star.titech.ac.jp/rrws/file/CTT100928923/ATD100000413/SII2025_ito_v10_revised_second.pdf",
      "locator": "§III, Table I; Fig. 6, 7, 9",
      "observed": "Untreated SUS304 shaft; 9.39 ± 0.1 N·m slip torque; 3.4 µm surface depth",
      "reason": "22 mm shaft; 7 N·m clamp screw tightening, unlined untreated band. No measured normal resultant or independent friction coefficient. Band contact is not a U-bolt pickup; no inferred app prediction.",
      "status": "Observation only"
    },
    {
      "id": "TORSION-B",
      "mechanism": "C01 rotational slip",
      "method": "frictionReference / coulomb",
      "source": "https://t2r2.star.titech.ac.jp/rrws/file/CTT100928923/ATD100000413/SII2025_ito_v10_revised_second.pdf",
      "locator": "§III, Table I; Fig. 6, 7, 9",
      "observed": "A80 blasted SUS304 shaft; 7.65 ± 0.3 N·m slip torque; 13.6 µm surface depth",
      "reason": "22 mm shaft; 7 N·m clamp screw tightening, unlined untreated band. No measured normal resultant or independent friction coefficient. Band contact is not a U-bolt pickup; no inferred app prediction.",
      "status": "Observation only"
    },
    {
      "id": "TORSION-C",
      "mechanism": "C01 rotational slip",
      "method": "frictionReference / coulomb",
      "source": "https://t2r2.star.titech.ac.jp/rrws/file/CTT100928923/ATD100000413/SII2025_ito_v10_revised_second.pdf",
      "locator": "§III, Table I; Fig. 6, 7, 9",
      "observed": "WA46 blasted SUS304 shaft; 5.7 ± 0.18 N·m slip torque; 24.27 µm surface depth",
      "reason": "22 mm shaft; 7 N·m clamp screw tightening, unlined untreated band. No measured normal resultant or independent friction coefficient. Band contact is not a U-bolt pickup; no inferred app prediction.",
      "status": "Observation only"
    },
    {
      "id": "TORSION-D",
      "mechanism": "C01 rotational slip",
      "method": "frictionReference / coulomb",
      "source": "https://t2r2.star.titech.ac.jp/rrws/file/CTT100928923/ATD100000413/SII2025_ito_v10_revised_second.pdf",
      "locator": "§III, Table I; Fig. 6, 7, 9",
      "observed": "A24 blasted SUS304 shaft; 8.33 ± 0.46 N·m slip torque; 29.74 µm surface depth",
      "reason": "22 mm shaft; 7 N·m clamp screw tightening, unlined untreated band. No measured normal resultant or independent friction coefficient. Band contact is not a U-bolt pickup; no inferred app prediction.",
      "status": "Observation only"
    },
    {
      "id": "SMIRT21-STUD",
      "mechanism": "Installation / C03",
      "method": "RG.preload / sectionChecks",
      "source": "https://repository.lib.ncsu.edu/server/api/core/bitstreams/f974b92c-7c52-4521-a81c-d7ffeb1a712a/content",
      "locator": "Paper 696, p.4, Table 1/Fig.5",
      "observed": "Eight straight studs calibrated in tension; target preload controlled within 1% between studs",
      "reason": "Strain-gauge direct tension measurement; chart/table values not recovered by screenshot; not a curved U-bolt.",
      "status": "Source lead"
    },
    {
      "id": "DOE-FEA-200",
      "mechanism": "Carrier global and local shell",
      "method": "carrierAudit",
      "source": "https://digital.library.unt.edu/ark:/67531/metadc1207460/m2/1/high_res_d/6441473.pdf",
      "locator": "Fig. 4 and Results, p.4",
      "observed": "At D/t=200, shell global stress 44% above beam theory",
      "reason": "60-in pipe, 80-ft span, welded saddle and gravity/hydrostatic loading; no corresponding local contact force field; not same physical output.",
      "status": "Published FEA scope comparison"
    },
    {
      "id": "DOE-FEA-400",
      "mechanism": "Carrier global and local shell",
      "method": "carrierAudit",
      "source": "https://digital.library.unt.edu/ark:/67531/metadc1207460/m2/1/high_res_d/6441473.pdf",
      "locator": "Fig. 4 and Results, p.4",
      "observed": "At D/t=400, shell global stress 119% above beam theory",
      "reason": "Geometry distortion beyond ordinary beam approximation; no corresponding PU-A1 contact load.",
      "status": "Published FEA scope comparison"
    },
    {
      "id": "DOE-FEA-WIDTH",
      "mechanism": "Carrier local shell",
      "method": "carrierAudit",
      "source": "https://digital.library.unt.edu/ark:/67531/metadc1207460/m2/1/high_res_d/6441473.pdf",
      "locator": "Fig. 7, p.5",
      "observed": "D/t=200: stress intensity increases by factor 1.6 from b/D=0.1 to line contact",
      "reason": "Welded saddle wrap 120°, not bare pickup; measured quantity is source FEA stress intensity, not ring hoop stress.",
      "status": "Published FEA scope comparison"
    },
    {
      "id": "SEAT-ARCHER",
      "mechanism": "Nut-seat contact",
      "method": "transverseSeat",
      "source": "https://irep.ntu.ac.uk/id/eprint/53830/1/Michael%20Welch%202024.pdf",
      "locator": "p.73, secondary discussion of Archer 2010",
      "observed": "Reported underhead/under-nut pressure concentration near hole edge",
      "reason": "Secondary source only; original three numeric pressure profiles, axial force, tilt and geometry unavailable.",
      "status": "Source lead"
    }
  ]
};
if(typeof module!=='undefined'&&module.exports)module.exports={benchmark,evidenceRegister};else globalThis.PUMechanismVerification={benchmark,evidenceRegister};
