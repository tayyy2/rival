from suit import *
FULL=['torso','pauldron','arm','vambrace','tasset','thigh','greave','boot']
def valiant():
    s=Tailor('valiant','police_male_07'); suit(s,FULL); s.gloves(); s.cape('cape'); s.finish()
def warden():
    s=Tailor('warden','police_male_06'); suit(s,FULL,'bronze'); s.gloves()
    s.skirt('mail',1.0,.60,.05,fold=.006,nf=7,sim=False,off=.004); s.belt(.955,1.0,.004,mat='leather'); s.finish()
def dragoon():
    s=Tailor('dragoon','male_adult_10'); suit(s,[p for p in FULL if p not in('tasset',)],'steel'); s.gloves()
    s.skirt('scale',1.02,.52,.09,((-62,-6),(6,62),(66,118),(-118,-66),(122,238)),fold=0,sim=False,rigid=True,off=.006,hem=.009)
    s.belt(.985,1.045,.004,mat='sash',fold=.002); s.cape('cape',zbot=.72,w0=.19,w1=.27,nf=4); s.finish()
def ronin():
    s=Tailor('ronin','male_adult_09'); s.tights('tabi',.09,.7,.004); s.feet('tabi',sole='straw')
    s.kimono(zlow=.94); s.hakama(); s.belt(.93,1.03,.006,fold=.003,mat='sash'); s.limb_wrap('arm',1.35,1.95,.004,'cloth2',turns=7); s.finish()
def kensai():
    s=Tailor('kensai','female_adult_04'); s.tights('tabi',.09,.7,.004); s.feet('tabi',sole='straw')
    s.kimono(sleeve=1.35,wide=.035,drop=.03,vneck=1.24,neck=.066,bandw=.045,zlow=.94,bandend=.45); s.hakama(rx=.14,ry=.16)
    s.vest('lacquer',.018,.99,neck=.10,square=(1.255,.075),smooth=22,tris=3500); s.belt(.93,1.03,.006,fold=.002,mat='sash'); s.limb_wrap('arm',1.2,1.96,.004,'lacquer'); s.finish()
def vanguard():
    s=Tailor('vanguard','female_adult_07'); s.tights('cloth3',.09,1.0,.006); s.feet('cloth3',sole='straw'); s.kimono(sleeve=1.35,wide=.022,drop=.01,vneck=1.26,neck=.066,bandw=.04,tris=6500,bandend=.4,zlow=.95)
    s.vest('lamellar',.018,.97,neck=.10,square=(1.285,.07),smooth=22); s.board('lamellar',-.12,.80,rim='sash',off=.012); s.limb_wrap('arm',1.12,1.95,.004,'lacquer'); s.limb_wrap('leg',1.10,1.90,.008,'lacquer')
    s.skirt('lamellar',1.0,.60,.085,((-50,-3),(3,50),(54,101),(-101,-54),(105,148),(-148,-105),(152,208)),fold=0,sim=False,rigid=True,off=.006,hem=.009); s.belt(.965,1.02,.004,fold=.003,mat='sash'); s.finish()
def shinobi():
    s=Tailor('shinobi','male_adult_07'); s.tights('cloth',.09,1.0,lambda V:.010+.018*np.exp(-((V[:,2]-.56)/.10)**2),tris=5000); s.feet('cloth',sole='leather')
    s.kimono(under='mail',band='cloth2',sleeve=1.35,wide=.014,drop=.01,vneck=1.31,tris=8000); s.limb_wrap('arm',1.1,1.97,.004,'cloth2',turns=9); s.limb_wrap('leg',1.22,1.93,.003,'cloth2',turns=9)
    s.skirt('cloth',1.0,.70,.03,((-70,68),(76,284)),fold=.006,off=.004); s.belt(.93,1.03,.004,fold=.004,mat='sash'); s.cowl('sash',.078,.026,2,.02); s.belt(.968,.99,.002,mat='leather',rows=4); s.finish()
def breaker():
    s=Tailor('breaker','male_adult_05'); s.tights('cloth2',.40,1.0,.006,smooth=8); s.kimono(mat='cloth',under=None,band=None,sleeve=1.25,wide=.01,drop=.0,vneck=1.46,neck=.085,tris=7000)
    s.vest('leather',.018,.93,vneck=1.40,neck=.10,smooth=18); suit(s,['pauldron','greave','boot'],'iron_plate'); s.gloves(); s.limb_wrap('arm',1.10,1.96,.006,'leather'); s.limb_wrap('arm',1.22,1.30,.004,'sash'); s.limb_wrap('arm',1.70,1.78,.004,'sash')
    s.skirt('leather',1.0,.56,.05,tuple((k-15,k+13) for k in range(-180,180,30)),fold=0,sim=False,rigid=True,off=.006,hem=.006); s.belt(.94,1.04,.005,mat='sash'); s.buckle([0,s.front(.99)-.012,.99],.10); s.finish()
def executioner():
    s=Tailor('executioner','male_adult_20'); s.tights('cloth2',.40,1.0,.006); s.kimono(mat='cloth',under=None,band=None,sleeve=1.25,wide=.012,drop=0.,vneck=1.47,neck=.085,tris=7000)
    s.vest('leather',.018,.95,neck=.095,smooth=18); suit(s,['greave','boot'],'iron_plate'); s.gloves(); s.limb_wrap('arm',1.12,1.96,.005,'leather'); s.limb_wrap('arm',1.25,1.32,.004,'sash'); s.limb_wrap('arm',1.68,1.75,.004,'sash')
    s.skirt('cloth',1.02,.26,.12,((30,180),(-180,-30)),fold=.014,off=.005); s.skirt('leather',1.02,.30,.10,((-30,30),),fold=.006,off=.008); s.belt(.95,1.03,.005,mat='sash'); s.buckle([0,s.front(.99)-.012,.99],.075)
    s.cowl('cape',.088,.034,2,.03); s.strap('sash'); s.finish()
def monk():
    s=Tailor('monk','male_adult_16'); s.bare_arms(); s.tights('cloth2',.09,1.0,lambda V:.008+.014*np.exp(-((V[:,2]-.52)/.10)**2),tris=4500); s.feet('cloth3',sole='straw'); s.limb_wrap('leg',1.2,1.93,.003,'cloth2',turns=8)
    s.kimono(under='cloth2',band='sash',sleeve=1.0,wide=.028,drop=.02,vneck=1.31,tris=8000); s.skirt('cloth',1.0,.42,.09,((-88,86),(94,266)),fold=.016,nf=8,off=.004); s.kasaya('sash'); s.belt(.93,1.03,.004,fold=.004,mat='cloth3')
    s.limb_wrap('arm',1.4,1.98,.003,'cloth2',turns=7); s.necklace(); s.finish()
