// bal.cjs asura=.96 ... : set damageMul per class
const fs=require('fs'),f='@REPO@/src/game/types.ts';let t=fs.readFileSync(f,'utf8');
for(const a of process.argv.slice(2)){const [c,v]=a.split('=');const re=new RegExp("(id: '"+c+"',[\\s\\S]*?damageMul: )[\\d.]+");if(!re.test(t))throw c;t=t.replace(re,'$1'+v)}
fs.writeFileSync(f,t)
