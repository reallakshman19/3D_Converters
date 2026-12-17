"""Independent dual support optimization of the actual Node receipt."""
import json, math, pathlib, subprocess
from scipy.optimize import minimize_scalar
root=pathlib.Path(__file__).resolve().parents[1]
r=json.loads(subprocess.check_output(['node',str(root/'tests/cl-a1-emp06-completeness.test.mjs')],text=True));errors=[]
for c in r['receipt']:
    R=max(c['radii']);x=abs(c['F']);y=abs(c['T'])/R
    def support(t):return sum(C*math.hypot(math.cos(t),rr/R*math.sin(t)) for C,rr in zip(c['capacity'],c['radii']))
    def u(t):return (x*math.cos(t)+y*math.sin(t))/support(t)
    q=minimize_scalar(lambda t:-u(t),bounds=(0,math.pi/2),method='bounded',options={'xatol':1e-14})
    ref=max(u(0),u(math.pi/2),-q.fun);errors.append(abs(ref-c['u']));assert abs(ref-c['u'])<1e-10
print(json.dumps({'independentDualCases':len(errors),'maxAbsoluteUtilizationError':max(errors)},indent=2))
