// Historical workbook section reconstruction; never a current design allowable.
const pos=v=>Number.isFinite(v)&&v>0;
const near=(a,b)=>Number.isFinite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(b));
function legacyReference(row){
 const g=row.inputs,c=row.cached;
 if(!g||!c)return {status:'CACHED_ONLY',warning:'Original input geometry not supplied; cached minima are not reconstructed.'};
 const {A,B,D,T,height,weldLeg,vertical,axial,lateral,allow,od,bandWidth,pmin,mu}=g;
 if(![A,D,T,height,weldLeg,allow,od,bandWidth].every(pos)||![B,vertical,axial,lateral,pmin,mu].every(v=>Number.isFinite(v)&&v>=0)||A<2*D||B>0&&B<T||D<T)return {status:'INVALID_INPUT',warning:'Historical section dimensions or loads invalid.'};
 const braced=B>0,throat=weldLeg/Math.sqrt(2),cx=A/2,cy=(braced?B:T)/2;
 const baseWeld=(A**3-(A-2*D)**3)/6+T/2*(A*A+(A-2*D)**2);
 const weldIy=baseWeld+(braced?(B-T)/2*((A-D+T)**2+(A-D-T)**2):0);
 const weldIx=braced?B**3/3+T*B**2+(D-T)*T*T:T**3/3+D*T*T;
 // Legacy supplementary area: unbraced 2h/√2(D+T), braced 2h/√2(2B+2D).
 const weldArea=2*throat*(braced?2*B+2*D:D+T),weldZx=throat*weldIy/cx,weldZy=throat*weldIx/cy;
 const baseIy=T*(A**3-(A-2*D)**3)/12;
 const attachmentIy=baseIy+(braced?2*T*(B-T)*(((A-D)/2)**2+T*T/12):0);
 const attachmentIx=braced?(T*B**3+(D-T)*T**3)/6:D*T**3/6;
 const attachmentArea=braced?2*(B*T+D*T-T*T):2*D*T;
 const attachmentZx=attachmentIy/cx,attachmentZy=attachmentIx/cy;
 const compressionStress=vertical/attachmentArea,longitudinalStress=axial*height/attachmentZx,circumferentialStress=lateral*height/attachmentZy;
 const wr=allow-vertical/weldArea,ar=allow-compressionStress;
 const calculated={friction:Math.PI*od*bandWidth*pmin*mu,weldAxial:wr*weldZx/height,weldLateral:wr*weldZy/height,attachmentAxial:ar*attachmentZx/height,attachmentLateral:ar*attachmentZy/height,weldZx,weldZy,weldArea,attachmentZx,attachmentZy,attachmentArea,longitudinalStress,circumferentialStress,compressionStress};
 const checks=Object.entries(calculated).map(([name,value])=>({name,value,original:c[name]??null,match:near(value,c[name])}));
 const modes=[['friction',calculated.friction/1000],['weld',Math.min(calculated.weldAxial,calculated.weldLateral)/1000],['attachment',Math.min(calculated.attachmentAxial,calculated.attachmentLateral)/1000]];
 const minimum=Math.min(...modes.map(v=>v[1]));
 return {status:'HISTORICAL_RECONSTRUCTION',braced,calculated,checks,minimum,governing:modes.filter(v=>v[1]===minimum).map(v=>v[0]),combinedStress:compressionStress+longitudinalStress+circumferentialStress,warning:'Original section assumptions and separate directional capacities; not a simultaneous six-load capacity or verified current shoe.'};
}
export {legacyReference};
