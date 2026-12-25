// node sheet.mjs <out> <rowW> <rowH> <perLine> <img...> : rows of look sheets laid side by side
import sharp from 'sharp';const [,,out,w,h,n,...fs]=process.argv;const p=[];let r=0;for(const f of fs){const m=await sharp(f).metadata();for(let y=0;y<m.height/640;y++,r++)p.push({input:await sharp(f).extract({left:0,top:y*640,width:m.width,height:640}).resize(+w,+h).toBuffer(),left:(r%n)*w,top:Math.floor(r/n)*h})}
await sharp({create:{width:w*n,height:h*Math.ceil(r/n),channels:3,background:'#000'}}).composite(p).jpeg().toFile(out);
