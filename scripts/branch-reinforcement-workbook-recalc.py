# Regenerates tests/fixtures/branch-reinforcement-workbook-cases.json inputs: writes cases into a copy of
# CRF-4-1 'PEC-EN-VSS-L-3478(1).xlsx' and recalculates it with LibreOffice headless.
# Usage: python3 -I scripts/branch-reinforcement-workbook-recalc.py <workbook.xlsx> <outdir>
# Then run scripts/branch-reinforcement-workbook-fixture.py on <outdir>/cases.json.
import sys, json, openpyxl, subprocess, os, shutil
src, outdir = sys.argv[1], sys.argv[2]
# Each set: globals + up to 7 rows (NPSh, Th_nom, NPSb, Tb_nom, beta, Dr, Tr_nom)
SETS = [
 dict(name='S0_original', g=dict(P=3.5,T=115,Sh=19.8,Sb=19.8,Eh=1,Eb=1,Wh=1,Wb=1,Yh=0.4,Yb=0.4,c1h=0,c1b=0,c2h=12.5,c2b=12.5,c3h=None,c3b=None),
      rows=[(6,'Sch10',4,'Sch10',45,228,3.4)]),
 dict(name='S1_cs_90deg', g=dict(P=50,T=200,Sh=20.0,Sb=20.0,Eh=1,Eb=1,Wh=1,Wb=1,Yh=0.4,Yb=0.4,c1h=3,c1b=3,c2h=12.5,c2b=12.5,c3h=None,c3b=None),
      rows=[(12,10.31,6,7.11,90,None,None),(12,10.31,8,8.18,90,None,None),(12,10.31,8,8.18,90,350,10),
            (10,9.27,10,9.27,90,None,None),(10,9.27,10,9.27,90,500,12),(24,9.53,12,10.31,60,None,None),(24,9.53,12,10.31,45,800,9.53)]),
 dict(name='S2_unequal_stress_abs_tol', g=dict(P=20,T=300,Sh=20.0,Sb=16.7,Eh=0.85,Eb=1,Wh=1,Wb=0.95,Yh=0.4,Yb=0.4,c1h=1.5,c1b=1.0,c2h=None,c2b=None,c3h=0.3,c3b=0.5),
      rows=[(16,9.53,8,8.18,90,None,None),(16,9.53,8,8.18,60,400,9.53),(16,9.53,14,9.53,90,None,None),
            (16,9.53,14,9.53,90,700,9.53),(36,12.7,10,9.27,90,None,None),(36,12.7,24,9.53,90,1000,12.7),(6,7.11,6,7.11,45,None,None)]),
 dict(name='S3_thin_wall_pads', g=dict(P=10,T=60,Sh=16.7,Sb=16.7,Eh=1,Eb=1,Wh=1,Wb=1,Yh=0.4,Yb=0.4,c1h=0,c1b=0,c2h=12.5,c2b=12.5,c3h=None,c3b=None),
      rows=[(24,6.35,12,4.57,90,None,None),(24,6.35,12,4.57,90,500,20),(24,6.35,12,4.57,90,700,6.35),
            (30,7.92,14,6.35,75,600,25),(4,3.05,2,2.77,90,None,None),(8,3.76,6,3.4,60,230,30),(20,6.35,16,6.35,90,650,6.35)]),
dict(name='S4_weld_trim_sb_gt_sh', g=dict(P=15,T=100,Sh=17.3,Sb=20.0,Eh=1,Eb=1,Wh=1,Wb=1,Yh=0.4,Yb=0.4,c1h=0,c1b=0,c2h=12.5,c2b=12.5,c3h=None,c3b=None),
      rows=[(12,10.31,8,8.18,90,400,10),(12,6.35,6,6.35,90,300,12),(10,9.27,8,8.18,90,None,None),(6,7.11,4,6.02,45,None,None),(12,10.31,12,10.31,45,500,10)]),
]
def setg(ws,g):
    ws['I13']=g['P']; ws['I14']=g['T']; ws['I20']=g['Sh']; ws['M20']=g['Sb']
    ws['I21']=g['Eh']; ws['M21']=g['Eb']; ws['I22']=g['Wh']; ws['M22']=g['Wb']; ws['I23']=g['Yh']; ws['M23']=g['Yb']
    ws['I26']=g['c1h']; ws['M26']=g['c1b']; ws['I27']=g['c2h']; ws['M27']=g['c2b']; ws['I28']=g['c3h']; ws['M28']=g['c3b']
os.makedirs(outdir, exist_ok=True)
allcases=[]
for s in SETS:
    wb=openpyxl.load_workbook(src)
    ws=wb['Appendix 1. Calculation']
    setg(ws,s['g'])
    for i in range(7):
        r=35+i
        for col in 'BDFHJKL': ws[f'{col}{r}']=None
        if i < len(s['rows']):
            nh,th,nb,tb,beta,dr,tr=s['rows'][i]
            ws[f'B{r}']=nh; ws[f'D{r}']=th; ws[f'F{r}']=nb; ws[f'H{r}']=tb; ws[f'J{r}']=beta; ws[f'K{r}']=dr; ws[f'L{r}']=tr
    p=os.path.join(outdir,s['name']+'_in.xlsx'); wb.save(p)
    rd=os.path.join(outdir,'recalc'); os.makedirs(rd,exist_ok=True)
    subprocess.run(['soffice','--headless','--calc','--convert-to','xlsx','--outdir',rd,p],check=True,capture_output=True)
    wv=openpyxl.load_workbook(os.path.join(rd,s['name']+'_in.xlsx'),data_only=True)['Appendix 1. Calculation']
    G={k:wv[c].value for k,c in dict(Sh='I19',Sb='M19',P='I13').items()}
    for i,row in enumerate(s['rows']):
        r=35+i
        cols='C E G I T U V W X Y Z AA AB AC AD AE AF AG AH AI AJ AK AL AM AN AO AP M N O'.split()
        vals={c:wv[f'{c}{r}'].value for c in cols}
        allcases.append(dict(set=s['name'],row=r,globals=s['g'],globalsComputed=G,input=row,values=vals))
json.dump(allcases,open(os.path.join(outdir,'cases.json'),'w'),indent=1,default=str)
print(len(allcases))
