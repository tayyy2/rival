import sys;sys.path.insert(0,'@TOOLS@/bl')
from looks_elem import *
for n in ('sports_female_01','sports_female_02','female_adult_04','female_adult_07','sports_male_01','male_adult_10'):
    f=WP._Fighter(n); E=uvpoint(f,.569,.7125)[0]; F=f.F['head']; h=f.P[F].reshape(-1,3); print('DBG',n,'eye',E.round(3),'Head',f.J['Head'].round(3),'Neck',f.J['Neck'].round(3),'top',h[:,2].max().round(3),'len',(f.J['Head'][2]-f.J['Spine2'][2]).round(3), 'sh',f.J['L_UpperArm'].round(3))
