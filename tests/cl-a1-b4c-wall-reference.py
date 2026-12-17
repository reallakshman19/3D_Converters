"""Independent high-order B-spline Galerkin reference for the explicitly stated
linear modal wall energy. Does not use production interpolation/condensation.
Not full 3D shell or measured validation. Requires NumPy and SciPy."""
import json, pathlib, subprocess, numpy as np
from scipy.interpolate import BSpline
from scipy.linalg import null_space, solve
from numpy.polynomial.legendre import leggauss
R=pathlib.Path(__file__).resolve().parents[1]
raw=json.loads(subprocess.check_output(['node',str(R/'tests/cl-a1-b4c-wall-reference.mjs')],cwd=R,text=True))
def solve_reference(case,spans):
    g=case['g'];n=case['n'];ends=case['ends'];breaks=case['breaks'];r=g['radius']-g['pipeThickness']/2;t=g['pipeThickness'];E=g['pipeE'];nu=g['pipeNu'];A=E*t/(1-nu**2);D=E*t**3/(12*(1-nu**2));ro=g['radius'];ri=ro-t;C=ro/E*((ro**2+ri**2)/(ro**2-ri**2)-nu)
    # High-order independent global spline spaces; retain physically admissible
    # continuity at the point loads, not the production C1/C0 element basis.
    def basis(degree,continuity):
        interior=[]
        for j in range(3):
            interior.extend(np.linspace(breaks[j],breaks[j+1],spans+1)[1:-1]);
            if j<2:interior.extend([breaks[j+1]]*(degree-continuity))
        knots=[breaks[0]]*(degree+1)+interior+[breaks[-1]]*(degree+1)
        return BSpline(knots,np.eye(len(knots)-degree-1),degree,extrapolate=False)
    bw=basis(5,2);bv=basis(4,0) if n else None;sw=bw.c.shape[0];sv=bv.c.shape[0] if n else 0;nd=sw+2*sv
    p,w=leggauss(7);grid=np.unique(np.concatenate([np.linspace(breaks[j],breaks[j+1],spans+1) for j in range(3)]));x=((grid[1:]+grid[:-1])[:,None]/2+(grid[1:]-grid[:-1])[:,None]/2*p).ravel();wt=((grid[1:]-grid[:-1])[:,None]/2*w).ravel();M=len(x)
    def block(v,which):
        z=np.zeros((len(v),nd));i=0 if which=='w' else sw if which=='v' else sw+sv;z[:,i:i+v.shape[1]]=v;return z
    W=block(bw(x),'w');Wx=block(bw(x,1),'w');Wxx=block(bw(x,2),'w')
    def product(a,b):return a.T@(wt[:,None]*b)
    if n:
        V=block(bv(x),'v');Vx=block(bv(x,1),'v');U=block(bv(x),'u');Ux=block(bv(x,1),'u');ex=Ux;et=(W+n*V)/r;shear=Vx-n*U/r;kx=-Wxx;kt=(n*n*W+n*V)/r**2;twist=(Vx+2*n*Wx)/r
        membrane=product(ex,ex)+product(et,et)+nu*(product(ex,et)+product(et,ex))+(1-nu)/2*product(shear,shear)
        bending=product(kx,kx)+product(kt,kt)+nu*(product(kx,kt)+product(kt,kx))+(1-nu)/2*product(twist,twist)
        K=np.pi*r*(A*membrane+D*bending)
    else:K=2*np.pi*ro/C*product(W,W)+2*np.pi*r*D*product(Wxx,Wxx)
    f=np.zeros(nd);rows=[];constraints=[]
    for x0 in breaks[1:3]:
        rows.append(block(bw([x0]),'w')[0]);
        if n:rows.extend([block(bv([x0]),'v')[0],block(bv([x0]),'u')[0]])
    P=np.array(rows);f=P.T@np.array(case['force'])
    for x0,end in zip([breaks[0],breaks[-1]],ends):
        if end=='clamped':
            constraints.extend([block(bw([x0]),'w')[0],block(bw([x0],1),'w')[0]])
            if n:constraints.extend([block(bv([x0]),'v')[0],block(bv([x0]),'u')[0]])
    Z=null_space(np.array(constraints)) if constraints else np.eye(nd);k=Z.T@K@Z;scale=np.sqrt(np.diag(k));q=solve(k/scale[:,None]/scale[None,:],Z.T@f/scale,assume_a='pos')/scale;u=Z@q
    return P@u,float(f@u/2)
results=[]
for case in raw:
    a,ea=solve_reference(case,16);b,eb=solve_reference(case,24);refinement=float(np.linalg.norm(a-b)/np.linalg.norm(b));errors=[float(np.linalg.norm(np.array(r['displacement'])-b)/np.linalg.norm(b)) for r in case['results']];energyErrors=[abs(r['energy']-eb)/abs(eb) for r in case['results']]
    row={'thickness':case['g']['pipeThickness'],'harmonic':case['n'],'ends':case['ends'],'reference':b.tolist(),'referenceEnergy':eb,'referenceRefinement':refinement,'errors':errors,'energyErrors':energyErrors,'production':case['results']};results.append(row);print(row['thickness'],row['harmonic'],errors,refinement,flush=True)
    assert refinement<.005 and errors[-1]<.05 and energyErrors[-1]<.05,row
out={'scope':'Linear modal energy, point contact stations; independent quintic/quartic B-spline Galerkin, not full 3D shell', 'cases':results,'maxFineDisplacementError':max(r['errors'][-1] for r in results),'maxFineEnergyError':max(r['energyErrors'][-1] for r in results),'maxReferenceRefinement':max(r['referenceRefinement'] for r in results)}
(R/'b4c-wall-reference.json').write_text(json.dumps(out,indent=2));print(json.dumps({k:v for k,v in out.items() if k!='cases'}))
