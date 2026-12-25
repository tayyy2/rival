const fs=require('fs');
module.exports=(p,rs)=>{let s=fs.readFileSync(p,'utf8');const crlf=s.includes('\r\n');s=s.replace(/\r\n/g,'\n');for(const [a,b,n=1] of rs){const c=s.split(a).length-1;if(c!==n)throw new Error(p+': '+c+'x '+a);s=s.split(a).join(b)}fs.writeFileSync(p,crlf?s.replace(/\n/g,'\r\n'):s)};
