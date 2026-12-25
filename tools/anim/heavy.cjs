// heavy.cjs cls... : splice h/<cls>.ts into the class' attacks before `ultimate`, replacing entries with the same key (with their comment)
const fs=require('fs');const F='@REPO@/src/game/animation/movesets.ts';let t=fs.readFileSync(F,'utf8');
for(const c of process.argv.slice(2)){const s=fs.readFileSync(__dirname+'/h/'+c+'.ts','utf8');
 let a=t.indexOf('\nconst '+c+': Moveset = {');let b=t.indexOf('\n};\n',a);let k=t.slice(a,b);const at=k.indexOf('\n  attacks: {');let head=k.slice(0,at),body=k.slice(at);
 for(const m of s.matchAll(/^    (\w+): \{$/gm)){const n=m[1];const one=new RegExp('((    //[^\n]*\n)*)    '+n+': [^\n]*,\n');const multi=new RegExp('((    //[^\n]*\n)*)    '+n+': \\{\n[\\s\\S]*?\n    \\},\n');
  const r=multi.exec(body)||one.exec(body);if(r)body=body.slice(0,r.index)+body.slice(r.index+r[0].length)}
 const u=/((    \/\/[^\n]*\n)*)    ultimate: /.exec(body);const i=u?u.index:body.lastIndexOf('\n  },')+1;
 body=body.slice(0,i)+s+body.slice(i);t=t.slice(0,a)+head+body+t.slice(b);console.log('ok',c)}
fs.writeFileSync(F,t);
