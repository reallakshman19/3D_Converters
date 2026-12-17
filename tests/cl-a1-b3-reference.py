"""Independent nonlinear numerical reference for CL-A1 B3.
Reuses the same assembled geometry, initial installed state and K, not the
production residual, Newton implementation, return mapping, or outer cap loop.
Solves the simultaneous pressure-dependent Coulomb equations by SciPy hybrid
root with a nonsymmetric analytical Jacobian. This is a discrete-model
cross-check, not independent geometry/constitutive validation or 3D FEA.
"""
import json, pathlib, subprocess, sys
import numpy as np
from scipy.optimize import root
KEYS=['Fx','Fy','Fz','Mx','My','Mz']
def rows(entries,n):
    v=np.zeros(n)
    for i,c in entries:v[i]+=c
    return v

def solve_case(case):
    m=case['m'];n=m['nd'];beam=m['beam'];R=m['radius'];free=np.array(sorted(set(range(n))-set(m['fixed'])))
    K=np.array(m['K']);K=K[np.ix_(free,free)];u=np.array(m['u'])[free];patches=m['patches'];P=len(patches)
    A=np.array([rows(p['radial'],n)[free] for p in patches]);B=np.array([[rows(p[k],n)[free] for k in ['axial','tangent']] for p in patches]);
    kn=np.array([p['k'] for p in patches]);kt=np.array([p['kt'] for p in patches]);mu=np.array([p['mu'] for p in patches]);gap=np.array([p['gap']+p['change'] for p in patches]);base=np.array([p['base'] for p in patches]);
    elements=[(t['c'],t['k'],t['offset']) for t in m['toes']]+[(b['c'],b['k'],b['locked']-b['loss']) for b in m['bolts']];C=np.array([rows(c,n)[free] for c,k,o in elements]);ks=np.array([k for c,k,o in elements]);off=np.array([o for c,k,o in elements]);
    diag=np.diag(K)+np.sum(kn[:,None]*A*A,axis=0)+np.sum(kt[:,None,None]*B*B,axis=(0,1))+np.sum(ks[:,None]*C*C,axis=0)
    scale=np.sqrt(np.maximum(diag,1));history=np.zeros((P,2));norms=np.where((free<beam)&(free%3==2)|(free>=beam)&((free-beam)%6>=3),R,1)
    max_disp=max_normal=max_q=max_hist=max_res=0.;count=0
    for step in case['production']['path']:
        f=np.zeros(n);f[beam+6:beam+12]=[step['requestedWrench'][k] for k in KEYS];f=f[free]
        def evaluate(v,jac=False):
            d=A@v-gap;N=kn*np.maximum(d,0);cap=mu*N
            c=C@v+off;bolt=ks*np.maximum(c,0)
            rel=np.einsum('pji,i->pj',B,v)-base-history
            mag=np.linalg.norm(rel,axis=1);q=rel*kt[:,None];qnorm=kt*mag;outside=qnorm>cap
            q[outside]=rel[outside]*np.divide(cap[outside],mag[outside],out=np.zeros(np.count_nonzero(outside)),where=mag[outside]>0)[:,None]
            residual=K@v-f+A.T@N+C.T@bolt+np.einsum('pji,pj->i',B,q)
            if not jac:return residual,N,q,rel
            H=K+A.T@((kn*(d>0))[:,None]*A)+C.T@((ks*(c>0))[:,None]*C)
            for i in range(P):
                if cap[i]<=0:continue
                if not outside[i]:H+=kt[i]*B[i].T@B[i]
                elif mag[i]>0:
                    direction=rel[i]/mag[i];H+=B[i].T@((cap[i]/mag[i])*(np.eye(2)-np.outer(direction,direction)))@B[i]
                    H+=np.outer(B[i].T@direction,mu[i]*kn[i]*A[i])
            return residual,H
        def fun(y):return evaluate(y/scale)[0]/scale
        def jac(y):return evaluate(y/scale,True)[1]/scale[:,None]/scale[None,:]
        result=root(fun,u*scale,jac=jac,method='hybr',options={'xtol':1e-10,'maxfev':600})
        candidate=result.x/scale;res,N,q,rel=evaluate(candidate);err=float(np.max(np.abs(res)/norms));max_res=max(max_res,err)
        if err>.02:return {'name':case['name'],'mesh':case['mesh'],'passed':False,'step':count,'residual':err,'reason':str(result.message)}
        u=candidate;history=history+rel-q/kt[:,None]
        allu=np.zeros(n);allu[free]=u;reference=allu[beam+6:beam+12];prod=step['patches'];
        max_disp=max(max_disp,float(np.max(np.abs(reference-np.array(step['referenceDisplacement']))*np.array([1,1,1,R,R,R]))))
        max_normal=max(max_normal,float(np.max(np.abs(N-[p['normal'] for p in prod]))));max_q=max(max_q,float(np.max(np.abs(q-np.array([p['force'] for p in prod])))));max_hist=max(max_hist,float(np.max(np.abs(history-np.array([p['plasticSlip'] for p in prod])))));count+=1
    passed=case['production']['status']=='conditional' and max_disp<1e-4 and max_normal<.15 and max_q<.15 and max_hist<1e-4
    return {'name':case['name'],'mesh':case['mesh'],'passed':bool(passed),'steps':count,'maxResidualNEquivalent':max_res,'maxReferenceDispMmEquivalent':max_disp,'maxPatchNormalErrorN':max_normal,'maxPatchTractionErrorN':max_q,'maxHistoryErrorMm':max_hist}
if __name__=='__main__':
    raw=subprocess.check_output(['node',str(pathlib.Path(__file__).with_name('cl-a1-b3-reference-input.mjs'))])
    records=json.loads(raw);receipts=[]
    for c in records:
        r=solve_case(c);receipts.append(r);print(json.dumps(r),file=sys.stderr,flush=True)
    print(json.dumps({'cases':len(receipts),'passed':sum(r['passed'] for r in receipts),'method':'SciPy hybrid simultaneous nonlinear residual/Jacobian; shared assembled model and installation only','receipts':receipts}))
    sys.exit(0 if all(r['passed'] for r in receipts) else 1)
