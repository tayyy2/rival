import sys;sys.path.insert(0,'@TOOLS@/bl')
from east_parts import *
np.set_printoptions(precision=3,suppress=True)
for m in ('sports_male_01','sports_female_02','male_adult_09','female_adult_07'):
    f=Fighter(m); print('DBG',m); 
    for n,u,v in (('eyeR',.431,.7125),('eyeL',.569,.7125),('nose',.5,.645),('mouth',.5,.592),('chin',.5,.515),('browC',.5,.765),('fore',.5,.83),('hair',.5,.87),('earR',.22,.65),('neckF',.5,.40)): print(n,uvpoint(f,u,v)[0],end=' ')
    h=f.P[np.unique(f.F['head'])]; print('\nhead',h.min(0),h.max(0))
    for z in (1.5,1.55,1.6,1.65,1.7,1.75): q=h[np.abs(h[:,2]-z)<.012]; print(z,q[:,0].min().round(3),q[:,0].max().round(3),q[:,1].min().round(3),q[:,1].max().round(3)) if len(q) else 0
    print({k:f.J[k] for k in ('Pelvis','Spine','Spine1','Spine2','Neck','Head','L_Clavicle','L_UpperArm','L_Forearm','L_Hand','L_Thigh','L_Calf','L_Foot','L_Toe0')}); print({k:(len(v),) for k,v in f.F.items()})
