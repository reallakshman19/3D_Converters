# Converts the recalc output (cases.json) into tests/fixtures/branch-reinforcement-workbook-cases.json.
# Usage: python3 -I scripts/branch-reinforcement-workbook-fixture.py <outdir>/cases.json tests/fixtures/branch-reinforcement-workbook-cases.json
import json, sys
cases=json.load(open(sys.argv[1]))
labels={'C':'Dh','E':'Th_nominal','G':'Db','I':'Tb_nominal','T':'th','U':'tb','V':'Th','W':'Tb','X':'Tr','Y':'L4','Z':'d1','AA':'d2','AB':'Dreff','AC':'Treff','AD':'tc','AE':'tr_weld','AF':'X1_pad','AG':'X2_branch_weld_full','AH':'X2_branch_weld','AI':'X3_pad_weld_full','AJ':'X3_pad_weld','AK':'A1','AL':'A2','AM':'A3','AN':'A4','AP':'A2_A3_A4','O':'adequate'}
out=[]
for c in cases:
    g=c['globals']; G=c['globalsComputed']; v=c['values']; nh,thn,nb,tbn,beta,dr,trn=c['input']
    def tol(prefix,p,a):
        return {f'{prefix}MillTolerancePercent':p} if p is not None else {f'{prefix}MillToleranceThickness':a or 0}
    inp={'designPressure':g['P']/10,
      'headerOutsideDiameter':v['C'],'headerNominalThickness':v['E'],'headerAllowableStress':G['Sh'],'headerQualityFactor':g['Eh'],'headerWeldStrengthFactor':g['Wh'],'headerCoefficientY':g['Yh'],'headerCorrosionAllowance':g['c1h'],**tol('header',g['c2h'],g['c3h']),
      'branchOutsideDiameter':v['G'],'branchNominalThickness':v['I'],'branchAllowableStress':G['Sb'],'branchQualityFactor':g['Eb'],'branchWeldStrengthFactor':g['Wb'],'branchCoefficientY':g['Yb'],'branchCorrosionAllowance':g['c1b'],**tol('branch',g['c2b'],g['c3b']),
      'branchAngle':beta,'weldAreaBasis':'CODE_MINIMUM_328_5_4'}
    if dr:
        inp.update({'padOutsideDiameter':dr,'padNominalThickness':trn,'padAllowableStress':G['Sh'],**tol('pad',g['c2h'],g['c3h'])})
    exp={labels[k]:(v[k]=='YES' if k=='O' else v[k]) for k in labels}
    out.append({'id':f"{c['set']}_R{c['row']}",'source':'ORIGINAL_FILLED_CASE' if c['set']=='S0_original' else 'WORKBOOK_RECALCULATED',
      'workbookInputs':{'NPS_header':nh,'header_wall':thn,'NPS_branch':nb,'branch_wall':tbn,'beta_deg':beta,'Dr':dr,'Tr_nominal':trn,
         'P_bar_g':g['P'],'T_C':g['T'],'Sh_ksi':g['Sh'],'Sb_ksi':g['Sb'],'Eh':g['Eh'],'Eb':g['Eb'],'Wh':g['Wh'],'Wb':g['Wb'],'Yh':g['Yh'],'Yb':g['Yb'],'c1h':g['c1h'],'c1b':g['c1b'],'c2h_pct':g['c2h'],'c2b_pct':g['c2b'],'c3h_mm':g['c3h'],'c3b_mm':g['c3b']},
      'inputs':inp,'expected':exp})
doc={'source':{'workbook':'CRF-4-1 (public) Stress tool box/Branch Pipe Reinforcement/PEC-EN-VSS-L-3478(1).xlsx','sheet':'Appendix 1. Calculation','document':'PEC-EN-VSS-L-3478 Rev 0 (validated spreadsheet, ASME B31.3 304.3.3)',
  'filledCase':'Row 35: DC-28014;S1A, 6in Sch10 header, 4in Sch10 branch at 45 deg, pad 228 x 3.4 mm, 3.5 barg, A312 316 at 115 C (19.8 ksi).',
  'recalculated':'Other rows: inputs written into the workbook yellow cells (rows 35-41, per-set globals) and recalculated by LibreOffice Calc headless from the workbook own formulas; values read back unchanged. Generator: agents/tools/branch-reinforcement-workbook-recalc.py.',
  'stressConversion':'Workbook converts ksi to MPa as ksi/145*1000; inputs below carry the workbook MPa value.',
  'outsideScope':'Rows marked expectOutsideScope compute in the workbook (no guard) but fail B31.3 304.3.1(b) (Dh/Th >= 100 needs Db/Dh < 0.5); the calculation refuses them.'},
  'cases':out}
for c in out:
    Th=c['expected']['Th']; Dh=c['expected']['Dh']; Db=c['expected']['Db']
    c['expectOutsideScope']= (Dh/Th>=100 and Db/Dh>=0.5) or (Dh/Th<100 and Db/Dh>1)
json.dump(doc,open(sys.argv[2],'w'),indent=1)
print(len(out), sum(c['expectOutsideScope'] for c in out))
