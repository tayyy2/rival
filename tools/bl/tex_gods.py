src=open('@TOOLS@/bl/tex_east.py').read(); exec(src[:src.index('# engraved scrollwork')])
_sv=save; from numpy import *; save=_sv
gy,gx=mgrid[0:N,0:N]
def vor(n,seed,warp=0,ws=6):
    rs_=random.RandomState(seed); pts=rs_.rand(n,2)*N; wx=noise(ws)*warp; wy=noise(ws)*warp; D1=full((N,N),1e9); D2=D1.copy(); I=zeros((N,N),int)
    for i,p in enumerate(pts):
        dx=abs(gx+wx-p[0])%N; dx=minimum(dx,N-dx); dy=abs(gy+wy-p[1])%N; dy=minimum(dy,N-dy); d=sqrt(dx*dx+dy*dy); c=d<D1; D2=where(c,D1,minimum(D2,d)); I=where(c,i,I); D1=minimum(D1,d)
    return D1,D2,I
st3=lambda c,k:array(c)[None,None]*k[...,None]
# water light: thin bright net over deep water
a,b,_=vor(34,3,13); c,d,_=vor(60,8,10); e1=clip(1-(b-a)/9,0,1)**2.2; e2=clip(1-(d-c)/6,0,1)**2.4*.5; L=clip(blur(maximum(e1,e2),1.1)*1.15,0,1); dp=clip(.5+noise(4)*.16,0,1)
save('caustic_diff',clip(st3((.03,.20,.27),.75+.5*dp)+st3((.42,1.,.95),L),0,1)); save('caustic_nor',nor(blur(L,2)*.6+noise(10)*.05,4)); save('caustic_arm',stack([ones((N,N)),full((N,N),.34)+.1*dp,zeros((N,N))],-1))
# rough stone with chips and cracks
a,b,I=vor(26,5,16); cr=clip(1-(b-a)/3.2,0,1)*clip(noise(4)*.8+.35,0,1); a2,b2,I2=vor(150,6,7,14); tone=random.RandomState(2).rand(200)[I2]; h=noise(8)*.35+noise(20)*.22+noise(60)*.10+tone*.30-cr*1.1
save('rock_nor',nor(blur(h,.8),4.5)); save('rock_diff',clip(.60+noise(6)*.05+tone*.09+noise(50)*.045-cr*.36,0,1)[...,None]*array([1.,.98,.94])); save('rock_arm',stack([clip(1-cr*.6,0,1),clip(.86+noise(20)*.03,0,1),zeros((N,N))],-1))
# moss: tufted clumps
a,b,_=vor(210,9,5,12); a2,b2,_=vor(900,10,3,20); h=clip(1-a/26,0,1)**.7*.8+clip(1-a2/12,0,1)*.45+noise(100)*.05; g=clip(h/1.2,0,1)
save('moss_nor',nor(blur(h,.7),5)); save('moss_diff',clip(st3((.42,.46,.30),.35+.0*g)+st3((.62,.74,.34),g**1.3)+st3((.2,.16,.02),clip(noise(5)*.3,0,1)),0,1)); save('moss_arm',stack([clip(.4+.6*g,0,1),full((N,N),.95),zeros((N,N))],-1)); print('OK')
