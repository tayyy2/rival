// Applies the western outfits to outfits.ts text (idempotent). Usage: node patch.cjs <in> <out>
const fs=require('fs');const [,,i,o]=process.argv;let t=fs.readFileSync(i,'utf8');const nl=t.includes('\r\n')?'\r\n':'\n';t=t.replace(/\r\n/g,'\n');
const rep=(a,b,must=true)=>{if(!t.includes(a)){if(must)console.log('MISSING',a.slice(0,60));return}t=t.replace(a,()=>b)};
const d=require('./dyes.cjs');
if(!t.includes("'feather'")){rep("FabricName = TextureSet |","FabricName = TextureSet | 'glowing' | 'gem' |");rep("| 'straw'","| 'straw' | 'hair' | 'feather' | 'polish' | 'knot' | 'ornate' | 'ember' | 'horn'");}
if(!/\bfeather: \{/.test(t)){rep('  lacquer: { maps:',d.fabrics+'  lacquer: { maps:');}
if(!t.includes('cutout?:')){rep('  metalness: number;\n}','  metalness: number;\n  /** Strand cards: the shape comes from an alpha texture. */\n  cutout?: boolean;\n  /** Light given off, multiplied by the colour map. */\n  glow?: number;\n}');}
if(!t.includes("'alpha'")){
 rep("kind: 'diff' | 'nor' | 'arm'): THREE.Texture","kind: 'diff' | 'nor' | 'arm' | 'alpha'): THREE.Texture");
 rep("for (const kind of ['diff', 'nor', 'arm'] as const) {","for (const kind of FABRICS[fabric].cutout ? (['diff', 'nor', 'arm', 'alpha'] as const) : (['diff', 'nor', 'arm'] as const)) {");
 rep("  material.color.multiplyScalar(dye[3] ?? 1);\n","  material.color.multiplyScalar(dye[3] ?? 1);\n  if (fabric.cutout) {\n    material.alphaMap = texture(dye[0], 'alpha');\n    material.alphaTest = 0.35;\n    material.alphaToCoverage = true; // Multisampled strand edges\n  }\n  if (fabric.glow) {\n    // Kept apart from `emissive`, which the hit flash overwrites\n    const glow = fabric.glow.toFixed(2);\n    material.onBeforeCompile = (shader) => {\n      shader.fragmentShader = shader.fragmentShader.replace(\n        '#include <emissivemap_fragment>',\n        `#include <emissivemap_fragment>\\n  totalEmissiveRadiance += diffuseColor.rgb * ${glow};`\n      );\n    };\n    material.customProgramCacheKey = () => `glow${glow}`;\n  }\n");}
const only=(process.env.ONLY||'').split(' ').filter(Boolean);
for(const [c,body] of Object.entries(d.outfits)){if(only.length&&!only.includes(c))continue;const re=new RegExp('(\\n  // [^\\n]*)?\\n  '+c+': \\{[\\s\\S]*?\\n  \\},');if(!re.test(t)){console.log('NO CLASS',c);continue}t=t.replace(re,()=>'\n'+body.replace(/\s+$/,''))}
fs.writeFileSync(o,t.replace(/\n/g,nl));
