import re
src=open('@TOOLS@/bl/tex_east.py').read(); exec(src[:src.index('# engraved scrollwork')])
_sv=save; from numpy import *; save=_sv
# worn bone: soft cloudy stain, fine pores, hairline cracks
rs=random.RandomState(12); gy,gx=mgrid[0:N,0:N]; wx=noise(7)*7; wy=noise(7)*7; pts=rs.rand(46,2)*N; D1=full((N,N),1e9); D2=D1.copy()
for p in pts:
    dx=abs(gx+wx-p[0])%N; dx=minimum(dx,N-dx); dy=abs(gy+wy-p[1])%N; dy=minimum(dy,N-dy); d=sqrt(dx*dx+dy*dy); D2=where(d<D1,D1,minimum(D2,d)); D1=minimum(D1,d)
cr=clip(1-(D2-D1)/2.6,0,1)*clip(noise(5)*.9-.15,0,1); cr=blur(cr,.6)
po=clip(noise(70)-1.7,0,1)*clip(noise(9)*.8+.3,0,1); po=blur(po,.7); st=clip(noise(5)*.5+noise(13)*.35,-1.2,1.2)
save('bone_nor',nor(-cr*1.0-po*.9+noise(24)*.05+noise(90)*.012,5)); save('bone_diff',clip(.80+st*.075-cr*.42-po*.45+noise(110)*.018,0,1)); save('bone_arm',stack([clip(1-cr*.6-po*.6,0,1),clip(.62-st*.09+cr*.2,0,1),zeros((N,N))],-1)); print('OK')
