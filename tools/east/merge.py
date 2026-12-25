import re,sys
S='@TOOLS@/east/'; P='@REPO@/src/game/rendering/outfits.ts'
rd=lambda f:open(f,encoding='utf8',newline='').read()
raw=rd(P); crlf='\r\n' in raw; t=raw.replace('\r\n','\n'); o=rd(S+'outfits_orig.ts').replace('\r\n','\n'); m=rd(S+'outfits.ts').replace('\r\n','\n')
def rep(a,b):
    global t; assert t.count(a)==1,(t.count(a),a[:80]); t=t.replace(a,b)
def blk(s,c):
    r=re.search(r'(?:  //[^\n]*\n)?  '+c+r': \{\n.*?\n  \},\n',s,re.S); return r.group(0)
for c in ('shinobi','ronin','vanguard','kensai','monk'): rep(blk(o,c),blk(m,c))
rep("type TextureSet = ","type TextureSet = 'filigree' | 'waves' | 'quilt' | 'hammered' | ")
rep("| 'lacquer' | 'wood';","| 'lacquer' | 'wood' | 'gilt' | 'wrap';")
a=m.index("  filigree: {"); b=m.index("\n",m.index("  wrap: { maps"))+1; fab=m[a:b]; assert fab.count('\n')==6
i=o.index("  lacquer: { maps") if "  lacquer: { maps" in o else None
line=re.search(r"\n(  lacquer: \{[^\n]*\n)",t).group(1); rep(line,fab+line)
for k in ("/** [fabric, colour for player 1","type Dye = ["):
    f=lambda s:[l for l in s.split('\n') if l.startswith(k)][0]; assert f(t)==f(o); rep(f(o),f(m))
g=m.index("  const glow = dye[4];"); e=m.index("\n  }\n",g)+5; code=m[g:e].replace('`glow${glow}`','`dyeglow${glow}`').replace('const glow = dye[4];','const selfLit = dye[4];').replace('if (glow)','if (selfLit)').replace('${glow','${selfLit')
j=t.rindex("  return material;"); t=t[:j]+code+t[j:]
open(P,'w',encoding='utf8',newline='').write(t.replace('\n','\r\n') if crlf else t)
