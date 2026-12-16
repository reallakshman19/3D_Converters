export function compareRows(fixture, values) {
  return fixture.references.map(ref=>{
    const calculated = Number.isFinite(values?.[ref.key]) ? values[ref.key] : null;
    const delta = calculated === null || !Number.isFinite(ref.value) ? null : calculated-ref.value;
    const percent = delta === null || ref.value === 0 ? null : delta/Math.abs(ref.value)*100;
    const withinTarget = fixture.evidence==='Conditional physical comparison' && percent!==null ? Math.abs(delta)<=Math.abs(ref.value)*0.1+Number.EPSILON*Math.abs(ref.value) : null;
    return {...ref, calculated, delta, percent, withinTarget};
  });
}
export function checkInputs(kind, input) {
  if(['cl-split','cl-normal','cl-rotation','cl-combined','cl-local','cl-joint'].includes(kind))return; // Validated by the existing bounded solver before assembly.
  const needed=kind==='cl-pressure'?['ri','ro','E','nu','pi','po','nt','nr']:['ri','ro','B','E','nu','nr','nt','P','patch_deg','pressure'];
  if (needed.some(key=>!Number.isFinite(input[key]))) throw Error('Enter finite values for all required fields.');
  if (!(0<input.ri && input.ri<input.ro && input.E>0 && input.nu>-1 && input.nu<0.5)) throw Error('Check radii and elastic constants.');
  if (!Number.isInteger(input.nt) || !Number.isInteger(input.nr) || input.nt>256 || input.nr>24) throw Error('Use integer mesh counts within 256 circumferential × 24 radial.');
  if(kind==='pu-platen' && (!['plane-stress','plane-strain'].includes(input.mode)||!(input.B>0)||input.P<0||input.pressure<0||input.patch_deg<0||input.patch_deg>90||input.nr<2||input.nt<4)) throw Error('Check platen load, thickness, pressure, material mode and mesh.');
}
