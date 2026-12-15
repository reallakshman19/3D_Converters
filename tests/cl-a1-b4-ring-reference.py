"""Independent extensible circular beam FE reference, not an axial shell model.
Chord beam stiffness and nodal radial loads, rigid motions removed by constraints.
"""
import json, numpy as np
from scipy.sparse import lil_matrix, bmat, csc_matrix
from scipy.sparse.linalg import spsolve
from pathlib import Path
R=100.;E=200000.;b=50.;p=.001

def solve(t,h,N):
    r=R-t/2; A=b*t; I=b*t**3/12
    th=np.arange(N)*2*np.pi/N; xy=r*np.column_stack((np.cos(th),np.sin(th))); K=lil_matrix((3*N,3*N)); f=np.zeros(3*N)
    for j in range(N):
        k=(j+1)%N; dx=xy[k]-xy[j]; L=np.linalg.norm(dx); c,s=dx/L; ka=E*A/L; kb=E*I/L**3
        T=np.array([[c,s,0,0,0,0],[-s,c,0,0,0,0],[0,0,1,0,0,0],[0,0,0,c,s,0],[0,0,0,-s,c,0],[0,0,0,0,0,1]])
        # Independent polynomial beam strain energy: integrate linear axial and cubic Hermite curvature.
        kl=np.zeros((6,6)); v=np.array([-1,0,0,1,0,0])/L; kl+=E*A*L*np.outer(v,v)
        for xi in [(1-1/np.sqrt(3))/2,(1+1/np.sqrt(3))/2]:
            v=np.array([0,(-6+12*xi)/L**2,(-4+6*xi)/L,0,(6-12*xi)/L**2,(-2+6*xi)/L]);kl+=E*I*L/2*np.outer(v,v)
        v=T.T@kl@T; ids=[3*j,3*j+1,3*j+2,3*k,3*k+1,3*k+2]
        for ii,a in enumerate(ids):
            for jj,d in enumerate(ids):K[a,d]+=v[ii,jj]
        f[3*j:3*j+2]=-p*R*b*2*np.pi/N*np.cos(h*th[j])*xy[j]/r
    C=np.zeros((3,3*N));C[0,::3]=1;C[1,1::3]=1;C[2,::3]=-xy[:,1]/r;C[2,1::3]=xy[:,0]/r;C[2,2::3]=1
    C/=N
    M=bmat([[K.tocsc(),csc_matrix(C.T)],[csc_matrix(C),None]],format='csc'); q=spsolve(M,np.r_[f,[0,0,0]]); u=q[:3*N].reshape(N,3)
    w=np.sum(u[:,:2]*xy/r,axis=1); a=2*np.dot(w,np.cos(h*th))/N
    ref=-p*R*b*r**3/(E*I*(h*h-1)**2)*(1+I/(A*r*r)); res=np.max(np.abs(K.tocsr()@q[:3*N]+C.T@q[3*N:]-f));return dict(segments=N,amplitude=a,errorPercent=100*abs(a-ref)/abs(ref),expected=ref,residual=res)
rows=[]
for t in [2.,5.,8.,10.]:
    for h in [2,3,4]:
        meshes=[solve(t,h,N) for N in [90,180,360]]; assert meshes[-1]['errorPercent']<.5 and meshes[-1]['residual']<.001,(t,h,meshes);rows.append(dict(thickness=t,harmonic=h,meshes=meshes))
receipt=dict(cases=len(rows),meshRuns=3*len(rows),maxFineErrorPercent=max(r['meshes'][-1]['errorPercent'] for r in rows),rows=rows)
Path('b4-ring-reference.json').write_text(json.dumps(receipt,indent=2));print(json.dumps({k:v for k,v in receipt.items() if k!='rows'}))
